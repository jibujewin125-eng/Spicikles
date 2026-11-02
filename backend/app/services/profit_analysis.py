"""Profit Analyser — deterministic analysis engine (server side).

Pure functions only: no DB, no network, no LLM.
MUST stay in sync with `frontend/lib/profitAnalysis.ts`:
same formulas, same thresholds, same assessment rules.
"""

ASSESSMENTS = (
    "JACKPOT",
    "EXCELLENT",
    "GOOD",
    "AVERAGE",
    "BAD",
    "WORST_DEAL",
    "INVALID",
)

# Centralized scoring thresholds — the ONLY place financial cut-offs live.
FINANCIAL_THRESHOLDS = {
    "exceptional_margin": 35.0,
    "strong_margin": 20.0,
    "healthy_margin": 10.0,
    "near_break_even_multiple": 1.05,
    "comfort_multiple": 1.15,
}

ADVANCED_COST_KEYS = ("labour", "drying", "energy", "transport", "packaging", "other")


def sum_advanced_costs(costs: dict | None = None) -> float:
    if not costs:
        return 0.0
    return float(sum(max(float(costs.get(k) or 0), 0.0) for k in ADVANCED_COST_KEYS))


def classify_yield(
    yield_percent: float,
    expected_min: float | None,
    expected_max: float | None,
) -> str:
    """Yield classification — EXACT spec thresholds, do not adjust silently."""
    if expected_min is None or expected_max is None:
        return "INVALID"
    if yield_percent >= expected_max * 1.2:
        return "JACKPOT"
    if yield_percent >= expected_max * 1.1:
        return "EXCELLENT"
    if yield_percent >= expected_min:
        return "GOOD"
    if yield_percent >= expected_min * 0.85:
        return "AVERAGE"
    if yield_percent >= expected_min * 0.6:
        return "BAD"
    return "WORST_DEAL"


def classify_financial(
    profit: float,
    profit_margin: float,
    selling_price_per_kg: float,
    break_even_price: float,
) -> str:
    """Financial classification — independent of yield."""
    t = FINANCIAL_THRESHOLDS
    if profit < 0 or (break_even_price > 0 and selling_price_per_kg < break_even_price):
        return "WORST_DEAL"
    if profit_margin >= t["exceptional_margin"]:
        return "JACKPOT"
    if profit_margin >= t["strong_margin"]:
        return "EXCELLENT"
    if profit_margin >= t["healthy_margin"]:
        return "GOOD"
    if profit > 0:
        if (
            break_even_price > 0
            and selling_price_per_kg < break_even_price * t["near_break_even_multiple"]
        ):
            return "BAD"
        return "AVERAGE"
    return "BAD"


def combine_overall(
    yield_assessment: str,
    financial_assessment: str,
    profit_margin: float,
    selling_price_per_kg: float,
    break_even_price: float,
) -> str:
    """Overall opportunity from the two independent axes (spec section 13)."""
    t = FINANCIAL_THRESHOLDS
    if financial_assessment == "WORST_DEAL" or yield_assessment == "WORST_DEAL":
        return "WORST_DEAL"

    # No benchmark: follow the financial axis only, capped at EXCELLENT.
    if yield_assessment == "INVALID":
        return (
            "EXCELLENT" if financial_assessment == "JACKPOT" else financial_assessment
        )

    strong_yield = yield_assessment in ("JACKPOT", "EXCELLENT")
    good_yield = strong_yield or yield_assessment == "GOOD"
    strong_finance = financial_assessment in ("JACKPOT", "EXCELLENT")
    good_finance = strong_finance or financial_assessment == "GOOD"
    any_profit = financial_assessment not in ("BAD", "WORST_DEAL")
    comfortably_above = (
        break_even_price <= 0
        or selling_price_per_kg >= break_even_price * t["comfort_multiple"]
    )

    if (
        strong_yield
        and strong_finance
        and profit_margin >= t["strong_margin"]
        and comfortably_above
    ):
        return "JACKPOT"
    if (strong_yield and good_finance) or (
        yield_assessment not in ("AVERAGE", "BAD") and strong_finance
    ):
        return "EXCELLENT"
    if good_yield and any_profit and financial_assessment != "AVERAGE":
        return "GOOD"
    if financial_assessment == "AVERAGE" or yield_assessment == "AVERAGE":
        return "AVERAGE"
    return "BAD"


