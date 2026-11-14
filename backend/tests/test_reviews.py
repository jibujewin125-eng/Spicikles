"""In-app app review & rating endpoints.

Live-server tests, like every other suite here: they run against the dev
backend on :8000, which means the in-memory rate limiter is live. Submissions
are capped at 5 per hour per account, so the suite keeps its writes to the
minimum the assertions need.

The properties under test: a rating requires a session, the input is bounded,
the second submission replaces the first rather than accumulating, and the
aggregate summary is administrative — never reachable by an ordinary account.
"""

import httpx
import pytest

from conftest import auth_headers


@pytest.mark.asyncio
async def test_me_requires_a_session(client: httpx.AsyncClient):
    """GET /reviews/me without any session is refused, not an empty 200."""
    res = await client.get("/reviews/me")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_submit_requires_a_session(client: httpx.AsyncClient):
    """POST /reviews without any session is refused."""
    res = await client.post(
        "/reviews", json={"overall_rating": 5, "comment": "Great app"}
    )
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_rating_outside_1_to_5_is_rejected(
    farmer_user, client: httpx.AsyncClient
):
    """The range check happens before any row is touched (422, no budget spent)."""
    headers = auth_headers(farmer_user["token"])
    for bad in (0, 6):
        res = await client.post(
            "/reviews", json={"overall_rating": bad}, headers=headers
        )
        assert res.status_code == 422


@pytest.mark.asyncio
async def test_comment_longer_than_limit_is_rejected(
    farmer_user, client: httpx.AsyncClient
):
    """Free text is bounded: 1001 characters is a 422."""
    headers = auth_headers(farmer_user["token"])
    res = await client.post(
        "/reviews",
        json={"overall_rating": 4, "comment": "x" * 1001},
        headers=headers,
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_second_submission_replaces_the_first(
    farmer_user, client: httpx.AsyncClient
):
    """One review per account: create is 201, the revisit is 200 and replaces."""
    headers = auth_headers(farmer_user["token"])

    res = await client.post(
        "/reviews",
        json={"overall_rating": 3, "comment": "Fine so far"},
        headers=headers,
    )
    assert res.status_code == 201
    created = res.json()
    assert created["created"] is True
    assert created["review"]["overall_rating"] == 3

    res = await client.post(
        "/reviews",
        json={"overall_rating": 5, "comment": "It got much better"},
        headers=headers,
    )
    assert res.status_code == 200
    replaced = res.json()
    assert replaced["created"] is False
    assert replaced["review"]["overall_rating"] == 5
    assert replaced["review"]["comment"] == "It got much better"

    me = await client.get("/reviews/me", headers=headers)
    assert me.status_code == 200
    mine = me.json()["review"]
    assert mine["overall_rating"] == 5
    assert mine["comment"] == "It got much better"


@pytest.mark.asyncio
async def test_blank_comment_stores_null(farmer_user, client: httpx.AsyncClient):
    """Whitespace-only comment is stored as a true NULL, not an empty string."""
    headers = auth_headers(farmer_user["token"])
    res = await client.post(
        "/reviews", json={"overall_rating": 4, "comment": "   "}, headers=headers
    )
    assert res.status_code in (200, 201)
    assert res.json()["review"]["comment"] is None


@pytest.mark.asyncio
async def test_summary_is_administrative(farmer_user, client: httpx.AsyncClient):
    """Averages and recent comments are admin-only; ordinary accounts get 403."""
    res = await client.get(
        "/reviews/summary", headers=auth_headers(farmer_user["token"])
    )
    assert res.status_code == 403

    # And an anonymous caller gets the usual refusal.
    res = await client.get("/reviews/summary")
    assert res.status_code in (401, 403)
