import hashlib
import hmac
import json
import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User, SubscriptionEvent

logger = logging.getLogger("ispice.payments")

router = APIRouter(prefix="/payments", tags=["payments"])


def verify_razorpay_signature(payload: bytes, signature: str) -> bool:
    expected_sig = hmac.new(
        settings.razorpay_webhook_secret.encode(),
        payload,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected_sig, signature)


@router.post("/subscription/create")
async def create_subscription(
    current_user: User = Depends(get_current_user),
):
    import razorpay
    client = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))

    subscription = client.subscription.create({
        "plan_id": settings.razorpay_premium_plan_id,
        "total_count": 24,
        "quantity": 1,
        "customer_notify": 1,
        "notes": {"user_id": str(current_user.id)},
    })

    return {
        "subscription_id": subscription["id"],
        "amount_paise": settings.premium_price_monthly_inr * 100,
        "currency": "INR",
        "key_id": settings.razorpay_key_id,
        "short_url": subscription.get("short_url"),
    }


@router.post("/webhook")
async def payment_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    payload = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")

    if not verify_razorpay_signature(payload, signature):
        logger.warning("Invalid Razorpay webhook signature")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid signature", "code": "INVALID_SIGNATURE"},
        )

    event = json.loads(payload)
    event_type = event.get("event", "")
    event_id = event.get("id", "")
    payload_data = event.get("payload", {})
    subscription = payload_data.get("subscription", {})
    payment = payload_data.get("payment", {})

    # Idempotency: skip if we've already processed this event
    if event_id:
        existing = await db.execute(
            select(SubscriptionEvent).where(SubscriptionEvent.event_type == event_id)
        )
        if existing.scalar_one_or_none():
            logger.info(f"Duplicate webhook event {event_id} — skipping")
            return {"status": "ok"}

    if event_type == "subscription.activated":
        razorpay_sub_id = subscription.get("id", "")
        notes = subscription.get("notes", {})
        user_id = notes.get("user_id")

        if user_id:
            try:
                uid = uuid.UUID(user_id)
            except ValueError:
                logger.error(f"Invalid user_id in webhook notes: {user_id}")
                return {"status": "ok"}

            await db.execute(
                update(User).where(User.id == uid).values(tier="premium")
            )
            sub_event = SubscriptionEvent(
                user_id=uid,
                razorpay_subscription_id=razorpay_sub_id,
                event_type=event_id or event_type,
                amount_paise=payment.get("amount"),
            )
            db.add(sub_event)
            logger.info(f"User {user_id} upgraded to premium via subscription {razorpay_sub_id}")

    elif event_type == "subscription.charged":
        razorpay_sub_id = subscription.get("id", "")
        # Check for either activated or previously charged event
        result = await db.execute(
            select(SubscriptionEvent).where(
                SubscriptionEvent.razorpay_subscription_id == razorpay_sub_id,
                SubscriptionEvent.event_type.in_(["subscription.activated", "subscription.charged"]),
            ).order_by(SubscriptionEvent.id.desc()).limit(1)
        )
        sub_event = result.scalar_one_or_none()
        if sub_event:
            renew_event = SubscriptionEvent(
                user_id=sub_event.user_id,
                razorpay_subscription_id=razorpay_sub_id,
                event_type=event_id or event_type,
                amount_paise=payment.get("amount"),
            )
            db.add(renew_event)
            await db.execute(
                update(User).where(User.id == sub_event.user_id).values(tier="premium")
            )

    return {"status": "ok"}
