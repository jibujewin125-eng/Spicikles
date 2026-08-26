import httpx
import logging
from typing import Optional

from app.core.config import settings

logger = logging.getLogger("spicyin.ai")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "inclusionai/ling-3.0-flash:free"


async def get_commodity_insight(
    commodity: str,
    current_price: float,
    historical_prices: list[dict],
) -> Optional[str]:
    api_key = settings.openrouter_api_key
    if not api_key:
        logger.warning("OPENROUTER_API_KEY not set — skipping AI insight")
        return None

    if not historical_prices:
        return None

    prices = [p["price_per_kg"] for p in historical_prices if p.get("price_per_kg")]
    if not prices:
        return None

    low = min(prices)
    high = max(prices)
    avg = sum(prices) / len(prices)
    first = prices[0]
    last = prices[-1]
    change = last - first
    change_pct = (change / first * 100) if first else 0
    direction = "up" if change > 0 else "down" if change < 0 else "stable"

    prompt = (
        f"You are a spice market analyst. Provide a concise 3-4 sentence overview of the {commodity} market "
        f"based on the following 30-day price data:\n"
        f"- Current price: ₹{current_price}/kg\n"
        f"- 30-day range: ₹{low:.2f} – ₹{high:.2f}/kg\n"
        f"- 30-day average: ₹{avg:.2f}/kg\n"
        f"- 30-day trend: {direction} by {abs(change_pct):.1f}%\n"
        f"- Data points: {len(prices)} trading days\n\n"
        f"Focus on the trend direction, volatility, and what it suggests for sellers. "
        f"Keep it factual and data-driven. Do not mention that you are an AI."
    )

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                OPENROUTER_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are a concise spice market analyst. Respond in 3-4 sentences.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "max_tokens": 200,
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"].strip()
            return content
    except httpx.HTTPStatusError as e:
        logger.error(f"OpenRouter API error: {e.response.status_code} {e.response.text[:200]}")
    except Exception as e:
        logger.error(f"OpenRouter request failed: {e}")

    return None


async def get_profit_recommendation(
    commodity: str,
    current_price: float,
    historical_prices: list[dict],
    top_bids: list[dict],
    quantity: float,
    sell_window: str,
) -> Optional[dict]:
    api_key = settings.openrouter_api_key
    if not api_key:
        logger.warning("OPENROUTER_API_KEY not set — skipping profit recommendation")
        return None

    if not historical_prices:
        return None

    prices = [p["price_per_kg"] for p in historical_prices if p.get("price_per_kg")]
    if not prices:
        return None

    low = min(prices)
    high = max(prices)
    avg = sum(prices) / len(prices)
    first = prices[0]
    last = prices[-1]
    change = last - first
    change_pct = (change / first * 100) if first else 0
    direction = "rising" if change > 0 else "falling" if change < 0 else "stable"

    bids_text = "\n".join(
        f"  {i+1}. {b['trader_name']} — ₹{b['bid_price_per_kg']}/kg, "
        f"{b['distance_km']}km away, transport ₹{b['transport_cost']}, net ₹{b['net_profit_total']}"
        for i, b in enumerate(top_bids[:3])
    ) if top_bids else "  No active bids found in your area."

    window_map = {"today": "today", "this_week": "within this week", "flexible": "flexible (no rush)"}
    window_text = window_map.get(sell_window, "flexible")

    prompt = (
        f"You are a spice market advisor helping a farmer sell {quantity}kg of {commodity}.\n\n"
        f"Market data:\n"
        f"- Current price: ₹{current_price}/kg\n"
        f"- 30-day range: ₹{low:.2f} – ₹{high:.2f}/kg\n"
        f"- 30-day average: ₹{avg:.2f}/kg\n"
        f"- 30-day trend: {direction} by {abs(change_pct):.1f}%\n"
        f"- Data points: {len(prices)} trading days\n\n"
        f"Top buyer bids (after transport costs):\n{bids_text}\n\n"
        f"The farmer wants to sell {window_text}.\n\n"
        f"Respond with exactly one word on the first line: SELL_NOW or HOLD.\n"
        f"Then on the next lines, give a 2-3 sentence explanation covering:\n"
        f"1. Whether they should sell now or wait and why (reference the 30-day trend and current price)\n"
        f"2. Which buyer offers the best value (if any bids are available)\n"
        f"3. A quick market outlook specific to {commodity}\n"
        f"Do not mention that you are an AI."
    )

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                OPENROUTER_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": "You are a concise spice market advisor. Respond with SELL_NOW or HOLD on the first line, then your explanation.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "max_tokens": 300,
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"].strip()
            lines = content.split("\n", 1)
            raw_advice = lines[0].strip().upper()
            advice = "SELL_NOW" if "SELL_NOW" in raw_advice else "HOLD"
            reason = lines[1].strip() if len(lines) > 1 else content
            return {"advice": advice, "reason": reason}
    except httpx.HTTPStatusError as e:
        logger.error(f"OpenRouter API error: {e.response.status_code} {e.response.text[:200]}")
    except Exception as e:
        logger.error(f"OpenRouter profit request failed: {e}")

    return None
