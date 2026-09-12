"""Profit Analyser endpoint tests (POST /profit/analyse + history)."""
import pytest
import httpx
from conftest import auth_headers


def _payload(**overrides):
    body = {
        "spice": "black_pepper",
        "raw_weight_kg": 1000,
        "processed_weight_kg": 150,
        "raw_cost_per_kg": 180,
        "processing_cost": 25000,
        "selling_price_per_kg": 1900,
        "expected_min_yield": 10,
        "expected_max_yield": 15,
    }
    body.update(overrides)
    return body


@pytest.mark.asyncio
async def test_analyse_batch(client: httpx.AsyncClient, farmer_user: dict):
    """POST /profit/analyse persists and returns the full analysis."""
    res = await client.post("/profit/analyse", json=_payload(),
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 201
    data = res.json()
    assert data["id"]
    assert abs(data["ratio_x"] - 6.6667) < 0.01
    assert abs(data["yield_percent"] - 15) < 0.001
    assert data["raw_material_cost"] == 180000
    assert data["total_cost"] == 205000
    assert data["revenue"] == 285000
    assert data["profit"] == 80000
    assert data["yield_assessment"] == "GOOD"
    assert data["financial_assessment"] == "EXCELLENT"
    assert data["overall_assessment"] == "EXCELLENT"
    assert data["break_even_gap_per_kg"] > 0
    assert len(data["scenarios"]) == 6
    assert data["scenarios"][0]["label"] == "Current"
    assert data["opportunity"]["lever"] in ("yield", "price", "cost")
    assert data["takeaway"]["headline"]


@pytest.mark.asyncio
async def test_analyse_jackpot(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post("/profit/analyse", json=_payload(
        processed_weight_kg=200, raw_cost_per_kg=100,
        processing_cost=10000, selling_price_per_kg=1000,
    ), headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 201
    data = res.json()
    assert data["yield_assessment"] == "JACKPOT"
    assert data["overall_assessment"] == "JACKPOT"


@pytest.mark.asyncio
async def test_analyse_below_breakeven(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post("/profit/analyse", json=_payload(
        selling_price_per_kg=1000,
    ), headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 201
    data = res.json()
    assert data["profit"] < 0
    assert data["financial_assessment"] == "WORST_DEAL"
    assert data["overall_assessment"] == "WORST_DEAL"


@pytest.mark.asyncio
async def test_analyse_no_benchmark(client: httpx.AsyncClient, farmer_user: dict):
    body = _payload()
    del body["expected_min_yield"]
    del body["expected_max_yield"]
    res = await client.post("/profit/analyse", json=body,
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 201
    data = res.json()
    assert data["benchmark_provided"] is False
    assert data["yield_assessment"] == "INVALID"
    assert data["profit"] == 80000


@pytest.mark.asyncio
async def test_analyse_processed_exceeds_raw(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post("/profit/analyse", json=_payload(processed_weight_kg=1200),
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_analyse_missing_fields(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post("/profit/analyse", json={},
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_analyse_negative_values(client: httpx.AsyncClient, farmer_user: dict):
    res = await client.post("/profit/analyse", json=_payload(raw_cost_per_kg=-5),
                            headers=auth_headers(farmer_user["token"]))
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_analyse_unauthenticated(client: httpx.AsyncClient):
    res = await client.post("/profit/analyse", json=_payload())
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_history_and_trends(client: httpx.AsyncClient, farmer_user: dict):
    """Saved batches appear in history and feed trends."""
    await client.post("/profit/analyse", json=_payload(),
                      headers=auth_headers(farmer_user["token"]))
    hist = await client.get("/profit/history",
                            headers=auth_headers(farmer_user["token"]))
    assert hist.status_code == 200
    items = hist.json()
    assert len(items) >= 1
    assert items[0]["overall_assessment"]
    assert "profit" in items[0]

    trends = await client.get("/profit/trends",
                              headers=auth_headers(farmer_user["token"]))
    assert trends.status_code == 200
    assert trends.json()["batch_count"] >= 1


@pytest.mark.asyncio
async def test_get_and_delete_analysis(client: httpx.AsyncClient, farmer_user: dict):
    created = await client.post("/profit/analyse", json=_payload(),
                                headers=auth_headers(farmer_user["token"]))
    analysis_id = created.json()["id"]

    fetched = await client.get(f"/profit/analyses/{analysis_id}",
                               headers=auth_headers(farmer_user["token"]))
    assert fetched.status_code == 200
    assert fetched.json()["profit"] == 80000

    deleted = await client.delete(f"/profit/analyses/{analysis_id}",
                                  headers=auth_headers(farmer_user["token"]))
    assert deleted.status_code == 204

    gone = await client.get(f"/profit/analyses/{analysis_id}",
                            headers=auth_headers(farmer_user["token"]))
    assert gone.status_code == 404
