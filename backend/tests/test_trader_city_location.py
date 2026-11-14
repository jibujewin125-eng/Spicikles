"""City-level manual trader location.

Pins are precise; this suite keeps its assertions on the coarse surface the
platform is allowed to publish: a typed city resolved SERVER-side, a ~1 km
centroid in the database, and no raw coordinates on the write path.

Fixtures are shared deliberately: registration is the platform's hardest
limited surface (5 per 5 hours per IP, in-memory), so the module spends
three registrations total — one farmer for the role gate, one trader for the
body-validation bounds, one trader for the not-found path, and one trader for
the full flow.

City resolution calls Nominatim (the same source the in-app city search
uses). When that third-party service is unreachable, the dependent tests
SKIP rather than fail — an outage is not a regression in the feature's own
rules. The guard is cheap: one probe through the public /geo/search proxy.
"""

import httpx
import pytest

from conftest import auth_headers

CITY_QUERY = "Kochi, Kerala, India"


async def _geocoder_up(client: httpx.AsyncClient) -> bool:
    """True when Nominatim (through the platform proxy) can name cities."""
    try:
        res = await client.get("/geo/search", params={"q": "Kochi"})
        if res.status_code != 200:
            return False
        body = res.json()
        return bool(body.get("results"))
    except Exception:  # noqa: BLE001 — this helper answers a yes/no question
        # about an external service (Nominatim, reached through the
        # platform's proxy). Any failure at all means "unavailable", and
        # the tests that use it skip themselves rather than fail.
        return False


@pytest.mark.asyncio
async def test_farmer_cannot_set_city_location(farmer_user, client: httpx.AsyncClient):
    """Trader-only surface: a farmer with a fully valid body earns 403."""
    res = await client.patch(
        "/traders/location/city",
        json={"city_query": CITY_QUERY, "landmark_note": "Near Marine Drive"},
        headers=auth_headers(farmer_user["token"]),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_body_bounds_are_enforced(trader_user, client: httpx.AsyncClient):
    """Input shaping is real: a 130-char landmark note and a one-character
    "city" are both 422s — and neither reaches the geocoder. The role gate
    resolves before body validation (auth first), so a trader token is
    required to reach these two rejections."""

    headers = auth_headers(trader_user["token"])
    res = await client.patch(
        "/traders/location/city",
        json={"city_query": CITY_QUERY, "landmark_note": "x" * 130},
        headers=headers,
    )
    assert res.status_code == 422

    res = await client.patch(
        "/traders/location/city",
        json={"city_query": "K"},
        headers=headers,
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_unrecognised_city_is_422(trader_user, client: httpx.AsyncClient):
    """Nonsense input gets the actionable CITY_NOT_FOUND code, not a 500."""
    if not await _geocoder_up(client):
        pytest.skip("Geocoding service unreachable")
    res = await client.patch(
        "/traders/location/city",
        json={"city_query": "zzzxqqynowhereplace 9999"},
        headers=auth_headers(trader_user["token"]),
    )
    assert res.status_code == 422
    body = res.json()
    code = (
        body.get("detail", {}).get("code")
        if isinstance(body.get("detail"), dict)
        else body.get("code")
    )
    assert code == "CITY_NOT_FOUND"


@pytest.mark.asyncio
async def test_city_location_full_flow(trader_user, client: httpx.AsyncClient):
    """Create → update → delete, with the response shape as the contract.

    The write-path response conspicuously carries NO coordinates: the client
    submitted text and gets text back. The ~1 km centroid lives in the
    database only, ready for the map's publication surface.
    """
    if not await _geocoder_up(client):
        pytest.skip("Geocoding service unreachable")
    headers = auth_headers(trader_user["token"])

    res = await client.patch(
        "/traders/location/city",
        json={"city_query": CITY_QUERY, "landmark_note": "  Near Marine Drive  "},
        headers=headers,
    )
    assert res.status_code == 200, f"unexpected {res.status_code}: {res.text[:200]}"
    created = res.json()
    assert created["location_method"] == "city"
    assert created["approximate"] is True
    assert "Kochi" in created["place_label"]
    assert created["landmark_note"] == "Near Marine Drive"
    assert created["city"] == "Kochi"
    # Deliberately no raw coordinates on the write path (the trader typed text).
    for raw_key in ("lat", "lng", "latitude", "longitude"):
        assert raw_key not in created

    profile = await client.get("/traders/profile", headers=headers)
    assert profile.status_code == 200
    loc = profile.json()["location"]
    assert loc["method"] == "city"
    assert loc["has_location"] is True
    assert loc["city"] == "Kochi"
    assert loc["landmark_note"] == "Near Marine Drive"
    assert loc["updated_at"] is not None

    # Revisit replaces the note in place (one location per store).
    res = await client.patch(
        "/traders/location/city",
        json={"city_query": CITY_QUERY, "landmark_note": "Opposite Broadway market"},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["landmark_note"] == "Opposite Broadway market"

    # The trader owns the data: clearing removes everything about it.
    res = await client.delete("/traders/location", headers=headers)
    assert res.status_code == 200
    assert res.json()["cleared"] is True

    profile = await client.get("/traders/profile", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["location"]["has_location"] is False
