"""The shared image storage service: processing, paths and companions.

Everything here is offline - no database, no network. What it pins down
is the behaviour every photo in the app depends on:

* a photo is stored upright, bounded and as a JPEG, whatever the upload
  was (a phone photo carries its rotation as a tag, so without this it
  is stored sideways);
* the card-sized companion of a photo is derived from its path, so the
  API can serve the grid a small image without a second column to keep
  in step with the first;
* the path of a stored object can be recovered from the URL it is
  served at, which is all a row in the database keeps.
"""

import io

import pytest
from PIL import Image

from app.services import image_storage


def _jpeg(width: int, height: int, colour=(30, 90, 160)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), colour).save(buf, format="JPEG")
    return buf.getvalue()


def _png_with_orientation(orientation: int) -> bytes:
    """A PNG carrying an EXIF orientation tag.

    Pillow writes the orientation into the PNG's ``eXIf`` chunk, which is
    what a phone camera produces.
    """
    image = Image.new("RGB", (40, 20), (200, 40, 40))
    exif = image.getexif()
    exif[0x0112] = orientation
    buf = io.BytesIO()
    image.save(buf, format="PNG", exif=exif)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Processing
# ---------------------------------------------------------------------------


def test_a_photo_is_stored_upright():
    """The EXIF orientation is applied, not left as a tag.

    Orientation 6 means "rotate 90° clockwise to display". A photo that
    is stored without applying it renders sideways in every browser.
    """
    processed = image_storage.process_image(
        _png_with_orientation(6), image_storage.LISTING_MAX_DIMENSION
    )

    with Image.open(io.BytesIO(processed)) as img:
        # The source is 40x20; rotated, it is 20x40.
        assert img.size == (20, 40)
        # And the tag is gone, so nothing downstream can re-apply it.
        assert not img.getexif().get(0x0112)


def test_a_photo_is_bounded_to_the_requested_size():
    processed = image_storage.process_image(
        _jpeg(3000, 2000), image_storage.LISTING_MAX_DIMENSION
    )

    with Image.open(io.BytesIO(processed)) as img:
        assert max(img.size) <= image_storage.LISTING_MAX_DIMENSION


def test_a_photo_is_stored_as_a_jpeg():
    """A PNG upload comes back as a JPEG, whatever it was uploaded as."""
    buf = io.BytesIO()
    Image.new("RGBA", (20, 20), (10, 20, 30, 128)).save(buf, format="PNG")

    processed = image_storage.process_image(buf.getvalue(), 400)

    with Image.open(io.BytesIO(processed)) as img:
        assert img.format == "JPEG"
        assert img.mode == "RGB"


def test_the_card_companion_is_smaller_than_the_photo():
    card = image_storage.make_thumbnail(_jpeg(1600, 1200))

    with Image.open(io.BytesIO(card)) as img:
        assert max(img.size) <= image_storage.CARD_MAX_DIMENSION
        assert img.format == "JPEG"


# ---------------------------------------------------------------------------
# Paths and companions
# ---------------------------------------------------------------------------


def test_a_new_object_path_carries_the_owner_and_a_random_suffix():
    first = image_storage.new_object_path("listings", "user-1")
    second = image_storage.new_object_path("listings", "user-1")

    assert first.startswith("listings/user-1_")
    assert first.endswith(".jpg")
    assert first != second


def test_the_companion_path_shares_the_photo_s_name():
    path = image_storage.new_object_path("listings", "user-1")

    assert image_storage.thumbnail_path_for(path) == path[:-4] + "_thumb.jpg"


def test_the_companion_url_is_derived_from_the_photo_url():
    """The grid asks for the small image without a second column.

    Both shapes of stored URL have to derive the same companion, because
    the photo may live in Supabase or on the instance disk.
    """
    assert image_storage.thumbnail_url_for(
        "https://project.supabase.co/storage/v1/object/public/listings/"
        "listings/user-1_abc.jpg"
    ) == (
        "https://project.supabase.co/storage/v1/object/public/listings/"
        "listings/user-1_abc_thumb.jpg"
    )
    assert (
        image_storage.thumbnail_url_for("/uploads/listings/user-1_abc.jpg")
        == "/uploads/listings/user-1_abc_thumb.jpg"
    )


def test_a_photo_with_no_companion_derives_none():
    """A photo stored before the companion existed has none to point at."""
    assert image_storage.thumbnail_url_for(None) is None
    assert image_storage.thumbnail_url_for("") is None
    assert image_storage.thumbnail_url_for("/uploads/bids/bid_abc.png") is None


def test_the_path_is_recovered_from_either_url_shape():
    assert (
        image_storage.path_from_url(
            "https://project.supabase.co/storage/v1/object/public/listings/"
            "listings/user-1_abc.jpg",
            "listings",
        )
        == "listings/user-1_abc.jpg"
    )
    assert (
        image_storage.path_from_url("/uploads/listings/user-1_abc.jpg", "listings")
        == "listings/user-1_abc.jpg"
    )
    assert image_storage.path_from_url("https://example.test/x.jpg", "listings") is None


@pytest.mark.parametrize("bucket", ["avatars", "listings"])
async def test_every_bucket_is_served_from_the_same_two_tiers(
    bucket, upload_dir, no_supabase
):
    """Both kinds of photo fall back to the instance disk, not just avatars."""
    url, storage = await image_storage.store(
        bucket, f"{bucket}/x.jpg", _jpeg(20, 20), "image/jpeg"
    )

    assert storage == image_storage.STORAGE_LOCAL
    assert url == f"/uploads/{bucket}/x.jpg"
    assert (upload_dir / bucket / "x.jpg").exists()
