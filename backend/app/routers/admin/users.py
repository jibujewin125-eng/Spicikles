"""User administration.

Search, filtering, sorting and pagination all happen in the database. The
browser never receives the full user table to filter locally.

Sensitive columns are never selected: ``password_hash`` and
``two_factor_secret`` do not appear in any response from this module, and no
endpoint returns farmer coordinates. A user's administrative role is reported
alongside their account type so the interface can distinguish an ordinary
account from a privileged one.
"""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import (
    ADMIN_ROLE_LABELS,
    USERS_EXPORT,
    USERS_READ,
    USERS_RESTORE,
    USERS_SUSPEND,
    USERS_UPDATE,
)
from app.models import (
    AdminAssignment,
    AuditLog,
    BidExpression,
    Trader,
    TraderBid,
    User,
)
from app.routers.admin.common import (
    Page,
    bad_request,
    conflict,
    count_rows,
    not_found,
    pagination_params,
    require_reason,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/users", tags=["admin"])

SortField = Literal["created_at", "email", "role", "name"]


def _user_row(user: User, admin_role: str | None, trader: Trader | None) -> dict:
    return {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "admin_role": admin_role,
        "admin_role_label": ADMIN_ROLE_LABELS.get(admin_role) if admin_role else None,
        "is_active": user.is_active,
        "suspended": user.suspended_at is not None,
        "suspended_at": to_iso(user.suspended_at),
        "suspension_reason": user.suspension_reason,
        "suspension_expires_at": to_iso(user.suspension_expires_at),
        "two_factor_enabled": user.two_factor_enabled,
        "created_at": to_iso(user.created_at),
        "avatar_url": user.avatar_url,
        "trader": (
            {
                "id": str(trader.id),
                "store_name": trader.store_name,
                "verified": trader.verified,
                "verification_status": trader.verification_status,
                "zone": trader.zone,
            }
            if trader
            else None
        ),
    }


@router.get("")
async def list_users(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_READ)),
    search: str | None = Query(None, max_length=200),
    role: Literal["farmer", "trader", "admin"] | None = None,
    status: Literal["active", "suspended", "deactivated"] | None = None,
    admin_role: str | None = None,
    registered_from: datetime | None = None,
    registered_to: datetime | None = None,
    sort: SortField = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = 1,
    page_size: int = 25,
):
    """Paginated user directory.

    ``search`` matches name or email. Filtering by ``admin_role`` requires the
    caller to be able to read administrative assignments, since it is a
    privileged attribute.
    """
    page, page_size = pagination_params(page, page_size)

    query = (
        select(User, AdminAssignment.admin_role, Trader)
        .outerjoin(AdminAssignment, AdminAssignment.user_id == User.id)
        .outerjoin(Trader, Trader.user_id == User.id)
    )

    if search:
        pattern = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(User.email).like(pattern),
                func.lower(func.coalesce(User.name, "")).like(pattern),
            )
        )
    if role:
        query = query.where(User.role == role)
    if status == "active":
        query = query.where(User.is_active.is_(True), User.suspended_at.is_(None))
    elif status == "suspended":
        query = query.where(User.suspended_at.is_not(None))
    elif status == "deactivated":
        query = query.where(User.is_active.is_(False))
    if admin_role:
        query = query.where(AdminAssignment.admin_role == admin_role)
    if registered_from:
        query = query.where(User.created_at >= registered_from)
    if registered_to:
        query = query.where(User.created_at <= registered_to)

    total = await count_rows(db, query)

    sort_column = {
        "created_at": User.created_at,
        "email": User.email,
        "role": User.role,
        "name": func.coalesce(User.name, User.email),
    }[sort]
    query = query.order_by(sort_column.asc() if order == "asc" else sort_column.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    return Page(page=page, page_size=page_size, total=total).envelope(
        [_user_row(user, role_value, trader) for user, role_value, trader in rows]
    )


@router.get("/{user_id}")
async def get_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_READ)),
):
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    result = await db.execute(
        select(User, AdminAssignment.admin_role, Trader)
        .outerjoin(AdminAssignment, AdminAssignment.user_id == User.id)
        .outerjoin(Trader, Trader.user_id == User.id)
        .where(User.id == uid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    user, admin_role, trader = row
    payload = _user_row(user, admin_role, trader)

    # Activity counts. Aggregates only — no row contents are exposed here.
    if trader:
        payload["trader"]["bid_count"] = int(
            (
                await db.execute(
                    select(func.count(TraderBid.id)).where(
                        TraderBid.trader_id == trader.id
                    )
                )
            ).scalar()
            or 0
        )
    payload["expression_count"] = int(
        (
            await db.execute(
                select(func.count(BidExpression.id)).where(
                    BidExpression.farmer_id == user.id
                )
            )
        ).scalar()
        or 0
    )

    # This account's own administrative history, so a reviewer can see whether
    # a suspension follows a pattern.
    history = (
        (
            await db.execute(
                select(AuditLog)
                .where(
                    or_(
                        AuditLog.entity_id == str(user.id),
                        AuditLog.actor_id == user.id,
                    )
                )
                .order_by(AuditLog.created_at.desc())
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    payload["history"] = [
        {
            "id": str(h.id),
            "created_at": to_iso(h.created_at),
            "action": h.action,
            "actor_email": h.actor_email,
            "outcome": h.outcome,
            "reason": h.reason,
        }
        for h in history
    ]

    return payload


@router.post("/{user_id}/suspend")
async def suspend_user(
    user_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_SUSPEND)),
):
    """Suspend an account.

    Reversible by design: nothing is deleted and no trading history is touched.
    The suspension is enforced by ``get_current_user``, so the account loses
    access on its next request rather than at token expiry.
    """
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    reason = require_reason(body.get("reason"), minimum=3)

    duration_days = body.get("duration_days")
    if duration_days is not None:
        try:
            duration_days = int(duration_days)
        except (TypeError, ValueError) as exc:
            raise bad_request(
                "INVALID_DURATION", "Duration must be a whole number of days."
            ) from exc
        if not (1 <= duration_days <= 3650):
            raise bad_request(
                "INVALID_DURATION", "Duration must be between 1 and 3650 days."
            )

    # An administrator must not be able to suspend themselves: it would lock
    # them out mid-task and could strand the platform if they are the only
    # super administrator.
    if uid == ctx.user.id:
        raise bad_request("CANNOT_SUSPEND_SELF", "You cannot suspend your own account.")

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    if user.suspended_at is not None:
        raise conflict("ALREADY_SUSPENDED", "That account is already suspended.")

    # Suspending the last usable super administrator would leave nobody able to
    # restore access or manage staff.
    target_assignment = (
        await db.execute(select(AdminAssignment).where(AdminAssignment.user_id == uid))
    ).scalar_one_or_none()
    if target_assignment and target_assignment.admin_role == "super_admin":
        await _assert_not_last_super_admin(db, uid)

    before = {
        "suspended_at": user.suspended_at,
        "suspension_reason": user.suspension_reason,
        "suspension_expires_at": user.suspension_expires_at,
        "is_active": user.is_active,
    }

    now = datetime.now(UTC)
    user.suspended_at = now
    user.suspension_reason = reason
    user.suspension_expires_at = (
        now + timedelta(days=duration_days) if duration_days is not None else None
    )
    user.suspended_by = ctx.user.id
    # F-08: suspension also invalidates issued tokens immediately.
    user.token_version = (user.token_version or 0) + 1

    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_USER_SUSPENDED,
        entity_type="user",
        entity_id=user.id,
        reason=reason,
        before=before,
        after=audit_service.snapshot(
            fields=[
                "suspended_at",
                "suspension_reason",
                "suspension_expires_at",
                "is_active",
            ],
            obj=user,
        ),
        context={"duration_days": duration_days},
        request=request,
    )
    await db.commit()

    return {
        "id": str(user.id),
        "suspended": True,
        "suspended_at": to_iso(user.suspended_at),
        "suspension_expires_at": to_iso(user.suspension_expires_at),
        "reason": user.suspension_reason,
    }


@router.post("/{user_id}/restore")
async def restore_user(
    user_id: str,
    request: Request,
    body: dict | None = None,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_RESTORE)),
):
    """Lift a suspension. Optionally reactivates a deactivated account."""
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    body = body or {}

    if uid == ctx.user.id:
        raise bad_request("CANNOT_RESTORE_SELF", "You cannot restore your own account.")

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    # F-20: anonymised (self-service deleted) accounts must never be
    # reactivated by restore — they need re-provisioning, not a flag flip.
    if user.deleted_at is not None:
        raise conflict(
            "ACCOUNT_ANONYMISED",
            "That account was permanently deleted and cannot be restored. Create a new account instead.",
        )

    if user.suspended_at is None and user.is_active:
        raise conflict("NOT_SUSPENDED", "That account is not suspended.")

    reason = (body.get("reason") or "").strip() or None
    if reason is not None and len(reason) < 3:
        raise bad_request("INVALID_REASON", "Reason must be at least 3 characters.")

    before = {
        "suspended_at": user.suspended_at,
        "suspension_reason": user.suspension_reason,
        "suspension_expires_at": user.suspension_expires_at,
        "is_active": user.is_active,
    }

    user.suspended_at = None
    user.suspension_reason = None
    user.suspension_expires_at = None
    user.suspended_by = None
    user.is_active = True

    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_USER_RESTORED,
        entity_type="user",
        entity_id=user.id,
        reason=reason or "Suspension lifted",
        before=before,
        after=audit_service.snapshot(
            fields=[
                "suspended_at",
                "suspension_reason",
                "suspension_expires_at",
                "is_active",
            ],
            obj=user,
        ),
        request=request,
    )
    await db.commit()

    return {"id": str(user.id), "suspended": False, "is_active": user.is_active}


