"""Where uploaded images live.

One storage layer, two callers: the profile avatar and the trader's
listing photo. It has two tiers:

* **Supabase Storage** - durable. Its objects survive a deploy.
* **The instance disk** - the fallback for a deployment that has not
  configured Supabase, or that cannot reach it. Its objects do NOT
  survive a deploy or a restart.

Which tier took a file is reported back to the caller and logged at
boot, so a deployment running on the fallback is visible rather than
silent.

The failure this module exists to prevent: a transport error while
talking to Supabase (a DNS miss on a wrong SUPABASE_URL, a refused
connection, a timeout) used to escape the upload route and surface as a
bare HTTP 500. The same code against the same Supabase answered 200
when it ran locally, which is what made a configuration mistake look
like an application bug - and left image uploads broken on the deployed
platform for a year, with nothing in the logs to say why.
"""

import io
import logging
import os
import uuid

import httpx
from fastapi import HTTPException, status
from PIL import Image, ImageOps

from app.core.config import settings

logger = logging.getLogger("spicikles.images")

# Where an object ended up.
STORAGE_SUPABASE = "supabase"
STORAGE_LOCAL = "local"

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB

AVATAR_MAX_DIMENSION = 400
LISTING_MAX_DIMENSION = 1200
# The size the marketplace card shows. Serving the cards the full-size
# photo pulls roughly five times the bytes out of storage for an image
# that is displayed at a fraction of the size, and egress - not storage -
# is the quota that runs out first.
CARD_MAX_DIMENSION = 800


def supabase_configured() -> bool:
    return bool(settings.supabase_url and settings.supabase_service_key)


def supabase_headers() -> dict[str, str]:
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


def process_image(contents: bytes, max_dimension: int) -> bytes:
    """Re-encode an image: upright, RGB, bounded, as JPEG.

    The EXIF orientation is applied first. A photo taken in portrait is
    stored with an orientation tag rather than rotated pixels, so without
    this it renders sideways - which is what a phone photo does by
    default.
    """
    img = Image.open(io.BytesIO(contents))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85, optimize=True)
    return buf.getvalue()


def make_thumbnail(contents: bytes, size: int = CARD_MAX_DIMENSION) -> bytes:
    """A card-sized copy of a photo.

    The marketplace grid shows the photo at about a third of the size it
    is stored at, so the full image is downloaded and then thrown away
    by the browser. This is the copy the grid asks for.
    """
    img = Image.open(io.BytesIO(contents))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80, optimize=True)
    return buf.getvalue()


async def put_to_supabase(
    bucket: str, path: str, data: bytes, content_type: str
) -> str | None:
    """Store an object in Supabase Storage.

    Returns its public URL, or None when Supabase could not take it -
    not configured, unreachable, or refusing. It never raises for a
    storage failure: the caller falls back to the instance disk, and an
    unreachable storage provider must not be able to take an upload down
    with it.
    """
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.put(
                url,
                content=data,
                headers={**supabase_headers(), "Content-Type": content_type},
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


def store_locally(bucket: str, path: str, data: bytes) -> str:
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


async def store(
    bucket: str, path: str, data: bytes, content_type: str
) -> tuple[str, str]:
    """Store an object and report where it went.

    Returns ``(public_url, storage)``, where storage is "supabase" or
    "local".
    """
    if supabase_configured():
        url = await put_to_supabase(bucket, path, data, content_type)
        if url:
            return url, STORAGE_SUPABASE
    else:
        logger.warning(
            "Supabase storage is not configured (SUPABASE_URL / "
            "SUPABASE_SERVICE_KEY) - storing the upload on the instance disk"
        )
    return store_locally(bucket, path, data), STORAGE_LOCAL


async def delete_from_supabase(bucket: str, path: str) -> bool:
    """Delete an object from Supabase Storage. True if it was there."""
    if not supabase_configured():
        return False
    url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{path}"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.delete(url, headers=supabase_headers())
    except httpx.HTTPError as e:
        logger.warning("Supabase delete failed for %s (%s)", path, type(e).__name__)
        return False
    return resp.status_code in (200, 204)


def delete_locally(path: str) -> bool:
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


def path_from_url(url: str, bucket: str) -> str | None:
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


async def delete(bucket: str, path: str | None, url: str | None = None) -> bool:
    """Remove an object from whichever store holds it.

    The object may live in Supabase, on the instance disk, or - if the
    deployment changed hands - in both. The caller may hold the path or
    only the URL it was served at.
    """
    if not path and url:
        path = path_from_url(url, bucket)
    if not path:
        return False
    removed = await delete_from_supabase(bucket, path)
    return delete_locally(path) or removed


def thumbnail_path_for(path: str) -> str:
    """The storage path of a photo's card-sized companion.

    The companion is written beside the photo - the same name with
    ``_thumb`` before the extension - so the one can be derived from the
    other without a second column to keep in step.
    """
    base, _, ext = path.rpartition(".")
    if not base:
        return f"{path}_thumb.jpg"
    return f"{base}_thumb.{ext}"


def thumbnail_url_for(image_url: str | None) -> str | None:
    """The card-sized version of a stored photo.

    The thumbnail is written beside the full image - the same path with
    ``_thumb`` before the extension - so the URL can be derived from
    the one that is stored, without a second column to keep in step.

    Only a JPEG is derived from: that is the only format the store
    writes, and a photo uploaded before this rule existed has no
    companion to point at.
    """
    if not image_url:
        return None
    base, _, ext = image_url.rpartition(".")
    if not base or ext.lower() != "jpg":
        return None
    return f"{base}_thumb.jpg"


async def report_storage_setup() -> None:
    """Log how uploads will be stored on this deployment.

    A wrong or missing SUPABASE_URL otherwise surfaces much later, as an
    upload that fails with an error nobody can read. The instance disk
    keeps uploads working, but it does not survive a deploy - so that is
    said here, at boot, rather than discovered by a user whose photo
    vanished.
    """
    if not supabase_configured():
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
                headers=supabase_headers(),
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


def new_object_path(bucket: str, stem: str) -> str:
    """A storage path for a new object.

    The public reference is never the internal UUID: the path is served
    as a public static asset and ends up in logs, caches and Referer
    headers.
    """
    return f"{bucket}/{stem}_{uuid.uuid4().hex[:12]}.jpg"
