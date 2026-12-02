"""What happens when an expression changes state, and when a deal closes.

Two endpoints move an expression between states: the trader's status
change (``PATCH /traders/expressions/{id}``) and the trader's close of a
deal (``POST /traders/bids/{id}/close``). Both notify the farmer and
both leave an audit trail, so that logic lives here once instead of
being written twice and drifting apart.

Everything in this module is best-effort bookkeeping around a change
that has already been committed: a failed audit write or a failed
notification must not undo the change the trader asked for, so they are
logged and swallowed.
"""

import logging
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog, BidExpression, Trader, TraderBid, User
from app.services.notification_service import NotificationService

logger = logging.getLogger("spicikles.bid_deals")

# The states a farmer's expression can be in. "transacted" is the one
# that means the deal behind the bid is done.
TERMINAL_FROM_TRADER = {"declined"}


def _display_name(user: User | None, fallback: str) -> str:
    if user is None:
        return fallback
    return user.name or user.email.split("@")[0]


async def audit_expression_transition(
    db: AsyncSession,
    *,
    expression: BidExpression,
    status: str,
    actor: User,
    old_status: str,
    action: str = "bid_expression.status_changed",
) -> None:
    """Record who moved an expression from one state to another."""
    try:
        db.add(
            AuditLog(
                actor_id=actor.id,
                actor_email=actor.email,
                actor_role=actor.role,
                action=action,
                entity_type="bid_expression",
                # AuditLog.entity_id is text. A UUID here is refused by
                # asyncpg, and the failed commit leaves the session in a
                # broken transaction that fails everything after it.
                entity_id=str(expression.id),
                outcome="success",
                before_state={"status": old_status},
                after_state={"status": status},
            )
        )
        await db.commit()
    except Exception:  # noqa: BLE001 — the state change is already committed;
        # a failed audit write must not fail the user's request. Roll the
        # session back so the failed statement cannot poison the next one.
        logger.warning("Audit trail write failed", exc_info=True)
        await db.rollback()


async def notify_expression_transition(
    db: AsyncSession,
    *,
    expression: BidExpression,
    bid: TraderBid,
    status: str,
    actor: User,
    notify_actor: bool = True,
) -> None:
    """Tell the farmer - and the trader - that an expression changed.

    ``notify_actor`` is False when the actor is the trader who just made
    the change: they are looking at the screen that made it, so a
    notification saying so is noise.
    """
    try:
        farmer_result = await db.execute(
            select(User).where(User.id == expression.farmer_id)
        )
        farmer_user = farmer_result.scalar_one_or_none()
        trader_result = await db.execute(select(User).where(User.id == actor.id))
        trader_user = trader_result.scalar_one_or_none()

        farmer_name = _display_name(farmer_user, "A farmer")
        trader_name = _display_name(trader_user, "A trader")

        notification_svc = NotificationService(db)

        if status == "contacted" and farmer_user:
            await notification_svc.create_and_notify(
                user_id=farmer_user.id,
                type="trader_contacted",
                title="Trader Reached Out",
                body=f"{trader_name} has contacted you about your {bid.commodity} expression",
                metadata={
                    "bid_id": bid.public_id,
                    "expression_id": str(expression.id),
                    "commodity": bid.commodity,
                },
            )

        elif status == "declined" and farmer_user:
            await notification_svc.create_and_notify(
                user_id=farmer_user.id,
                type="bid_declined",
                title="Expression Declined",
                body=f"{trader_name} declined your expression for {bid.commodity}",
                metadata={
                    "bid_id": bid.public_id,
                    "expression_id": str(expression.id),
                    "commodity": bid.commodity,
                },
            )

        elif status == "transacted":
            if farmer_user:
                await notification_svc.create_and_notify(
                    user_id=farmer_user.id,
                    type="bid_completed",
                    title="Deal Completed!",
                    body=f"Your {bid.commodity} deal with {trader_name} was completed successfully!",
                    metadata={
                        "bid_id": bid.public_id,
                        "expression_id": str(expression.id),
                        "commodity": bid.commodity,
                    },
                )
            if trader_user and notify_actor:
                await notification_svc.create_and_notify(
                    user_id=trader_user.id,
                    type="bid_completed",
                    title="Deal Completed!",
                    body=f"Your {bid.commodity} deal with {farmer_name} was completed successfully!",
                    metadata={
                        "bid_id": bid.public_id,
                        "expression_id": str(expression.id),
                        "commodity": bid.commodity,
                    },
                )
        # Email + push jobs for the same real event. Idempotency keys use the
        # expression and status so retries never produce duplicate mail.
        from app.core.config import settings
        from app.services.email.email_queue import enqueue

        if farmer_user and status in ("contacted", "declined", "transacted"):
            await enqueue(
                db,
                channel="email",
                notification_type="bid_update",
                payload={
                    "recipient": farmer_user.email,
                    "subject": f"{settings.app_name}: your {bid.commodity} bid was {status}",
                    "template_name": "bid_update",
                    "context": {
                        "user_name": farmer_name,
                        "commodity": bid.commodity,
                        "price_per_kg": str(bid.bid_price_per_kg),
                        "status": status,
                        "bid_url": f"{settings.password_reset_base_url}/en/bids",
                    },
                },
                idempotency_key=f"bid-email:{expression.id}:{status}:farmer",
                user_id=farmer_user.id,
            )
            await enqueue(
                db,
                channel="push",
                notification_type="bid_update",
                payload={
                    "title": f"Bid {status}",
                    "body": f"Your {bid.commodity} expression was {status}.",
                    "url": "/en/bids",
                },
                idempotency_key=f"bid-push:{expression.id}:{status}:farmer",
                user_id=farmer_user.id,
            )
    except Exception:  # noqa: BLE001 — the status update itself is already
        # committed; a failed notification must not fail the request.
        logger.warning("Status-change notification failed", exc_info=True)
        await db.rollback()


async def notify_bid_closed(
    db: AsyncSession,
    *,
    bid: TraderBid,
    closed_expression: BidExpression,
    actor: User,
) -> None:
    """Tell the other farmers who wanted this bid that it is gone.

    Their expression stays open - the conversation with the trader is
    still worth having - but the bid they were interested in has been
    taken off the marketplace by someone else's deal. Leaving them
    waiting on a bid that can no longer trade is the worse outcome.
    """
    try:
        result = await db.execute(
            select(BidExpression).where(
                BidExpression.trader_bid_id == bid.id,
                BidExpression.id != closed_expression.id,
                BidExpression.status.notin_(["transacted", "declined"]),
            )
        )
        others = result.scalars().all()
        if not others:
            return

        trader_name = _display_name(actor, "A trader")
        notification_svc = NotificationService(db)
        for expression in others:
            await notification_svc.create_and_notify(
                user_id=expression.farmer_id,
                type="bid_closed",
                title="Bid Closed",
                body=(
                    f"{trader_name} closed their {bid.commodity} bid with another "
                    "farmer. This bid is no longer available."
                ),
                metadata={
                    "bid_id": bid.public_id,
                    "expression_id": str(expression.id),
                    "commodity": bid.commodity,
                },
            )
    except Exception:  # noqa: BLE001 — the deal is already closed; a failed
        # notification must not fail the request.
        logger.warning("Bid-closed notification failed", exc_info=True)
        await db.rollback()


def now_utc() -> datetime:
    return datetime.now(UTC)


async def trader_for_user(db: AsyncSession, user_id) -> Trader | None:
    """The trader profile behind a user account, if there is one."""
    result = await db.execute(select(Trader).where(Trader.user_id == user_id))
    return result.scalar_one_or_none()