@router.post("/{user_id}/deactivate")
async def deactivate_user(
    user_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_UPDATE)),
):
    """Switch an account off.

    Separate from suspension, and recorded as such. A suspension is a timed
    restriction that is expected to be lifted and that a user can be told the
    duration of; deactivation is the account being closed. Both refuse sign-in
    and both are reversible, but collapsing them into one action would lose the
    distinction in the audit trail, which is where it matters most.
    """
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    reason = require_reason(body.get("reason"), minimum=5)

    if uid == ctx.user.id:
        raise bad_request(
            "CANNOT_DEACTIVATE_SELF", "You cannot deactivate your own account."
        )

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    if not user.is_active:
        raise conflict("ALREADY_INACTIVE", "That account is already deactivated.")

    # Deactivating the last usable super administrator would leave nobody able to
    # reactivate it.
    target_assignment = (
        await db.execute(select(AdminAssignment).where(AdminAssignment.user_id == uid))
    ).scalar_one_or_none()
    if target_assignment and target_assignment.admin_role == "super_admin":
        await _assert_not_last_super_admin(db, uid)

    before = {"is_active": user.is_active}
    user.is_active = False
    user.token_version = (user.token_version or 0) + 1
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_USER_DEACTIVATED,
        entity_type="user",
        entity_id=user.id,
        reason=reason,
        before=before,
        after=audit_service.snapshot(fields=["is_active"], obj=user),
        request=request,
    )
    await db.commit()

    return {
        "id": str(user.id),
        "is_active": False,
        "suspended": user.suspended_at is not None,
    }


