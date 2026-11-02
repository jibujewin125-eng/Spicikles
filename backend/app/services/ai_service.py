import logging

import httpx

from app.core.config import settings

logger = logging.getLogger("spicikles.ai")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "inclusionai/ling-3.0-flash:free"


async def get_commodity_insight(
    commodity: str,
    current_price: float,
    historical_prices: list[dict],
) -> str | None:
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
        logger.error(
            f"OpenRouter API error: {e.response.status_code} {e.response.text[:200]}"
        )
    except Exception as e:  # noqa: BLE001 — external AI provider call
        # raises heterogeneous errors (rate-limit, timeout, auth, parse, 503).
        logger.error(f"OpenRouter request failed: {e}")

    return None
