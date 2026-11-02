import io
import logging
import uuid

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from PIL import Image

from app.core.config import settings
from app.core.deps import get_current_user
from app.models import User

logger = logging.getLogger("spicikles.upload")

router = APIRouter(prefix="/upload", tags=["upload"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB
AVATAR_MAX_DIMENSION = 400
LISTING_MAX_DIMENSION = 1200
THUMBNAIL_SIZE = 200


def _get_supabase_headers():
    # F-15: fail closed when the service key is not configured, and document
    # that this key is server-side only with broad access — user-facing
    # operations should move to signed URLs / scoped keys + per-owner bucket
    # policies. Both Authorization: Bearer and apikey are required by the
    # Supabase storage API; they carry the same key.
    if not settings.supabase_url or not settings.supabase_service_key:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "detail": "Image storage is not configured",
                "code": "STORAGE_NOT_CONFIGURED",
            },
        )
    return {
        "Authorization": f"Bearer {settings.supabase_service_key}",
        "apikey": settings.supabase_service_key,
    }


def _process_image(contents: bytes, max_dimension: int) -> bytes:
    img = Image.open(io.BytesIO(contents))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85, optimize=True)
    return buf.getvalue()


def _make_thumbnail(contents: bytes) -> bytes:
    img = Image.open(io.BytesIO(contents))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((THUMBNAIL_SIZE, THUMBNAIL_SIZE), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80, optimize=True)
    return buf.getvalue()


async def _upload_to_supabase(
    bucket: str, path: str, data: bytes, content_type: str
) -> str:
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.put(
            url,
            content=data,
            headers={**_get_supabase_headers(), "Content-Type": content_type},
        )
        if resp.status_code not in (200, 201):
            logger.error(
                f"Supabase upload failed: {resp.status_code} {resp.text[:200]}"
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={"detail": "Image upload failed", "code": "UPLOAD_FAILED"},
            )
    public_url = f"{settings.supabase_url}/storage/v1/object/public/{bucket}/{path}"
    return public_url


async def _delete_from_supabase(bucket: str, path: str):
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    async with httpx.AsyncClient(timeout=15) as client:
        await client.delete(url, headers=_get_supabase_headers())


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    # Declared as Form because the client sends it as a multipart field. A plain
    # scalar default would be interpreted by FastAPI as a *query* parameter, so
    # the submitted value would be silently discarded and every upload would fall
    # back to "listings" - storing avatars in the wrong bucket, under the wrong
    # prefix, and past the smaller avatar dimension limit.
    bucket: str = Form("listings"),
    current_user: User = Depends(get_current_user),
):
    from app.core.rate_limiter import check_rate_limit

    check_rate_limit(f"upload:{current_user.id}", max_attempts=20, window_seconds=3600)
    if bucket not in ("avatars", "listings"):
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid bucket", "code": "INVALID_BUCKET"},
        )

    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "Allowed types: JPEG, PNG, WebP, GIF",
                "code": "INVALID_TYPE",
            },
        )

    # F-11: stream with running cap instead of buffering an unbounded body.
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail={"detail": "Max file size is 5MB", "code": "FILE_TOO_LARGE"},
            )
        chunks.append(chunk)
    contents = b"".join(chunks)

    max_dim = AVATAR_MAX_DIMENSION if bucket == "avatars" else LISTING_MAX_DIMENSION
    try:
        processed = _process_image(contents, max_dim)
    except Exception as e:  # noqa: BLE001 — image decode raises heterogeneous
        # errors (PIL UnidentifiedImageError, truncated data, OOM) and every
        # one maps to the same client-facing 400.
        logger.error(f"Image processing failed: {e}")
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "Corrupt or unreadable image file",
                "code": "INVALID_IMAGE",
            },
        ) from e

    ext = "jpg"
    unique_id = uuid.uuid4().hex[:12]
    folder = "avatars" if bucket == "avatars" else "listings"
    path = f"{folder}/{current_user.id}_{unique_id}.{ext}"

    public_url = await _upload_to_supabase(bucket, path, processed, "image/jpeg")

    result = {"url": public_url, "path": path}

    if bucket == "listings":
        thumb = _make_thumbnail(processed)
        thumb_path = f"{folder}/{current_user.id}_{unique_id}_thumb.{ext}"
        thumb_url = await _upload_to_supabase(bucket, thumb_path, thumb, "image/jpeg")
        result["thumbnail_url"] = thumb_url

    return result


@router.delete("/image")
async def delete_image(
    path: str,
    bucket: str = "listings",
    current_user: User = Depends(get_current_user),
):
    if bucket not in ("avatars", "listings"):
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid bucket", "code": "INVALID_BUCKET"},
        )

    expected_prefix = f"{'avatars' if bucket == 'avatars' else 'listings'}/"
    if not path.startswith(expected_prefix) or ".." in path:
        raise HTTPException(
            status_code=400, detail={"detail": "Invalid path", "code": "INVALID_PATH"}
        )

    # F-12: bind the object path to the authenticated owner. Paths are
    # ``{folder}/{user_id}_{rand}.{ext}`` — the embedded user id must match.
    # Return 404 (not 403) to avoid existence probing.
    remainder = path[len(expected_prefix) :]
    owner_prefix = f"{current_user.id}_"
    if not remainder.startswith(owner_prefix):
        raise HTTPException(
            status_code=404, detail={"detail": "Image not found", "code": "NOT_FOUND"}
        )

    await _delete_from_supabase(bucket, path)
    return {"deleted": True}
