"""Platform announcements.

An announcement is delivered, not merely recorded. Publishing one inserts a real
``notifications`` row for every user in the audience, so it appears in their
notification list exactly like any other notification — the same list the
existing frontend already renders. ``recipient_count`` is the number of rows
actually inserted.

Drafting and publishing are separate steps so an announcement can be written and
reviewed before it reaches anyone.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import ANNOUNCEMENTS_SEND
from app.models import Announcement, Notification, User
from app.routers.admin.common import (
    Page,
    bad_request,
    conflict,
    count_rows,
    not_found,
    pagination_params,
    parse_uuid,
    to_iso,
)
from app.services import audit as audit_service

router = APIRouter(prefix="/announcements", tags=["admin"])

Audience = Literal["all", "farmers", "traders", "admins"]
Severity = Literal["info", "warning", "critical"]

AUDIENCE_LABELS = {
    "all": "Everyone",
    "farmers": "Farmers only",
    "traders": "Traders only",
    "admins": "Administrators only",
}

MAX_RECIPIENTS = 50_000


def _audience_filter(audience: str):
    """Build the recipient predicate for an audience.

    Administrators are targeted by account type rather than by administrative
    assignment, so an announcement to administrators reaches every admin-type
    account, which is what an operator would expect.
    """
    if audience == "farmers":
        return User.role == "farmer"
    if audience == "traders":
        return User.role == "trader"
    if audience == "admins":
        return User.role == "admin"
    return None  # everyone


def _announcement_row(row: Announcement, author: User | None) -> dict:
    return {
        "id": str(row.id),
        "title": row.title,
        "body": row.body,
        "audience": row.audience,
        "audience_label": AUDIENCE_LABELS.get(row.audience, row.audience),
        "severity": row.severity,
        "published": row.published,
        "published_at": to_iso(row.published_at),
        "recipient_count": row.recipient_count,
        "created_at": to_iso(row.created_at),
        "created_by": author.email if author else None,
    }


@router.get("")
async def list_announcements(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ANNOUNCEMENTS_SEND)),
    status: Literal["all", "draft", "published"] = "all",
    page: int = 1,
    page_size: int = 25,
):
    page, page_size = pagination_params(page, page_size)

    query = select(Announcement, User).outerjoin(
        User, User.id == Announcement.created_by
    )
    if status == "draft":
        query = query.where(Announcement.published.is_(False))
    elif status == "published":
        query = query.where(Announcement.published.is_(True))

    total = await count_rows(db, query)
    query = query.order_by(Announcement.created_at.desc())

    result = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
    rows = result.all()

    return Page(page=page, page_size=page_size, total=total).envelope(
        [_announcement_row(row, author) for row, author in rows]
    )


@router.get("/audiences")
async def list_audiences(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ANNOUNCEMENTS_SEND)),
):
    """Audience sizes, counted now.

    Shown before an announcement is sent so the sender knows exactly how many
    people it will reach rather than discovering it afterwards.
    """
    counts = {}
    for key, label in AUDIENCE_LABELS.items():
        predicate = _audience_filter(key)
        query = select(func.count(User.id)).where(
            User.is_active.is_(True), User.suspended_at.is_(None)
        )
        if predicate is not None:
            query = query.where(predicate)
        counts[key] = {
            "audience": key,
            "label": label,
            "recipient_count": int((await db.execute(query)).scalar() or 0),
        }
    return {"items": list(counts.values())}


@router.post("")
async def create_announcement(
    request: Request,
    body: dict,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ANNOUNCEMENTS_SEND)),
):
    """Create a draft. Nothing is delivered until it is published."""
    title = (body.get("title") or "").strip()
    text = (body.get("body") or "").strip()
    audience = (body.get("audience") or "all").strip()
    severity = (body.get("severity") or "info").strip()

    if not title:
        raise bad_request("TITLE_REQUIRED", "A title is required.")
    if len(title) > 200:
        raise bad_request(
            "TITLE_TOO_LONG", "The title must be 200 characters or fewer."
        )
    if not text:
        raise bad_request("BODY_REQUIRED", "A message body is required.")
    if audience not in AUDIENCE_LABELS:
        raise bad_request("INVALID_AUDIENCE", "That is not a recognised audience.")
    if severity not in ("info", "warning", "critical"):
        raise bad_request(
            "INVALID_SEVERITY", "Severity must be info, warning or critical."
        )

    announcement = Announcement(
        title=title,
        body=text,
        audience=audience,
        severity=severity,
        published=False,
        created_by=ctx.user.id,
    )
    db.add(announcement)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="announcement.drafted",
        entity_type="announcement",
        entity_id=announcement.id,
        reason=f"Draft announcement for {AUDIENCE_LABELS[audience]}",
        after={"title": title, "audience": audience, "severity": severity},
        request=request,
    )
    await db.commit()

    return _announcement_row(announcement, ctx.user)


@router.post("/{announcement_id}/publish")
async def publish_announcement(
    announcement_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ANNOUNCEMENTS_SEND)),
):
    """Deliver a draft to its audience.

    Publishing twice is refused: the recipients must not receive the same
    announcement again, and the recorded recipient count must stay meaningful.
    """
    aid = parse_uuid(announcement_id, "INVALID_ANNOUNCEMENT_ID")
    announcement = (
        await db.execute(select(Announcement).where(Announcement.id == aid))
    ).scalar_one_or_none()
    if not announcement:
        raise not_found("ANNOUNCEMENT_NOT_FOUND", "That announcement does not exist.")
    if announcement.published:
        raise conflict("ALREADY_PUBLISHED", "That announcement has already been sent.")

    # Recipients: active, not suspended, and matching the audience.
    recipient_query = select(User.id).where(
        User.is_active.is_(True), User.suspended_at.is_(None)
    )
    predicate = _audience_filter(announcement.audience)
    if predicate is not None:
        recipient_query = recipient_query.where(predicate)

    recipient_ids = [row[0] for row in (await db.execute(recipient_query)).all()]
    if len(recipient_ids) > MAX_RECIPIENTS:
        raise bad_request(
            "AUDIENCE_TOO_LARGE",
            f"That audience has {len(recipient_ids)} recipients, which exceeds the "
            f"{MAX_RECIPIENTS} limit for a single announcement.",
        )

    if recipient_ids:
        await db.execute(
            insert(Notification).values(
                [
                    {
                        "user_id": user_id,
                        "type": "announcement",
                        "title": announcement.title,
                        "body": announcement.body,
                        "metadata": {
                            "announcement_id": str(announcement.id),
                            "severity": announcement.severity,
                        },
                        "is_read": False,
                    }
                    for user_id in recipient_ids
                ]
            )
        )

    announcement.published = True
    announcement.published_at = datetime.now(UTC)
    announcement.recipient_count = len(recipient_ids)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action=audit_service.ACTION_ANNOUNCEMENT_SENT,
        entity_type="announcement",
        entity_id=announcement.id,
        reason=f"Sent to {AUDIENCE_LABELS[announcement.audience]}",
        after={
            "title": announcement.title,
            "audience": announcement.audience,
            "severity": announcement.severity,
            "recipient_count": len(recipient_ids),
        },
        request=request,
    )
    await db.commit()

    return _announcement_row(announcement, ctx.user)


@router.delete("/{announcement_id}")
async def delete_draft(
    announcement_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(ANNOUNCEMENTS_SEND)),
):
    """Delete a draft.

    Only drafts can be deleted. A published announcement has already been
    delivered to real people, so it stays as a record of what was said; there is
    no way to retract it from the recipients' notification lists and pretending
    otherwise would be misleading.
    """
    aid = parse_uuid(announcement_id, "INVALID_ANNOUNCEMENT_ID")
    announcement = (
        await db.execute(select(Announcement).where(Announcement.id == aid))
    ).scalar_one_or_none()
    if not announcement:
        raise not_found("ANNOUNCEMENT_NOT_FOUND", "That announcement does not exist.")
    if announcement.published:
        raise conflict(
            "ALREADY_PUBLISHED",
            "A published announcement cannot be deleted: it has already been "
            "delivered and stands as a record of what was communicated.",
        )

    await db.delete(announcement)
    await db.flush()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="announcement.draft_deleted",
        entity_type="announcement",
        entity_id=aid,
        reason="Draft announcement deleted",
        before={"title": announcement.title},
        request=request,
    )
    await db.commit()
    return {"id": str(aid), "deleted": True}
