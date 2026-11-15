"""The avatar upload endpoint.

It delegates every storage decision to ``app.services.image_storage``,
which is also where the trader's listing photo goes - so an avatar and
a listing photo are stored the same way, land in the same durable store
when one is configured, and are deleted the same way when they are
replaced.
"""

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.core.deps import get_current_user
from app.models import User
from app.services import image_storage

logger = logging.getLogger("spicikles.upload")

router = APIRouter(prefix="/upload", tags=["upload"])

ALLOWED_TYPES = image_storage.ALLOWED_TYPES
MAX_FILE_SIZE = image_storage.MAX_FILE_SIZE
AVATAR_MAX_DIMENSION = image_storage.AVATAR_MAX_DIMENSION
LISTING_MAX_DIMENSION = image_storage.LISTING_MAX_DIMENSION


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    # Declared as Form because the client sends it as a multipart field. A plain
    # scalar default would be interpreted by FastAPI as a *query* parameter, so
    # the submitted value would be silently discarded and every upload would fall
    # back to "listings" - storing avatars in the wrong bucket, under the wrong
    # prefix, and past the smaller avatar dimension limit.
    bucket: str = Form("avatars"),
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
        processed = image_storage.process_image(contents, max_dim)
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

    path = image_storage.new_object_path(bucket, str(current_user.id))
    public_url, storage = await image_storage.store(
        bucket, path, processed, "image/jpeg"
    )

    result = {"url": public_url, "path": path, "storage": storage}

    if bucket == "listings":
        card = image_storage.make_thumbnail(processed)
        card_path = image_storage.thumbnail_path_for(path)
        card_url, _ = await image_storage.store(bucket, card_path, card, "image/jpeg")
        result["thumbnail_url"] = card_url

    return result


@router.delete("/image")
async def delete_image(
    path: str | None = None,
    # The caller may hold only the URL it was given - that is what the
    # profile stores - so it is accepted as an alternative to the path.
    url: str | None = None,
    bucket: str = "avatars",
    current_user: User = Depends(get_current_user),
):
    if bucket not in ("avatars", "listings"):
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid bucket", "code": "INVALID_BUCKET"},
        )

    if not path and url:
        path = image_storage.path_from_url(url, bucket)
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
    removed = await image_storage.delete(bucket, path)
    return {"deleted": True, "removed": removed}
