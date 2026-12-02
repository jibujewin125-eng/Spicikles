"""Web Push subscription management (authenticated)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User
from app.services.push_service import register_subscription, unregister_subscription

router = APIRouter(prefix="/push", tags=["push"])


class SubscribeRequest(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)
    keys: dict[str, str] = Field(min_length=2, max_length=2)
    user_agent: str | None = Field(default=None, max_length=400)


class UnsubscribeRequest(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)


@router.get("/vapid-public-key")
async def vapid_public_key():
    """Safe public key required by the browser's push manager."""
    return {"key": settings.vapid_public_key}


@router.post("/subscribe", status_code=status.HTTP_201_CREATED)
async def subscribe(
    body: SubscribeRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    p256dh = body.keys.get("p256dh")
    auth = body.keys.get("auth")
    if not p256dh or not auth:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid subscription keys", "code": "INVALID_KEYS"},
        )
    ua = request.headers.get("user-agent")
    try:
        sub = await register_subscription(
            db,
            user_id=current_user.id,
            endpoint=body.endpoint,
            p256dh=p256dh,
            auth=auth,
            user_agent=ua or body.user_agent,
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid push endpoint", "code": "INVALID_ENDPOINT"},
        ) from None
    await db.commit()
    return {"status": "subscribed", "id": str(sub.id)}


@router.post("/unsubscribe")
async def unsubscribe(
    body: UnsubscribeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    removed = await unregister_subscription(
        db, user_id=current_user.id, endpoint=body.endpoint
    )
    await db.commit()
    return {"status": "unsubscribed" if removed else "not_found"}
