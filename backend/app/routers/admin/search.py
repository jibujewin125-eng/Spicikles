"""Administrative global search.

Results are grouped by entity type and each group is gated by the permission
that governs reading it, so an administrator without ``users.read`` receives no
user results at all — not results with the fields blanked out.

Every query is bounded and searches only the columns an administrator needs to
identify a record. There is no database-wide text search, and no private field
such as message content, a password hash, a TOTP secret or a location is
searchable or returned.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import (
    AUDIT_READ,
    LISTINGS_READ,
    TRADERS_READ,
    USERS_READ,
    permissions_for_role,
)
from app.models import AdminAssignment, AuditLog, Trader, TraderBid, User
from app.routers.admin.common import to_iso

router = APIRouter(prefix="/search", tags=["admin"])

_PER_GROUP_LIMIT = 5


@router.get("")
async def global_search(
    q: str = Query(..., min_length=2, max_length=120),
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_READ)),
):
    """Search users, traders, listings and audit records.

    Requires at least ``users.read`` to be reachable at all; individual groups
    then additionally require their own permission.
    """
    term = q.strip()
    pattern = f"%{term.lower()}%"
    held = permissions_for_role(ctx.admin_role)

    groups: list[dict[str, Any]] = []

    # ---- Users ----
    if USERS_READ in held:
        result = await db.execute(
            select(User, AdminAssignment.admin_role)
            .outerjoin(AdminAssignment, AdminAssignment.user_id == User.id)
            .where(
                or_(
                    func.lower(User.email).like(pattern),
                    func.lower(func.coalesce(User.name, "")).like(pattern),
                )
            )
            .order_by(User.created_at.desc())
            .limit(_PER_GROUP_LIMIT)
        )
        items = [
            {
                "id": str(user.id),
                "title": user.name or user.email,
                "subtitle": user.email,
                # ``admin_role`` is the joined ``AdminAssignment.admin_role`` from
                # the query above, not a column on User. Reading ``user.admin_role``
                # raises AttributeError because the model has no such attribute.
                "badge": admin_role or user.role,
                "status": "suspended"
                if user.suspended_at
                else ("active" if user.is_active else "deactivated"),
                "href": f"/admin/users/{user.id}",
            }
            for user, admin_role in result.all()
        ]
        if items:
            groups.append({"type": "user", "label": "Users", "items": items})

    # ---- Traders ----
    if TRADERS_READ in held:
        result = await db.execute(
            select(Trader)
            .where(
                or_(
                    func.lower(Trader.store_name).like(pattern),
                    func.lower(func.coalesce(Trader.zone, "")).like(pattern),
                )
            )
            .order_by(Trader.created_at.desc())
            .limit(_PER_GROUP_LIMIT)
        )
        items = [
            {
                "id": str(trader.id),
                "title": trader.store_name,
                "subtitle": trader.zone or "No zone recorded",
                "badge": trader.verification_status,
                "href": f"/admin/verification/{trader.id}",
            }
            for trader in result.scalars().all()
        ]
        if items:
            groups.append({"type": "trader", "label": "Traders", "items": items})

    # ---- Listings (trader bids) ----
    if LISTINGS_READ in held:
        result = await db.execute(
            select(TraderBid, Trader)
            .outerjoin(Trader, Trader.id == TraderBid.trader_id)
            .where(
                or_(
                    func.lower(Trader.store_name).like(pattern),
                    func.lower(TraderBid.commodity).like(pattern),
                    func.lower(TraderBid.public_id).like(pattern),
                )
            )
            .order_by(TraderBid.created_at.desc())
            .limit(_PER_GROUP_LIMIT)
        )
        items = [
            {
                "id": str(bid.id),
                "title": f"{bid.commodity} · ₹{float(bid.bid_price_per_kg):,.2f}/kg",
                "subtitle": trader.store_name if trader else "Unknown trader",
                "badge": bid.public_id,
                "href": f"/admin/marketplace/{bid.id}",
            }
            for bid, trader in result.all()
        ]
        if items:
            groups.append({"type": "listing", "label": "Listings", "items": items})

    # ---- Audit records ----
    if AUDIT_READ in held:
        result = await db.execute(
            select(AuditLog)
            .where(
                or_(
                    func.lower(func.coalesce(AuditLog.actor_email, "")).like(pattern),
                    func.lower(AuditLog.action).like(pattern),
                    func.lower(func.coalesce(AuditLog.entity_id, "")).like(pattern),
                )
            )
            .order_by(AuditLog.created_at.desc())
            .limit(_PER_GROUP_LIMIT)
        )
        items = [
            {
                "id": str(entry.id),
                "title": entry.action,
                "subtitle": entry.actor_email or "Unknown actor",
                "badge": entry.outcome,
                "created_at": to_iso(entry.created_at),
                "href": f"/admin/audit?entity_id={entry.entity_id}"
                if entry.entity_id
                else "/admin/audit",
            }
            for entry in result.scalars().all()
        ]
        if items:
            groups.append(
                {"type": "audit_log", "label": "Audit records", "items": items}
            )

    return {
        "query": term,
        "groups": groups,
        "total": sum(len(g["items"]) for g in groups),
    }
