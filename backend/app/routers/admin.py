import uuid
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limiter import check_rate_limit
from app.models import User, Trader, TraderBid, LiveRate, RecoveryRequest

router = APIRouter(prefix="/admin", tags=["admin"])


async def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Admin access required", "code": "NOT_ADMIN"},
        )
    return current_user


@router.get("/traders", response_model=list[dict])
async def list_all_traders(
    verified: bool = None,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    query = select(Trader)
    if verified is not None:
        query = query.where(Trader.verified == verified)
    query = query.order_by(Trader.created_at.desc())

    result = await db.execute(query)
    traders = result.scalars().all()

    return [
        {
            "id": str(t.id),
            "user_id": str(t.user_id),
            "store_name": t.store_name,
            "verified": t.verified,
            "zone": t.zone,
            "created_at": t.created_at.isoformat(),
        }
        for t in traders
    ]


@router.patch("/traders/{trader_id}/verify", response_model=dict)
async def verify_trader(
    trader_id: str,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    try:
        tid = uuid.UUID(trader_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid trader ID", "code": "INVALID_ID"},
        )

    result = await db.execute(select(Trader).where(Trader.id == tid))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )

    trader.verified = True
    await db.commit()

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "verified": True,
    }


@router.patch("/traders/{trader_id}", response_model=dict)
async def update_trader(
    trader_id: str,
    store_name: str = None,
    zone: str = None,
    address: str = None,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    try:
        tid = uuid.UUID(trader_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid trader ID", "code": "INVALID_ID"},
        )

    result = await db.execute(select(Trader).where(Trader.id == tid))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )

    if store_name is not None:
        trader.store_name = store_name
    if zone is not None:
        trader.zone = zone
    if address is not None:
        trader.address = address

    await db.commit()

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "verified": trader.verified,
        "zone": trader.zone,
    }


@router.get("/stats")
async def get_admin_stats(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    now = datetime.now(timezone.utc)
    month_ago = now - timedelta(days=30)

    total_users_result = await db.execute(select(func.count(User.id)))
    total_users = total_users_result.scalar()

    active_farmers_result = await db.execute(
        select(func.count(User.id)).where(User.role == "farmer")
    )
    active_farmers = active_farmers_result.scalar()

    active_traders_result = await db.execute(
        select(func.count(User.id)).where(User.role == "trader")
    )
    active_traders = active_traders_result.scalar()

    total_trades_result = await db.execute(select(func.count(TraderBid.id)))
    total_trades = total_trades_result.scalar()

    recent_users_result = await db.execute(
        select(User).order_by(User.created_at.desc()).limit(10)
    )
    recent_users = [
        {
            "id": str(u.id),
            "name": u.email.split("@")[0],
            "email": u.email,
            "role": u.role,
            "created_at": u.created_at.isoformat(),
        }
        for u in recent_users_result.scalars().all()
    ]

    return {
        "total_users": total_users or 0,
        "active_farmers": active_farmers or 0,
        "active_traders": active_traders or 0,
        "total_trades": total_trades or 0,
        "recent_users": recent_users,
    }


@router.get("/health")
async def get_system_health(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    db_ok = False
    last_scrape = None
    try:
        await db.execute(select(func.count(LiveRate.id)))
        db_ok = True
    except Exception:
        pass

    try:
        scrape_result = await db.execute(
            select(LiveRate.scraped_at)
            .order_by(LiveRate.scraped_at.desc())
            .limit(1)
        )
        last_scrape_row = scrape_result.scalar_one_or_none()
        if last_scrape_row:
            last_scrape = last_scrape_row.isoformat()
    except Exception:
        pass

    return {
        "database": "Connected" if db_ok else "Error",
        "database_healthy": db_ok,
        "last_scrape": last_scrape,
        "api": "Operational",
        "api_healthy": True,
    }


@router.post("/send-recovery-code")
async def send_recovery_code(
    user_email: str,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    check_rate_limit(f"admin:recovery:{user_email}", max_attempts=5, window_seconds=3600)

    result = await db.execute(select(User).where(User.email == user_email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail={"detail": "User not found", "code": "USER_NOT_FOUND"})

    if not user.two_factor_enabled:
        raise HTTPException(status_code=400, detail={"detail": "User does not have 2FA enabled", "code": "2FA_NOT_ENABLED"})

    recovery_code = f"{int.from_bytes(__import__('secrets').token_bytes(3), 'big') % 1000000:06d}"
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)

    recovery = RecoveryRequest(
        user_id=user.id,
        recovery_code=recovery_code,
        expires_at=expires_at,
    )
    db.add(recovery)
    await db.commit()

    from app.services.email_service import send_recovery_code_email
    await send_recovery_code_email(user.email, user.name or user.email.split("@")[0], recovery_code)

    return {"message": f"Recovery code sent to {user.email}", "expires_at": expires_at.isoformat()}