def _profit_for(
    raw_material_cost: float,
    base_processing_cost: float,
    base_price: float,
    base_processed: float,
    processed_weight: float | None = None,
    processing_cost: float | None = None,
    selling_price: float | None = None,
) -> dict:
    pw = base_processed if processed_weight is None else processed_weight
    pc = base_processing_cost if processing_cost is None else processing_cost
    sp = base_price if selling_price is None else selling_price
    revenue = pw * sp
    profit = revenue - (raw_material_cost + pc)
    return {
        "revenue": revenue,
        "profit": profit,
        "profit_margin": (profit / revenue * 100) if revenue != 0 else 0.0,
    }


def build_scenarios(
    raw_weight: float,
    processed_weight: float,
    raw_material_cost: float,
    processing_cost: float,
    selling_price_per_kg: float,
) -> list[dict]:
    current_yield = (processed_weight / raw_weight) * 100
    defs = [
        ("Current", current_yield, selling_price_per_kg, processing_cost),
        (
            "Better yield (+10%)",
            (min(processed_weight * 1.1, raw_weight) / raw_weight) * 100,
            selling_price_per_kg,
            processing_cost,
        ),
        (
            "Lower yield (−10%)",
            ((processed_weight * 0.9) / raw_weight) * 100,
            selling_price_per_kg,
            processing_cost,
        ),
        (
            "Higher price (+10%)",
            current_yield,
            selling_price_per_kg * 1.1,
            processing_cost,
        ),
        (
            "Lower price (−10%)",
            current_yield,
            selling_price_per_kg * 0.9,
            processing_cost,
        ),
        (
            "Higher processing cost (+10%)",
            current_yield,
            selling_price_per_kg,
            processing_cost * 1.1,
        ),
    ]
    out = []
    for label, yld, price, cost in defs:
        p = _profit_for(
            raw_material_cost,
            processing_cost,
            selling_price_per_kg,
            processed_weight,
            processed_weight=(yld / 100) * raw_weight,
            processing_cost=cost,
            selling_price=price,
        )
        out.append(
            {
                "label": label,
                "yield_percent": yld,
                "selling_price_per_kg": price,
                "processing_cost": cost,
                "revenue": p["revenue"],
                "profit": p["profit"],
                "profit_margin": p["profit_margin"],
            }
        )
    return out


def build_opportunity(
    raw_weight: float,
    processed_weight: float,
    raw_material_cost: float,
    processing_cost: float,
    selling_price_per_kg: float,
    profit: float,
) -> dict:
    current_yield = (processed_weight / raw_weight) * 100
    plus_one_pw = min(((current_yield + 1) / 100) * raw_weight, raw_weight)
    yield_gain = (
        _profit_for(
            raw_material_cost,
            processing_cost,
            selling_price_per_kg,
            processed_weight,
            processed_weight=plus_one_pw,
        )["profit"]
        - profit
    )
    price_gain = (
        _profit_for(
            raw_material_cost,
            processing_cost,
            selling_price_per_kg,
            processed_weight,
            selling_price=selling_price_per_kg * 1.05,
        )["profit"]
        - profit
    )
    cost_gain = (
        _profit_for(
            raw_material_cost,
            processing_cost,
            selling_price_per_kg,
            processed_weight,
            processing_cost=processing_cost * 0.95,
        )["profit"]
        - profit
    )
    candidates = [
        ("yield", yield_gain),
        ("price", price_gain),
        ("cost", cost_gain),
    ]
    lever, gain = max(candidates, key=lambda c: c[1])
    texts = {
        "yield": "Improving processing yield has the strongest potential impact on this batch.",
        "price": "Securing a better selling price has the strongest potential impact on this batch.",
        "cost": "Reducing processing cost has the strongest potential impact on this batch.",
    }
    return {"lever": lever, "gain": gain, "text": texts[lever]}


