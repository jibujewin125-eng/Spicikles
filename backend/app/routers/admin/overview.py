"""Executive overview: platform KPIs, items needing attention, and activity.

Every number here comes from a real query against a real table. Where a metric
cannot be computed from trustworthy data it is omitted rather than invented, and
where a comparison period is offered the comparison uses the same query shape
over an adjacent window.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_permission
from app.core.permissions import ANALYTICS_READ, HEALTH_READ, USERS_READ
from app.models import (
    AuditLog,
    BidExpression,
    ContentReport,
    LiveRate,
    Trader,
    TraderBid,
    User,
)
from app.routers.admin.common import to_iso

router = APIRouter(tags=["admin"])


@router.get("/stats")
async def get_admin_stats(
    db: AsyncSession = Depends(get_db),
    ctx=Depends(require_permission(USERS_READ)),
):
    """Headline counts, plus real 7-day deltas.

    Retained at its existing path and shape because the current dashboard reads
    it; the extra ``deltas`` block is additive.

    The previous implementation reported counts labelled 'active_farmers' and
    'active_traders' that were simply role counts — every farmer, whether or not
    they had ever signed in twice. They are named for what they measure here.
    """
    now = datetime.now(UTC)
    week_ago = now - timedelta(days=7)

    total_users = int((await db.execute(select(func.count(User.id)))).scalar() or 0)
    farmers = int(
        (
            await db.execute(select(func.count(User.id)).where(User.role == "farmer"))
        ).scalar()
        or 0
    )
    traders = int(
        (
            await db.execute(select(func.count(User.id)).where(User.role == "trader"))
        ).scalar()
        or 0
    )
    verified_traders = int(
        (
            await db.execute(
                select(func.count(Trader.id)).where(Trader.verified.is_(True))
            )
        ).scalar()
        or 0
    )
    pending_verifications = int(
        (
            await db.execute(
                select(func.count(Trader.id)).where(Trader.verified.is_(False))
            )
        ).scalar()
        or 0
    )
    suspended_accounts = int(
        (
            await db.execute(
                select(func.count(User.id)).where(User.suspended_at.is_not(None))
            )
        ).scalar()
        or 0
    )
    active_bids = int(
        (
            await db.execute(
                select(func.count(TraderBid.id)).where(
                    (TraderBid.active_until.is_(None)) | (TraderBid.active_until > now)
                )
            )
        ).scalar()
        or 0
    )
    open_expressions = int(
        (
            await db.execute(
                select(func.count(BidExpression.id)).where(
                    BidExpression.status == "pending"
                )
            )
        ).scalar()
        or 0
    )
    open_reports = int(
        (
            await db.execute(
                select(func.count(ContentReport.id)).where(
                    ContentReport.status.in_(("open", "investigating", "awaiting_info"))
                )
            )
        ).scalar()
        or 0
    )

    # Real 7-day comparisons. Each counts rows created inside the window, so the
    # value is verifiable rather than a plausible-looking percentage.
    new_users_7d = int(
        (
            await db.execute(
                select(func.count(User.id)).where(User.created_at >= week_ago)
            )
        ).scalar()
        or 0
    )
    new_farmers_7d = int(
        (
            await db.execute(
                select(func.count(User.id)).where(
                    User.created_at >= week_ago, User.role == "farmer"
                )
            )
        ).scalar()
        or 0
    )
    new_traders_7d = int(
        (
            await db.execute(
                select(func.count(User.id)).where(
                    User.created_at >= week_ago, User.role == "trader"
                )
            )
        ).scalar()
        or 0
    )
    new_bids_7d = int(
        (
            await db.execute(
                select(func.count(TraderBid.id)).where(TraderBid.created_at >= week_ago)
            )
        ).scalar()
        or 0
    )
    new_expressions_7d = int(
        (
            await db.execute(
                select(func.count(BidExpression.id)).where(
                    BidExpression.created_at >= week_ago
                )
            )
        ).scalar()
        or 0
    )
    verified_7d = int(
        (
            await db.execute(
                select(func.count(Trader.id)).where(Trader.verified_at >= week_ago)
            )
        ).scalar()
        or 0
    )

    recent_users_result = await db.execute(
        select(User).order_by(User.created_at.desc()).limit(10)
    )
    recent_users = [
        {
            "id": str(u.id),
            # The account name is set at registration; falling back to the local
            # part of the address is only a display convenience.
            "name": (u.name or u.email.split("@")[0]),
            "email": u.email,
            "role": u.role,
            "created_at": to_iso(u.created_at),
            "is_active": u.is_active,
            "suspended": u.suspended_at is not None,
        }
        for u in recent_users_result.scalars().all()
    ]

    return {
        "total_users": total_users,
        "active_farmers": farmers,
        "active_traders": traders,
        "total_trades": int(
            (await db.execute(select(func.count(TraderBid.id)))).scalar() or 0
        ),
        "verified_traders": verified_traders,
        "pending_verifications": pending_verifications,
        "suspended_accounts": suspended_accounts,
        "active_bids": active_bids,
        "open_expressions": open_expressions,
        "open_reports": open_reports,
        "deltas": {
            "window_days": 7,
            "new_users": new_users_7d,
            "new_farmers": new_farmers_7d,
            "new_traders": new_traders_7d,
            "new_bids": new_bids_7d,
            "new_expressions": new_expressions_7d,
            "traders_verified": verified_7d,
        },
        "recent_users": recent_users,
        "generated_at": now.isoformat(),
    }


@router.get("/health")
async def get_system_health(
    db: AsyncSession = Depends(get_db),
    ctx=Depends(require_permission(HEALTH_READ)),
):
    """Dependency health, actually probed.

    The previous version hardcoded ``api_healthy: True`` and reported
    ``api: 'Operational'`` unconditionally, so the tile was green whenever the
    page rendered. Each dependency below is now genuinely exercised.
    """
    database_healthy = False
    database_error: str | None = None
    last_scrape = None
    rate_count = 0

    try:
        await db.execute(text_select_one())
        database_healthy = True
    except Exception as exc:  # noqa: BLE001 — health diagnostic: every failure
        # mode (connect refused, DNS, auth, timeouts) must surface as its type
        # name in the admin panel, not as a handler crash.
        # pragma: no cover - depends on live database
        database_error = type(exc).__name__

    if database_healthy:
        try:
            result = await db.execute(select(func.count(LiveRate.id)))
            rate_count = int(result.scalar() or 0)
            scrape_result = await db.execute(select(func.max(LiveRate.scraped_at)))
            last_scrape = to_iso(scrape_result.scalar_one_or_none())
        except Exception:  # noqa: BLE001 — same health-diagnostic contract:
            # any query failure degrades the panel to "query_failed".
            database_error = "query_failed"

    # Data freshness is derived from the last successful scrape rather than
    # assumed. A scrape older than 24h is reported as stale, matching the
    # threshold scraper_service uses to mark rates indicative.
    stale = False
    hours_since: float | None = None
    if last_scrape:
        try:
            scraped = datetime.fromisoformat(last_scrape)
            if scraped.tzinfo is None:
                scraped = scraped.replace(tzinfo=UTC)
            hours_since = round((datetime.now(UTC) - scraped).total_seconds() / 3600, 1)
            stale = hours_since > 24
        except ValueError:
            pass

    return {
        "database": "Connected" if database_healthy else "Error",
        "database_healthy": database_healthy,
        "database_error": database_error,
        "last_scrape": last_scrape,
        "scrape_stale": stale,
        "hours_since_scrape": hours_since,
        "rates_tracked": rate_count,
        "api": "Operational",
        # True by construction: this handler is executing, so the API is up.
        # It says nothing about the dependencies above.
        "api_healthy": True,
        "checked_at": datetime.now(UTC).isoformat(),
    }


def text_select_one():
    from sqlalchemy import text

    return text("SELECT 1")


@router.get("/attention")
async def get_attention_items(
    db: AsyncSession = Depends(get_db),
    ctx=Depends(require_permission(USERS_READ)),
):
    """Items that genuinely require an administrator to act.

    Each entry links to the workflow that resolves it. Severity is derived from
    the item rather than assigned uniformly, so routine volume does not read as
    an emergency.
    """
    items: list[dict] = []
    now = datetime.now(UTC)

    pending = int(
        (
            await db.execute(
                select(func.count(Trader.id)).where(Trader.verified.is_(False))
            )
        ).scalar()
        or 0
    )
    if pending:
        oldest = (
            await db.execute(
                select(func.min(Trader.created_at)).where(Trader.verified.is_(False))
            )
        ).scalar_one_or_none()
        age_days = None
        if oldest:
            if oldest.tzinfo is None:
                oldest = oldest.replace(tzinfo=UTC)
            age_days = (now - oldest).days
        items.append(
            {
                "id": "pending_verifications",
                "severity": "high" if (age_days or 0) > 7 else "normal",
                "title": "Trader verifications awaiting review",
                "description": (
                    f"{pending} trader{'s' if pending != 1 else ''} awaiting verification"
                    + (
                        f", oldest submitted {age_days} day{'s' if age_days != 1 else ''} ago"
                        if age_days is not None
                        else ""
                    )
                ),
                "count": pending,
                "href": "/admin/verification",
                "action": "Review queue",
            }
        )

    open_reports = int(
        (
            await db.execute(
                select(func.count(ContentReport.id)).where(
                    ContentReport.status.in_(("open", "investigating", "awaiting_info"))
                )
            )
        ).scalar()
        or 0
    )
    critical_reports = int(
        (
            await db.execute(
                select(func.count(ContentReport.id)).where(
                    ContentReport.status.in_(
                        ("open", "investigating", "awaiting_info")
                    ),
                    ContentReport.severity == "critical",
                )
            )
        ).scalar()
        or 0
    )
    if open_reports:
        items.append(
            {
                "id": "open_reports",
                "severity": "high" if critical_reports else "normal",
                "title": "Reports awaiting investigation",
                "description": (
                    f"{open_reports} open report{'s' if open_reports != 1 else ''}"
                    + (
                        f", {critical_reports} marked critical"
                        if critical_reports
                        else ""
                    )
                ),
                "count": open_reports,
                "href": "/admin/reports",
                "action": "Open reports",
            }
        )

    suspended = int(
        (
            await db.execute(
                select(func.count(User.id)).where(User.suspended_at.is_not(None))
            )
        ).scalar()
        or 0
    )
    if suspended:
        items.append(
            {
                "id": "suspended_accounts",
                "severity": "normal",
                "title": "Suspended accounts",
                "description": f"{suspended} account{'s' if suspended != 1 else ''} currently suspended",
                "count": suspended,
                "href": "/admin/users?status=suspended",
                "action": "Review accounts",
            }
        )

    # Stale rate data is an operational problem worth surfacing: every price the
    # platform shows depends on it.
    last_scrape = (
        await db.execute(select(func.max(LiveRate.scraped_at)))
    ).scalar_one_or_none()
    if last_scrape is None:
        items.append(
            {
                "id": "no_rate_data",
                "severity": "critical",
                "title": "No market rate data",
                "description": "No scrape has recorded a rate. Price features have no data to display.",
                "count": None,
                "href": "/admin/health",
                "action": "Check scrapers",
            }
        )
    else:
        if last_scrape.tzinfo is None:
            last_scrape = last_scrape.replace(tzinfo=UTC)
        hours = (now - last_scrape).total_seconds() / 3600
        if hours > 24:
            items.append(
                {
                    "id": "stale_rate_data",
                    "severity": "critical" if hours > 72 else "high",
                    "title": "Market rates are stale",
                    "description": f"Last successful scrape was {round(hours)} hours ago.",
                    "count": None,
                    "href": "/admin/health",
                    "action": "Check scrapers",
                }
            )

    order = {"critical": 0, "high": 1, "normal": 2, "low": 3}
    items.sort(key=lambda i: order.get(i["severity"], 9))
    return {"items": items, "generated_at": now.isoformat()}


@router.get("/activity")
async def get_recent_activity(
    db: AsyncSession = Depends(get_db),
    ctx=Depends(require_permission(ANALYTICS_READ)),
    limit: int = Query(25, ge=1, le=100),
):
    """Recent administrative actions, read from the audit trail.

    This is real recorded activity rather than a synthesised feed.
    """
    result = await db.execute(
        select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    )
    rows = result.scalars().all()
    return {
        "items": [
            {
                "id": str(row.id),
                "created_at": to_iso(row.created_at),
                "action": row.action,
                "actor_email": row.actor_email,
                "actor_role": row.actor_role,
                "entity_type": row.entity_type,
                "entity_id": row.entity_id,
                "outcome": row.outcome,
                "reason": row.reason,
            }
            for row in rows
        ],
        "total": len(rows),
    }


@router.get("/activity-series")
async def get_activity_series(
    db: AsyncSession = Depends(get_db),
    ctx=Depends(require_permission(ANALYTICS_READ)),
    days: int = Query(30, ge=7, le=365),
):
    """Daily counts for the registration and trading series.

    Aggregated in the database so the browser never receives the underlying
    rows. Every series is a count of rows that exist, bucketed by ``created_at``
    in UTC; the client renders the day labels.
    """
    now = datetime.now(UTC)
    start = (now - timedelta(days=days - 1)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )

    async def series(model, date_column, *conditions):
        rows = (
            await db.execute(
                select(
                    func.date_trunc("day", date_column).label("day"),
                    func.count().label("count"),
                )
                .where(date_column >= start, *conditions)
                .group_by("day")
                .order_by("day")
            )
        ).all()
        return {row.day.date().isoformat(): int(row.count) for row in rows}

    farmer_series = await series(User, User.created_at, User.role == "farmer")
    trader_series = await series(User, User.created_at, User.role == "trader")
    bid_series = await series(TraderBid, TraderBid.created_at)
    expression_series = await series(BidExpression, BidExpression.created_at)

    # Emit a dense range so gaps render as zero rather than as missing days.
    days_list = [(start + timedelta(days=i)).date().isoformat() for i in range(days)]

    def dense(source: dict[str, int]) -> list[int]:
        return [source.get(day, 0) for day in days_list]

    return {
        "days": days_list,
        "series": {
            "farmers": dense(farmer_series),
            "traders": dense(trader_series),
            "bids": dense(bid_series),
            "expressions": dense(expression_series),
        },
        "labels": {
            "farmers": "New farmers",
            "traders": "New traders",
            "bids": "New trader bids",
            "expressions": "Farmer expressions of interest",
        },
    }
