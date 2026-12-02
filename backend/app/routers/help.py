"""Floating support widget API.

Three affordances, all reachable without signing in:

* ``POST /help/submit`` files a ticket. Anonymous by design — the top reason
  someone needs help is that they cannot sign in. The contact address is stored
  verbatim; when it (or the session) resolves to an account the ticket is
  linked to it for administrator context, never as proof of identity.
* ``POST /help/threads/unlock`` reads replies without email delivery: the
  sender proves they are the linked account by entering a live TOTP code. This
  only works for accounts with two-factor authentication enabled, and the
  failure for "unknown email", "no 2FA on that account" and "wrong code" is the
  same answer, so the endpoint cannot be used to probe either.
* ``GET /help/threads`` reads the same for a signed-in user via their session.

Enumeration resistance is the load-bearing property here: no response ever
distinguishes an unregistered address from one missing two-factor
authentication from one that simply typed a wrong code.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import decode_token
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limiter import check_rate_limit
from app.models import HelpReply, HelpTicket, User
from app.services import totp_service

router = APIRouter(prefix="/help", tags=["help"])

security = HTTPBearer(auto_error=False)

_TICKET_LIMIT = 20
# The exact answer every failed unlock returns, regardless of why it failed.
_UNLOCK_FAILED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail={
        "detail": (
            "Could not unlock a support thread. Check that the email address and "
            "6-digit authenticator code are correct, and that two-factor "
            "authentication is switched on for that account."
        ),
        "code": "SUPPORT_UNLOCK_FAILED",
    },
)


class HelpSubmitRequest(BaseModel):
    topic: Literal[
        "cannot_sign_in",
        "lost_data",
        "two_factor_problem",
        "listing_or_trade_problem",
        "other",
    ]
    message: str = Field(min_length=3, max_length=2000)
    email: EmailStr


class HelpUnlockRequest(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=8)


def _now() -> datetime:
    return datetime.now(UTC)


def _ticket_json(ticket: HelpTicket, replies: list) -> dict:
    return {
        "id": str(ticket.id),
        "topic": ticket.topic,
        "message": ticket.message,
        "status": ticket.status,
        "created_at": ticket.created_at.isoformat(),
        "updated_at": ticket.updated_at.isoformat(),
        "replies": [
            {
                "id": str(reply.id),
                "body": reply.body,
                "created_at": reply.created_at.isoformat(),
                "email_sent": reply.email_sent,
            }
            for reply in replies
        ],
    }


async def _get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """Resolve the signed-in account if the request carries a valid session.

    Anonymous is a first-class state for the help widget, so every failure
    degrades to ``None`` instead of raising. The candidate order mirrors
    ``get_current_user`` (bearer header, then cookies). Suspension is
    deliberately not enforced — a suspended account is exactly the one that
    needs a support thread — but deleted accounts are invisible.
    """
    candidates: list[str] = []
    if credentials:
        candidates.append(credentials.credentials)
    for cookie_name in ("access_token", "__Host-access_token"):
        cookie_token = request.cookies.get(cookie_name)
        if cookie_token:
            candidates.append(cookie_token)

    for token in candidates:
        payload = decode_token(token)
        user_id = payload.get("sub")
        token_type = payload.get("type")
        if not user_id or token_type != "access":
            continue
        try:
            from uuid import UUID

            uid = UUID(user_id)
        except (ValueError, TypeError):
            continue
        user = (
            await db.execute(
                select(User).where(User.id == uid, User.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if user:
            return user
    return None


async def _threads_for(
    db: AsyncSession,
    *,
    user_id=None,
    contact_email: str | None = None,
) -> list[HelpTicket]:
    """Tickets visible to one identity: owned ones plus unowned ones addressed
    to the same contact address. Bounded, newest first, replies in order."""
    query = (
        select(HelpTicket).order_by(HelpTicket.created_at.desc()).limit(_TICKET_LIMIT)
    )
    if user_id is None and contact_email is None:
        return []
    if user_id is None:
        query = query.where(
            HelpTicket.user_id.is_(None), HelpTicket.contact_email == contact_email
        )
    elif contact_email is None:
        query = query.where(HelpTicket.user_id == user_id)
    else:
        query = query.where(
            (HelpTicket.user_id == user_id)
            | (
                HelpTicket.user_id.is_(None)
                & (HelpTicket.contact_email == contact_email)
            )
        )
    tickets = (await db.execute(query)).scalars().all()
    return list(tickets)


async def _replies_by_ticket(db: AsyncSession, ticket_ids: list) -> dict:
    """Replies grouped by parent ticket, oldest first.

    Deliberately one bounded query rather than relationship traversal:
    under asyncio, touching a lazy ``HelpTicket.replies`` would attempt IO
    outside the greenlet (the same trap the reports router avoids by querying
    its notes directly).
    """
    grouped: dict = {}
    if not ticket_ids:
        return grouped
    rows = (
        (
            await db.execute(
                select(HelpReply)
                .where(HelpReply.ticket_id.in_(ticket_ids))
                .order_by(HelpReply.created_at)
            )
        )
        .scalars()
        .all()
    )
    for reply in rows:
        grouped.setdefault(reply.ticket_id, []).append(reply)
    return grouped


@router.post("/submit", status_code=status.HTTP_201_CREATED)
async def submit_ticket(
    body: HelpSubmitRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(_get_optional_user),
):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"help_submit:{client_ip}", max_attempts=5, window_seconds=3600)

    normalized_email = body.email.lower()
    # Per-address budget as well: one IP shouldn't be able to redirect every
    # reply to someone else's address, and one address shouldn't be flooded.
    check_rate_limit(
        f"help_submit_email:{normalized_email}", max_attempts=5, window_seconds=3600
    )

    linked_user = current_user
    if linked_user is None:
        # Anonymous submitters get account context if the address matches a
        # real account — the administrator sees the account facts beside the
        # message. This link is admin-facing only and never revealed here.
        linked_user = (
            await db.execute(
                select(User).where(
                    User.email == normalized_email,
                    User.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()

    ticket = HelpTicket(
        user_id=linked_user.id if linked_user else None,
        contact_email=normalized_email,
        topic=body.topic,
        message=body.message.strip(),
        status="open",
    )
    db.add(ticket)
    await db.flush()

    from app.services.email.email_queue import enqueue

    await enqueue(
        db,
        channel="email",
        notification_type="support_confirmation",
        payload={
            "recipient": normalized_email,
            "subject": "We received your Spicikles support request",
            "template_name": "support_confirmation",
            "context": {
                "user_name": (linked_user.name if linked_user else "there")
                or "there",
                "ticket_id": str(ticket.id)[:8],
                "topic": body.topic,
            },
        },
        idempotency_key=f"support-confirm:{ticket.id}",
        user_id=linked_user.id if linked_user else None,
    )
    await db.commit()

    # Content and addresses are redacted from logs; only the shape is recorded.
    logging.getLogger("spicikles.help").info(
        "Help ticket filed (topic hinted, ip redacted, %s chars)",
        len(body.message),
    )

    return {
        "status": "ok",
        "ticket_id": str(ticket.id),
        "received": True,
    }


@router.post("/threads/unlock")
async def unlock_threads(
    body: HelpUnlockRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    normalized_email = body.email.lower()
    # Login-grade lockout, keyed on attacker-supplied input AND the address, so
    # a victim's address cannot be ground for six-digit codes from one IP
    # forever and one IP cannot grind many accounts for free.
    check_rate_limit(
        f"help_unlock:{client_ip}:{normalized_email}",
        max_attempts=5,
        window_seconds=18000,
    )

    user = (
        await db.execute(
            select(User).where(
                User.email == normalized_email, User.deleted_at.is_(None)
            )
        )
    ).scalar_one_or_none()

    # Timing-discipline dummy: without a real account (or a real secret) the
    # verify work still runs against a stand-in secret, matching login's
    # bcrypt dummy so an unknown address costs the same as a known one.
    secret = (
        user.two_factor_secret
        if user and user.two_factor_enabled and user.two_factor_secret
        else None
    )
    verified = totp_service.verify_code(secret, body.code.strip()) if secret else False
    if not verified:
        if secret is None:
            # Burn a real verification round against a deterministic stand-in
            # secret when there is nothing real to verify against, so an
            # unknown address cannot be told apart from a wrong code by timing.
            totp_service.verify_code("Q" * 32, body.code.strip())
        raise _UNLOCK_FAILED

    tickets = await _threads_for(
        db,
        user_id=user.id,
        contact_email=normalized_email,
    )
    grouped = await _replies_by_ticket(db, [ticket.id for ticket in tickets])
    return {
        "account_name": user.name,
        "email": normalized_email,
        "tickets": [
            _ticket_json(ticket, grouped.get(ticket.id, [])) for ticket in tickets
        ],
    }


@router.get("/threads")
async def my_threads(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """A signed-in user reads their own threads with the session alone."""
    tickets = await _threads_for(
        db, user_id=current_user.id, contact_email=current_user.email.lower()
    )
    grouped = await _replies_by_ticket(db, [ticket.id for ticket in tickets])
    return {
        "account_name": current_user.name,
        "email": current_user.email,
        "tickets": [
            _ticket_json(ticket, grouped.get(ticket.id, [])) for ticket in tickets
        ],
    }