def _inr(value: float, decimals: int = 0) -> str:
    if decimals == 2:
        return f"₹{value:,.2f}"
    return f"₹{value:,.0f}"


def build_takeaway(
    yield_percent: float,
    yield_assessment: str,
    financial_assessment: str,
    overall_assessment: str,
    has_benchmark: bool,
    expected_min: float | None,
    expected_max: float | None,
    profit: float,
    break_even_gap_per_kg: float,
    processing_cost: float,
    total_cost: float,
    opportunity: dict,
) -> dict:
    headlines = {
        "JACKPOT": "An exceptional batch — strong yield and strong economics.",
        "EXCELLENT": "A strong batch based on the entered values.",
        "GOOD": "A healthy batch based on the entered values.",
        "AVERAGE": "A modest batch — worth reviewing before repeating.",
        "BAD": "A weak batch — review costs and pricing before repeating.",
        "WORST_DEAL": "This batch looks unprofitable based on the entered values.",
        "INVALID": "Profitability calculated — yield rating needs an expected range.",
    }
    if not has_benchmark:
        yield_line = (
            f"Your yield is {yield_percent:.2f}%. "
            "Add your expected yield range to see how it compares."
        )
    elif yield_assessment in ("JACKPOT", "EXCELLENT"):
        yield_line = (
            f"Your yield of {yield_percent:.2f}% is above the expected "
            f"{expected_min}–{expected_max}% range."
        )
    elif yield_assessment == "GOOD":
        yield_line = (
            f"Your yield of {yield_percent:.2f}% is within the expected "
            f"{expected_min}–{expected_max}% range."
        )
    elif yield_assessment == "AVERAGE":
        yield_line = (
            f"Your yield of {yield_percent:.2f}% is slightly below the expected "
            f"{expected_min}–{expected_max}% range."
        )
    else:
        yield_line = (
            f"Your yield of {yield_percent:.2f}% is well below the expected "
            f"{expected_min}–{expected_max}% range."
        )

    if profit < 0 or financial_assessment == "WORST_DEAL":
        finance_line = (
            "At the current selling price the batch does not cover its costs "
            f"({_inr(break_even_gap_per_kg, 2)}/kg below break-even)."
        )
    elif financial_assessment == "BAD":
        finance_line = (
            "The selling price is only just above break-even "
            f"(+{_inr(break_even_gap_per_kg, 2)}/kg), leaving almost no margin."
        )
    else:
        finance_line = (
            f"Your selling price is {_inr(break_even_gap_per_kg, 2)}/kg above "
            f"break-even, leaving an estimated profit of {_inr(profit)}."
        )

    processing_share = (processing_cost / total_cost * 100) if total_cost > 0 else 0
    if processing_share >= 30:
        watch_line = (
            f"Processing cost is responsible for {processing_share:.0f}% of the "
            "total batch cost — the largest lever after yield."
        )
    else:
        watch_line = (
            f"Processing cost is {processing_share:.0f}% of the total batch cost; "
            "raw material dominates this batch."
        )

    if opportunity["gain"] > 0:
        opportunity_line = (
            f"{opportunity['text']} "
            f"Estimated effect: about {_inr(opportunity['gain'])} on profit."
        )
    else:
        opportunity_line = (
            "At these values, none of the modelled changes improve profit — "
            "revisit the input prices."
        )

    return {
        "headline": headlines[overall_assessment],
        "yield_line": yield_line,
        "finance_line": finance_line,
        "watch_line": watch_line,
        "opportunity_line": opportunity_line,
    }


