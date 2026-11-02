"""Administrative staff and permissions.

This is the most security-sensitive module in the console. Three invariants are
enforced here, all on the server:

1. **Only a super administrator may grant, change or revoke access.** Guarded by
   the ``admins.manage`` permission, which no other role holds.
2. **Nobody may change their own assignment.** A super administrator cannot
   promote themselves (they already hold the highest role) and, more
   importantly, cannot use this endpoint to retain access after someone else
   revokes it, nor to escalate a colleague without a second pair of eyes.
3. **The last usable super administrator cannot be removed or demoted.** Losing
   the final one would leave nobody able to manage staff, settings or emergency
   controls.

An account must also be an ``admin`` account type to hold an assignment, so a
farmer or trader cannot be granted administrative capability by mistake.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import (
    ADMIN_ROLE_LABELS,
    ADMINS_MANAGE,
    ROLE_PERMISSIONS,
    SUPER_ADMIN,
    is_valid_admin_role,
)
from app.models import AdminAssignment, User
from app.routers.admin.common import (
    bad_request,
    conflict,
    not_found,
    parse_uuid,
    require_reason,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/staff", tags=["admin"])


def _assignment_row(user: User, assignment: AdminAssignment | None) -> dict:
    return {
        "user_id": str(user.id),
        "email": user.email,
        "name": user.name,
        "is_active": user.is_active,
        "suspended": user.suspended_at is not None,
        "admin_role": assignment.admin_role if assignment else None,
        "admin_role_label": ADMIN_ROLE_LABELS.get(assignment.admin_role)
        if assignment
        else None,
        "granted_at": to_iso(assignment.granted_at) if assignment else None,
        "note": assignment.note if assignment else None,
        "permissions": sorted(ROLE_PERMISSIONS.get(assignment.admin_role, frozenset()))
        if assignment
        else [],
    }


@router.get("/roles")
async def list_roles(
    ctx: AdminContext = Depends(require_permission(ADMINS_MANAGE)),
):
    """The available administrative roles and what each may do.

    Served from the same table the guards use, so this cannot drift from the
    permissions actually enforced.
    """
    return {
        "roles": [
            {
                "value": role,
                "label": ADMIN_ROLE_LABELS[role],
                "permissions": sorted(permissions),
                "permission_count": len(permissions),
            }
            for role, permissions in ROLE_PERMISSIONS.items()
        ]
    }


@router.get("")
async def list_staff(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ADMINS_MANAGE)),
):
    """Every account holding an administrative assignment."""
    result = await db.execute(
        select(User, AdminAssignment)
        .join(AdminAssignment, AdminAssignment.user_id == User.id)
        .order_by(AdminAssignment.admin_role, User.email)
    )
    rows = result.all()

    super_admins = [
        u
        for u, a in rows
        if a.admin_role == SUPER_ADMIN and u.is_active and u.suspended_at is None
    ]

    return {
        "items": [_assignment_row(user, assignment) for user, assignment in rows],
        "usable_super_admins": len(super_admins),
        "current_user_id": str(ctx.user.id),
    }


@router.get("/candidates")
async def list_candidates(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ADMINS_MANAGE)),
    search: str = "",
):
    """Admin-type accounts that do not yet hold an assignment.

    Only accounts whose type is already ``admin`` are offered, so granting a
    role never requires first changing someone's account type.
    """
    query = (
        select(User)
        .outerjoin(AdminAssignment, AdminAssignment.user_id == User.id)
        .where(User.role == "admin", AdminAssignment.user_id.is_(None))
        .order_by(User.email)
        .limit(25)
    )
    if search.strip():
        pattern = f"%{search.strip().lower()}%"
        query = query.where(func.lower(User.email).like(pattern))

    result = await db.execute(query)
    return {
        "items": [
            {"id": str(u.id), "email": u.email, "name": u.name}
            for u in result.scalars().all()
        ]
    }


async def _assert_not_last_super_admin(db: AsyncSession, excluding_user_id) -> None:
    """Refuse an operation that would remove the final usable super administrator.

    Concurrency: the count is taken under ``FOR UPDATE`` row locks on ALL
    super-administrator assignments, so two simultaneous suspends/demotes
    serialize instead of each seeing the other's target as "still usable" and
    both removing the last super administrator. Locks are held until this
    transaction commits (the caller mutates and commits afterwards). Soft-deleted
    accounts never count as usable either — they cannot be restored.
    """
    result = await db.execute(
        select(AdminAssignment, User)
        .join(User, User.id == AdminAssignment.user_id)
        .where(AdminAssignment.admin_role == SUPER_ADMIN)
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


@router.post("/{user_id}")
async def grant_role(
    user_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ADMINS_MANAGE)),
):
    """Grant or change an administrative role."""
    uid = parse_uuid(user_id, "INVALID_USER_ID")
    role = (body.get("admin_role") or "").strip()
    if not is_valid_admin_role(role):
        raise bad_request(
            "INVALID_ADMIN_ROLE", "That is not a recognised administrative role."
        )

    # Self-modification is refused outright. A super administrator already holds
    # every permission, so the only thing this could achieve is a privilege
    # change with no second reviewer.
    if uid == ctx.user.id:
        raise bad_request(
            "CANNOT_MODIFY_SELF",
            "You cannot change your own administrative role. "
            "Ask another super administrator.",
        )

    result = await db.execute(select(User).where(User.id == uid))
    user = result.scalar_one_or_none()
    if not user:
        raise not_found("USER_NOT_FOUND", "That user does not exist.")

    if user.role != "admin":
        raise bad_request(
            "NOT_ADMIN_ACCOUNT",
            "That account is not an administrator account. Its account type must be "
            "changed to admin before an administrative role can be granted.",
        )
    if not user.is_active or user.suspended_at is not None:
        raise bad_request(
            "ACCOUNT_UNAVAILABLE",
            "That account is suspended or deactivated and cannot hold administrative access.",
        )

    existing = (
        await db.execute(select(AdminAssignment).where(AdminAssignment.user_id == uid))
    ).scalar_one_or_none()

    if existing:
        if existing.admin_role == role:
            raise conflict(
                "ROLE_UNCHANGED",
                f"That account already holds {ADMIN_ROLE_LABELS[role]}.",
            )
        # Demoting the last super administrator would strand the platform.
        if existing.admin_role == SUPER_ADMIN and role != SUPER_ADMIN:
            await _assert_not_last_super_admin(db, uid)

        before = {"admin_role": existing.admin_role}
        existing.admin_role = role
        existing.granted_by = ctx.user.id
        existing.note = (body.get("note") or "").strip() or None
        await db.flush()
        await audit_service.record_audit(
            db,
            actor=ctx.user,
            admin_role=ctx.admin_role,
            action=audit_service.ACTION_ADMIN_ROLE_CHANGED,
            entity_type="admin_assignment",
            entity_id=user.id,
            reason=(body.get("note") or "").strip()
            or f"Role changed to {ADMIN_ROLE_LABELS[role]}",
            before=before,
            after={"admin_role": role},
            context={"target_email": user.email},
            request=request,
        )
        await db.commit()
        return {"user_id": str(user.id), "admin_role": role, "changed": True}

    assignment = AdminAssignment(
        user_id=user.id,
        admin_role=role,
        granted_by=ctx.user.id,
        note=(body.get("note") or "").strip() or None,
    )
    db.add(assignment)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_ADMIN_GRANTED,
        entity_type="admin_assignment",
        entity_id=user.id,
        reason=(body.get("note") or "").strip() or f"Granted {ADMIN_ROLE_LABELS[role]}",
        before=None,
        after={"admin_role": role, "target_email": user.email},
        request=request,
    )
    await db.commit()
    return {"user_id": str(user.id), "admin_role": role, "changed": True}


@router.post("/{user_id}/revoke")
async def revoke_role(
    user_id: str,
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ADMINS_MANAGE)),
):
    """Revoke administrative access.

    Takes effect on the account's next request, because the role is read from
    the database each time rather than trusted from the token.

    Exposed as POST rather than DELETE because it carries a required reason: the
    shared API client's DELETE helper sends no body, and a revoked administrator's
    reason must not be dropped just to fit that helper.
    """
    uid = parse_uuid(user_id, "INVALID_USER_ID")
    reason = require_reason(body.get("reason"), minimum=5)

    if uid == ctx.user.id:
        raise bad_request(
            "CANNOT_MODIFY_SELF",
            "You cannot revoke your own administrative access. "
            "Ask another super administrator.",
        )

    existing = (
        await db.execute(select(AdminAssignment).where(AdminAssignment.user_id == uid))
    ).scalar_one_or_none()
    if not existing:
        raise not_found(
            "NO_ASSIGNMENT", "That account does not hold an administrative role."
        )

    if existing.admin_role == SUPER_ADMIN:
        await _assert_not_last_super_admin(db, uid)

    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()

    before = {"admin_role": existing.admin_role}
    await db.delete(existing)
    await db.flush()
    # F-08: revocation takes effect on next request via assignment check;
    # bump the epoch as well so any in-flight tokens die immediately.
    if user:
        user.token_version = (user.token_version or 0) + 1
        await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_ADMIN_REVOKED,
        entity_type="admin_assignment",
        entity_id=uid,
        reason=reason,
        before=before,
        after=None,
        context={"target_email": user.email if user else None},
        request=request,
    )
    await db.commit()
    return {"user_id": str(uid), "revoked": True}