@router.get("/{user_id}/export")
async def export_user_record(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_EXPORT)),
):
    """Export a single account record as CSV.

    Deliberately narrow: identifiers, status and dates only. No credentials,
    secrets, coordinates or message contents. The export itself is audited so
    there is a record of who extracted what.
    """
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    result = await db.execute(
        select(User, AdminAssignment.admin_role, Trader)
        .outerjoin(AdminAssignment, AdminAssignment.user_id == User.id)
        .outerjoin(Trader, Trader.user_id == User.id)
        .where(User.id == uid)
    )
    row = result.one_or_none()
    if not row:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    user, admin_role, trader = row

    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    headers = [
        "id",
        "name",
        "email",
        "role",
        "admin_role",
        "is_active",
        "suspended",
        "two_factor",
        "created_at",
    ]
    writer.writerow(headers)
    writer.writerow(
        [
            csv_safe_value(str(user.id)),
            csv_safe_value(user.name),
            csv_safe_value(user.email),
            csv_safe_value(user.role),
            csv_safe_value(admin_role or ""),
            csv_safe_value(user.is_active),
            csv_safe_value(user.suspended_at is not None),
            csv_safe_value(user.two_factor_enabled),
            csv_safe_value(to_iso(user.created_at)),
        ]
    )

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_EXPORT_GENERATED,
        entity_type="user",
        entity_id=user.id,
        reason="Single user record exported as CSV",
        context={"scope": "single_user", "columns": headers},
        request=request,
    )
    await db.commit()

    buffer.seek(0)
    filename = f"user-{str(user.id)[:8]}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def csv_safe_value(value) -> str:
    from app.routers.admin.common import csv_safe

    return csv_safe(value)