def analyze(
    spice: str,
    raw_weight: float,
    processed_weight: float,
    raw_cost_per_kg: float,
    processing_cost: float,
    advanced_costs: dict | None,
    selling_price_per_kg: float,
    expected_min_yield: float | None,
    expected_max_yield: float | None,
) -> dict:
    """Full batch analysis. Assumes inputs already validated by schemas."""
    advanced_total = sum_advanced_costs(advanced_costs)
    processing_total = advanced_total if advanced_total > 0 else processing_cost

    ratio_x = raw_weight / processed_weight
    yield_percent = (processed_weight / raw_weight) * 100
    yield_loss_percent = 100 - yield_percent

    raw_material_cost = raw_weight * raw_cost_per_kg
    total_cost = raw_material_cost + processing_total

    revenue = processed_weight * selling_price_per_kg
    profit = revenue - total_cost
    profit_margin = (profit / revenue * 100) if revenue != 0 else 0.0

    effective_cost_per_kg = total_cost / processed_weight
    profit_per_kg = selling_price_per_kg - effective_cost_per_kg
    break_even_price = total_cost / processed_weight
    break_even_gap = selling_price_per_kg - break_even_price

    has_benchmark = expected_min_yield is not None and expected_max_yield is not None
    midpoint: float | None = None
    if expected_min_yield is not None and expected_max_yield is not None:
        midpoint = (expected_min_yield + expected_max_yield) / 2
    deviation = (yield_percent - midpoint) if midpoint is not None else None

    yield_assessment = classify_yield(
        yield_percent, expected_min_yield, expected_max_yield
    )
    financial_assessment = classify_financial(
        profit, profit_margin, selling_price_per_kg, break_even_price
    )
    overall_assessment = combine_overall(
        yield_assessment,
        financial_assessment,
        profit_margin,
        selling_price_per_kg,
        break_even_price,
    )

    cost_breakdown = [{"label": "Raw material", "amount": raw_material_cost}]
    if advanced_costs and advanced_total > 0:
        labels = {
            "labour": "Labour",
            "drying": "Drying",
            "energy": "Energy / fuel",
            "transport": "Transport",
            "packaging": "Packaging",
            "other": "Other",
        }
        for key in ADVANCED_COST_KEYS:
            amount = float(advanced_costs.get(key) or 0)
            if amount > 0:
                cost_breakdown.append({"label": labels[key], "amount": amount})
    else:
        cost_breakdown.append({"label": "Processing", "amount": processing_total})

    scenarios = build_scenarios(
        raw_weight,
        processed_weight,
        raw_material_cost,
        processing_total,
        selling_price_per_kg,
    )
    opportunity = build_opportunity(
        raw_weight,
        processed_weight,
        raw_material_cost,
        processing_total,
        selling_price_per_kg,
        profit,
    )
    takeaway = build_takeaway(
        yield_percent,
        yield_assessment,
        financial_assessment,
        overall_assessment,
        has_benchmark,
        expected_min_yield,
        expected_max_yield,
        profit,
        break_even_gap,
        processing_total,
        total_cost,
        opportunity,
    )

    return {
        "ratio_x": ratio_x,
        "yield_percent": yield_percent,
        "yield_loss_percent": yield_loss_percent,
        "raw_material_cost": raw_material_cost,
        "processing_cost": processing_total,
        "total_cost": total_cost,
        "cost_breakdown": cost_breakdown,
        "revenue": revenue,
        "profit": profit,
        "profit_margin": profit_margin,
        "effective_cost_per_kg": effective_cost_per_kg,
        "profit_per_kg": profit_per_kg,
        "break_even_price": break_even_price,
        "break_even_gap_per_kg": break_even_gap,
        "benchmark_provided": has_benchmark,
        "expected_midpoint": midpoint,
        "deviation_from_benchmark": deviation,
        "yield_assessment": yield_assessment,
        "financial_assessment": financial_assessment,
        "overall_assessment": overall_assessment,
        "scenarios": scenarios,
        "opportunity": opportunity,
        "takeaway": takeaway,
    }
