"""Support inbox: tickets filed from the floating help widget.

The widget itself is anonymous-first, so most tickets arrive with a contact
address and no session. When the address resolves to an account the ticket
carries that account's context; it never carries a proof — reading a thread
through the widget is gated on a TOTP proof in the public router.

Statuses are deliberately three. ``open`` is fresh, ``answered`` means at
least one reply exists (the reply endpoint sets it, so it cannot lie), and
``closed`` is decided by an operator. A closed ticket can be reopened.

Audit discipline mirrors the rest of the console: every reply and every status
change is recorded, with the reply body deliberately excluded from the trail —
support messages are user content, and the audit log should not grow a second
copy of them.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import AdminContext, require_permission
from app.core.permissions import SUPPORT_MANAGE, SUPPORT_READ
from app.models import HelpReply, HelpTicket, User
from app.routers.admin.common import (
    Page,
    bad_request,
    count_rows,
    not_found,
    pagination_params,
    parse_uuid,
)
from app.services import audit as audit_service

logger = logging.getLogger("spicikles.help")

router = APIRouter(prefix="/support", tags=["admin"])

TicketStatus = Literal["open", "answered", "closed"]

_ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "open": {"answered", "closed"},
    "answered": {"closed", "open"},
    "closed": {"open"},
}

# Human names for the widget's topics, used in email subjects. Keep in step
# with the chips in the help widget and the topics accepted by /help/submit.
TOPIC_LABELS = {
    "cannot_sign_in": "I can't sign in to my account",
    "lost_data": "I lost my app data",
    "two_factor_problem": "My 2FA / recovery code isn't working",
    "listing_or_trade_problem": "Problem with a listing or trade",
    "other": "Something else",
}


class ReplyRequest(BaseModel):
    body: str = Field(min_length=2, max_length=2000)
    # Whether to queue the reply as an email when SendGrid is configured. When
    # it is not configured, the reply is still stored and the flag only records
    # what was attempted.
    email_copy: bool = True


class StatusRequest(BaseModel):
    status: TicketStatus
    reason: str = Field(min_length=3, max_length=500)


def _now() -> datetime:
    return datetime.now(UTC)


async def _replies_count(db: AsyncSession, ticket_ids) -> dict:
    counted = (
        await db.execute(
            select(HelpReply.ticket_id, func.count())
            .where(HelpReply.ticket_id.in_(ticket_ids))
            .group_by(HelpReply.ticket_id)
        )
    ).all()
    return {ticket_id: int(n) for ticket_id, n in counted}


def _ticket_row(ticket: HelpTicket, replies_count: int = 0) -> dict:
    return {
        "id": str(ticket.id),
        "created_at": ticket.created_at.isoformat(),
        "updated_at": ticket.updated_at.isoformat(),
        "contact_email": ticket.contact_email,
        "topic": ticket.topic,
        "message": ticket.message,
        "status": ticket.status,
        "linked": ticket.user_id is not None,
        "replies_count": replies_count,
    }


@router.get("")
async def list_tickets(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SUPPORT_READ)),
    status_filter: TicketStatus | None = Query(None, alias="status"),
    search: str | None = Query(None, max_length=120),
    page: int = 1,
    page_size: int = 25,
):
    page, page_size = pagination_params(page, page_size)

    query = select(HelpTicket)
    if status_filter:
        query = query.where(HelpTicket.status == status_filter)
    if search:
        escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(HelpTicket.contact_email.ilike(f"%{escaped}%"))

    total = await count_rows(db, query)
    query = query.order_by(HelpTicket.updated_at.desc())

    tickets = (
        (await db.execute(query.offset((page - 1) * page_size).limit(page_size)))
        .scalars()
        .all()
    )
    counts = await _replies_count(db, [t.id for t in tickets]) if tickets else {}

    return Page(page=page, page_size=page_size, total=total).envelope(
        [_ticket_row(ticket, counts.get(ticket.id, 0)) for ticket in tickets]
    )


@router.get("/summary")
async def tickets_summary(
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SUPPORT_READ)),
):
    by_status = (
        await db.execute(
            select(HelpTicket.status, func.count()).group_by(HelpTicket.status)
        )
    ).all()
    return {"by_status": {name: int(n) for name, n in by_status}}


@router.get("/{ticket_id}")
async def get_ticket(
    ticket_id: str,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SUPPORT_READ)),
):
    tid = parse_uuid(ticket_id, "INVALID_TICKET_ID")
    ticket = (
        await db.execute(select(HelpTicket).where(HelpTicket.id == tid))
    ).scalar_one_or_none()
    if not ticket:
        raise not_found("TICKET_NOT_FOUND", "That support ticket does not exist.")

    # Replies in one bounded query — the reports-router idiom. Traversing the
    # ORM relationship here would attempt lazy IO outside the greenlet.
    replies = (
        (
            await db.execute(
                select(HelpReply)
                .where(HelpReply.ticket_id == tid)
                .order_by(HelpReply.created_at)
            )
        )
        .scalars()
        .all()
    )

    payload = _ticket_row(ticket, len(replies))
    payload["replies"] = [
        {
            "id": str(reply.id),
            "body": reply.body,
            "email_sent": reply.email_sent,
            "created_at": reply.created_at.isoformat(),
            "author_id": str(reply.author_id) if reply.author_id else None,
        }
        for reply in replies
    ]
    payload["allowed_status_transitions"] = sorted(
        _ALLOWED_STATUS_TRANSITIONS.get(ticket.status, set())
    )

    if ticket.user_id:
        user = (
            await db.execute(select(User).where(User.id == ticket.user_id))
        ).scalar_one_or_none()
        if user:
            payload["account"] = {
                "id": str(user.id),
                "email": user.email,
                "name": user.name,
                "role": user.role,
                "two_factor_enabled": user.two_factor_enabled,
                "suspended": user.suspended_at is not None,
                "deleted": user.deleted_at is not None,
                "href": f"/admin/users/{user.id}",
            }
    return payload


@router.post("/{ticket_id}/reply", status_code=201)
async def reply_to_ticket(
    ticket_id: str,
    request: Request,
    body: ReplyRequest,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SUPPORT_MANAGE)),
):
    """Answer a ticket. The ticket becomes ``answered`` whether or not mail
    goes out, so the status always matches what the sender could have received."""
    tid = parse_uuid(ticket_id, "INVALID_TICKET_ID")
    ticket = (
        await db.execute(select(HelpTicket).where(HelpTicket.id == tid))
    ).scalar_one_or_none()
    if not ticket:
        raise not_found("TICKET_NOT_FOUND", "That support ticket does not exist.")

    email_sent = False
    if body.email_copy:
        from app.services.email_service import send_support_reply_email

        email_sent = await send_support_reply_email(
            ticket.contact_email,
            subject=TOPIC_LABELS.get(ticket.topic, "Support reply"),
            body_text=body.body.strip(),
        )

    reply = HelpReply(
        ticket_id=ticket.id,
        author_id=ctx.user.id,
        body=body.body.strip(),
        email_sent=email_sent,
    )
    db.add(reply)
    ticket.updated_at = _now()
    if ticket.status == "open":
        ticket.status = "answered"

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="support.ticket_replied",
        entity_type="help_ticket",
        entity_id=ticket.id,
        after={"status": ticket.status},
        reason="Reply recorded on help ticket",
        context={"email_sent": email_sent, "linked": ticket.user_id is not None},
        request=request,
    )
    await db.commit()

    return {
        "id": str(reply.id),
        "ticket_id": str(ticket.id),
        "status": ticket.status,
        "email_sent": email_sent,
        "created_at": reply.created_at.isoformat(),
    }


@router.post("/{ticket_id}/status")
async def set_ticket_status(
    ticket_id: str,
    request: Request,
    body: StatusRequest,
    db: AsyncSession = Depends(get_db),
    ctx: AdminContext = Depends(require_permission(SUPPORT_MANAGE)),
):
    tid = parse_uuid(ticket_id, "INVALID_TICKET_ID")
    ticket = (
        await db.execute(select(HelpTicket).where(HelpTicket.id == tid))
    ).scalar_one_or_none()
    if not ticket:
        raise not_found("TICKET_NOT_FOUND", "That support ticket does not exist.")

    if body.status not in _ALLOWED_STATUS_TRANSITIONS.get(ticket.status, set()):
        raise bad_request(
            "INVALID_TRANSITION",
            f"A {ticket.status} ticket cannot move to {body.status}.",
        )

    before = ticket.status
    ticket.status = body.status
    ticket.updated_at = _now()

    await audit_service.record_audit(
        db,
        actor=ctx.user,
        admin_role=ctx.admin_role,
        action="support.ticket_status_changed",
        entity_type="help_ticket",
        entity_id=ticket.id,
        before={"status": before},
        after={"status": ticket.status},
        reason=body.reason,
        request=request,
    )
    await db.commit()

    return {"id": str(ticket.id), "status": ticket.status}
