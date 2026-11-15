import io
import logging
import os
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

# Where an object ended up.
#
# Supabase Storage is the durable store: its objects survive a deploy.
# The instance disk is the fallback for a deployment that has not
# configured Supabase, or that cannot reach it - and its objects do NOT
# survive a deploy or a restart. The response says which one took the
# file so the difference is never invisible.
STORAGE_SUPABASE = "supabase"
STORAGE_LOCAL = "local"


def _supabase_configured() -> bool:
    return bool(settings.supabase_url and settings.supabase_service_key)


def _supabase_headers() -> dict[str, str]:
    # Both Authorization: Bearer and apikey are required by the Supabase
    # storage API; they carry the same key.
    #
    # F-15: this key is server-side only and has broad access - user-facing
    # operations should move to signed URLs / scoped keys + per-owner bucket
    # policies.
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


async def _put_to_supabase(
    bucket: str, path: str, data: bytes, content_type: str
) -> str | None:
    """Store an object in Supabase Storage.

    Returns its public URL, or None when Supabase could not take it -
    not configured, unreachable, or refusing. It never raises for a
    storage failure: the caller falls back to the instance disk, and an
    unreachable storage provider must not be able to take an upload
    down with it.

    This is the fix for the failure that made image uploads unusable:
    an httpx transport error (a DNS miss on a wrong SUPABASE_URL, a
    refused connection, a timeout) used to escape this function and
    surface as a bare HTTP 500, so the deployment's one broken setting
    looked like an application bug and stayed invisible.
    """
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.put(
                url,
                content=data,
                headers={**_supabase_headers(), "Content-Type": content_type},
            )
    except httpx.HTTPError as e:
        logger.warning(
            "Supabase storage is unreachable at %s (%s) - storing the upload "
            "on the instance disk instead",
            settings.supabase_url,
            type(e).__name__,
        )
        return None
    if resp.status_code not in (200, 201):
        logger.error(
            "Supabase refused the upload (%s): %s %s",
            resp.status_code,
            url,
            resp.text[:200],
        )
        return None
    return f"{settings.supabase_url}/storage/v1/object/public/{bucket}/{path}"


def _store_locally(bucket: str, path: str, data: bytes) -> str:
    """Write an object to the instance disk and return its public URL.

    The backend already serves this directory at /uploads, and the
    frontend already proxies that path to the backend, so a file written
    here is served exactly like a bid photo is today.

    The disk belongs to the instance, so an object stored here does not
    survive a deploy or a restart. That is the trade for an upload
    working at all on a deployment that has no durable storage
    configured.
    """
    destination = os.path.join(settings.upload_dir, path)
    try:
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        with open(destination, "wb") as fh:
            fh.write(data)
    except OSError as e:
        # Neither store could take the file. Say so in a form a person can
        # act on, rather than letting the write error surface as a 500.
        logger.error("Could not write %s: %s", destination, e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "detail": "Image storage is not available on this server",
                "code": "STORAGE_UNAVAILABLE",
            },
        ) from e
    return f"/uploads/{path}"


async def _store(
    bucket: str, path: str, data: bytes, content_type: str
) -> tuple[str, str]:
    """Store an object and report where it went.

    Returns ``(public_url, storage)``, where storage is "supabase" or
    "local".
    """
    if _supabase_configured():
        url = await _put_to_supabase(bucket, path, data, content_type)
        if url:
            return url, STORAGE_SUPABASE
    else:
        logger.warning(
            "Supabase storage is not configured (SUPABASE_URL / "
            "SUPABASE_SERVICE_KEY) - storing the upload on the instance disk"
        )
    return _store_locally(bucket, path, data), STORAGE_LOCAL


async def _delete_from_supabase(bucket: str, path: str) -> bool:
    """Delete an object from Supabase Storage. True if it was there."""
    if not _supabase_configured():
        return False
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.delete(url, headers=_supabase_headers())
    except httpx.HTTPError as e:
        logger.warning("Supabase delete failed for %s (%s)", path, type(e).__name__)
        return False
    return resp.status_code in (200, 204)


def _delete_locally(path: str) -> bool:
    """Delete an object from the instance disk. True if it was there."""
    destination = os.path.join(settings.upload_dir, path)
    try:
        os.remove(destination)
        return True
    except FileNotFoundError:
        return False
    except OSError as e:
        logger.warning("Could not remove %s: %s", destination, e)
        return False


def _path_from_url(url: str, bucket: str) -> str | None:
    """Recover an object's storage path from the URL it is served at.

    Two shapes exist - a Supabase public URL
    (``.../storage/v1/object/public/<bucket>/<path>``) and a local one
    (``/uploads/<path>``) - and both carry the same path after their
    marker. So a caller that only kept the URL can still name the
    object it wants deleted.
    """
    for marker in (f"/storage/v1/object/public/{bucket}/", "/uploads/"):
        if marker in url:
            return url.split(marker, 1)[1]
    return None


async def report_storage_setup() -> None:
    """Log how uploads will be stored on this deployment.

    A wrong or missing SUPABASE_URL otherwise surfaces much later, as an
    upload that fails with an error nobody can read. The instance disk
    keeps uploads working, but it does not survive a deploy - so that is
    said here, at boot, rather than discovered by a user whose photo
    vanished.
    """
    if not _supabase_configured():
        logger.warning(
            "UPLOAD STORAGE: Supabase is not configured (SUPABASE_URL / "
            "SUPABASE_SERVICE_KEY). Uploads will be stored on the instance "
            "disk and will NOT survive a deploy or a restart."
        )
        return
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                f"{settings.supabase_url}/storage/v1/bucket",
                headers=_supabase_headers(),
            )
    except httpx.HTTPError as e:
        logger.warning(
            "UPLOAD STORAGE: Supabase at %s is unreachable (%s). Uploads will "
            "be stored on the instance disk and will NOT survive a deploy.",
            settings.supabase_url,
            type(e).__name__,
        )
        return
    if resp.status_code == 200:
        logger.info(
            "UPLOAD STORAGE: Supabase at %s is reachable.", settings.supabase_url
        )
    else:
        logger.warning(
            "UPLOAD STORAGE: Supabase at %s answered %s. Uploads will fall "
            "back to the instance disk.",
            settings.supabase_url,
            resp.status_code,
        )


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

    public_url, storage = await _store(bucket, path, processed, "image/jpeg")

    result = {"url": public_url, "path": path, "storage": storage}

    if bucket == "listings":
        thumb = _make_thumbnail(processed)
        thumb_path = f"{folder}/{current_user.id}_{unique_id}_thumb.{ext}"
        thumb_url, _ = await _store(bucket, thumb_path, thumb, "image/jpeg")
        result["thumbnail_url"] = thumb_url

    return result


@router.delete("/image")
async def delete_image(
    path: str | None = None,
    # The caller may hold only the URL it was given - that is what the
    # profile stores - so it is accepted as an alternative to the path.
    url: str | None = None,
    bucket: str = "listings",
    current_user: User = Depends(get_current_user),
):
    if bucket not in ("avatars", "listings"):
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid bucket", "code": "INVALID_BUCKET"},
        )

    if not path and url:
        path = _path_from_url(url, bucket)
    if not path:
        raise HTTPException(
            status_code=400, detail={"detail": "Invalid path", "code": "INVALID_PATH"}
        )

    expected_prefix = f"{bucket}/"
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

    # The object may live in Supabase, on the instance disk, or - if the
    # deployment changed hands - in both. Remove it wherever it is.
    removed = await _delete_from_supabase(bucket, path)
    removed = _delete_locally(path) or removed
    return {"deleted": True, "removed": removed}