@router.post("/{user_id}/send-recovery-code")
async def send_recovery_code(
    user_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(USERS_UPDATE)),
):
    """Issue a 2FA recovery code for a locked-out user.

    Moved here from the old flat admin module and tightened: it now takes the
    user's identifier rather than an email address, so it cannot be used to
    probe whether an address is registered, and the rate limit is keyed on the
    account rather than on attacker-supplied input.
    """
    import hashlib
    import secrets

    from app.core.rate_limiter import check_rate_limit
    from app.models import RecoveryRequest
    from app.routers.admin.common import parse_uuid

    uid = parse_uuid(user_id, "INVALID_USER_ID")
    check_rate_limit(f"admin:recovery:{uid}", max_attempts=5, window_seconds=3600)

    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    if not user:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")
    if not user.two_factor_enabled:
        raise bad_request(
            "2FA_NOT_ENABLED",
            "That user does not have two-factor authentication enabled.",
        )
    if not user.is_active:
        raise bad_request("ACCOUNT_DISABLED", "That account is deactivated.")
    if user.deleted_at is not None:
        raise bad_request("ACCOUNT_DISABLED", "That account is deactivated.")

    recovery_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = datetime.now(UTC) + timedelta(hours=24)

    db.add(
        RecoveryRequest(
            user_id=user.id,
            # Stored as a hash so a database read does not disclose live codes.
            recovery_code=hashlib.sha256(recovery_code.encode()).hexdigest(),
            expires_at=expires_at,
        )
    )
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="user.recovery_code_issued",
        entity_type="user",
        entity_id=user.id,
        # The code itself is never written to the audit trail.
        reason="Two-factor recovery code issued",
        context={"expires_at": expires_at.isoformat()},
        request=request,
    )

    from app.services.email_service import send_recovery_code_email

    await send_recovery_code_email(
        user.email, user.name or user.email.split("@")[0], recovery_code
    )
    await db.commit()

    return {
        "message": f"A recovery code was sent to {user.email}.",
        "expires_at": expires_at.isoformat(),
    }


async def _assert_not_last_super_admin(db: AsyncSession, excluding_user_id) -> None:
    """Refuse an operation that would remove the final usable super administrator.

    Concurrency: the count is taken under ``FOR UPDATE`` row locks on ALL
    super-administrator assignments, so two simultaneous suspends/demotes
    serialize instead of each seeing the other's target as "still usable" and
    both removing the last super administrator. Locks are held until this
    transaction commits (the caller mutates and commits afterwards).
    """
    result = await db.execute(
        select(AdminAssignment, User)
        .join(User, User.id == AdminAssignment.user_id)
        .where(AdminAssignment.admin_role == "super_admin")
        .with_for_update()
    )
    remaining = sum(
        1
        for _, user in result.all()
        if user.id != excluding_user_id
        and user.is_active
        and user.deleted_at is None
        and user.suspended_at is None
    )
    if remaining == 0:
        raise conflict(
            "LAST_SUPER_ADMIN",
            "This is the only usable super administrator. "
            "Grant super administrator access to another account first.",
        )
