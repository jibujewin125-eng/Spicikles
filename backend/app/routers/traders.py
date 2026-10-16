import uuid
import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, status
from sqlalchemy import select, desc, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.core.deps import feature_gate, get_current_user, require_role
from app.models import User, Trader, TraderBid, BidExpression
from app.schemas import (
    TraderResponse, TraderDetailPremium, TraderBidCreate, TraderBidUpdate, TraderBidResponse,
    BidExpressionCreate, BidExpressionResponse, TraderLocationUpdate, TraderBusinessTypeUpdate, TraderProfileUpdate,
)
# PAYMENT_GATE_REMOVED — deduct_token, token_gate imports removed from token_guard
from app.services.geo_service import find_nearby_traders, calculate_distance
from app.services.admin_settings import FLAG_TRADER_DISCOVERY_MAP
from app.services.bid_identity import require_bid
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/traders", tags=["traders"])


@router.get("/nearby", response_model=list[dict])
async def get_nearby_traders(
    lat: float = Query(...),
    lng: float = Query(...),
    commodity: str = Query(None),
    radius: float = Query(100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _feature=Depends(
        feature_gate(
            FLAG_TRADER_DISCOVERY_MAP,
            message=(
                "Trader discovery is temporarily unavailable. "
                "It has been switched off by the platform."
            ),
        )
    ),
):
    try:
        nearby = await find_nearby_traders(db, lat, lng, radius, commodity)
    except Exception as e:
        import logging
        logging.getLogger("spicikles.traders").error(f"Nearby traders query failed: {e}", exc_info=True)
        return []
    # PAYMENT_GATE_REMOVED — is_premium tier check removed. All farmers get full trader data.
    result = []
    for t in nearby:
        trader_data = {
            "id": str(t["id"]),
            "trader_id": str(t["id"]),
            "store_name": t["store_name"],
            "commodity": t["commodity"],
            "bid_price_per_kg": float(t["bid_price_per_kg"]) if t["bid_price_per_kg"] else None,
            "distance_km": round(float(t["distance_km"]), 1) if t.get("distance_km") is not None else None,
            "active_until": t["active_until"].isoformat() if t.get("active_until") else None,
        }
        if t.get("latitude") is not None and t.get("longitude") is not None:
            trader_data["latitude"] = float(t["latitude"])
            trader_data["longitude"] = float(t["longitude"])
        trader_data["zone"] = t.get("zone") or "Unknown"
        trader_data["address"] = t.get("address")
        trader_data["verified"] = t.get("verified", False)
        result.append(trader_data)

    return result


@router.get("/profile", response_model=dict)
async def get_my_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )
    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "verified": trader.verified,
        "business_type": trader.business_type,
        "zone": trader.zone,
        "address": trader.address,
    }


@router.get("/stats", response_model=dict)
async def get_trader_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    now = datetime.now(timezone.utc)

    active_bids_result = await db.execute(
        select(func.count(TraderBid.id))
        .where(
            TraderBid.trader_id == trader.id,
            (TraderBid.active_until.is_(None)) | (TraderBid.active_until > now),
        )
    )
    active_bids = active_bids_result.scalar() or 0

    all_bids_result = await db.execute(
        select(func.count(TraderBid.id))
        .where(TraderBid.trader_id == trader.id)
    )
    total_bids = all_bids_result.scalar() or 0

    total_expressions_result = await db.execute(
        select(func.count(BidExpression.id))
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .where(TraderBid.trader_id == trader.id)
    )
    total_expressions = total_expressions_result.scalar() or 0

    accepted_result = await db.execute(
        select(func.count(BidExpression.id))
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .where(
            TraderBid.trader_id == trader.id,
            BidExpression.status == "accepted",
        )
    )
    accepted_count = accepted_result.scalar() or 0

    volume_result = await db.execute(
        select(func.coalesce(func.sum(BidExpression.yield_qty_kg), 0))
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .where(TraderBid.trader_id == trader.id)
    )
    total_volume = float(volume_result.scalar() or 0)

    conversion = round((accepted_count / total_expressions * 100) if total_expressions > 0 else 0)

    return {
        "active_bids": active_bids,
        "total_expressions": total_expressions,
        "total_volume_kg": total_volume,
        "conversion_rate": conversion,
        "total_bids": total_bids,
        "accepted_count": accepted_count,
    }


@router.get("/{trader_id}", response_model=TraderDetailPremium)
async def get_trader_detail(
    trader_id: str,
    lat: float = Query(...),
    lng: float = Query(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        tid = uuid.UUID(trader_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid trader ID format", "code": "INVALID_ID"},
        )

    result = await db.execute(select(Trader).where(Trader.id == tid))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )

    # F-06: deleted owners are invisible; unverified traders are only visible
    # to themselves or admins.
    owner_result = await db.execute(select(User).where(User.id == trader.user_id))
    owner = owner_result.scalar_one_or_none()
    if not owner or owner.deleted_at is not None or not owner.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )
    if not trader.verified and owner.id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )

    # PAYMENT_GATE_REMOVED — Previously checked user.tier == "premium" and deducted token for farmers.
    # To reinstate: restore the is_premium check and deduct_token() call above this line.

    distance = await calculate_distance(db, lat, lng, tid)

    bids_result = await db.execute(
        select(TraderBid).where(
            TraderBid.trader_id == tid,
            TraderBid.active_until > datetime.now(timezone.utc),
        ).order_by(desc(TraderBid.created_at))
    )
    bids = bids_result.scalars().all()

    return TraderDetailPremium(
        id=str(trader.id),
        store_name=trader.store_name,
        verified=trader.verified,
        zone=trader.zone or "Unknown",
        # PAYMENT_GATE_REMOVED — address was premium-only. Now returned freely.
        address=trader.address,
        distance_km=round(distance, 1) if distance else None,
        latitude=lat,
        longitude=lng,
        current_bids=[
            {
                "bid_id": b.public_id,
                "commodity": b.commodity,
                "bid_price_per_kg": float(b.bid_price_per_kg),
                "active_until": b.active_until.isoformat() if b.active_until else None,
            }
            for b in bids
        ],
    )


@router.post("/bids", response_model=TraderBidResponse)
async def create_bid(
    body: TraderBidCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found. Contact admin.", "code": "TRADER_PROFILE_NOT_FOUND"},
        )
    if not trader.verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Trader account not yet verified by admin", "code": "TRADER_NOT_VERIFIED"},
        )

    # The bid's active window is bounded by platform configuration.
    # ``marketplace.bid_max_active_days`` is an administrator-editable setting,
    # so this is the point at which that setting has a real effect: a request for
    # a longer window than the platform allows is rejected rather than silently
    # truncated, so the trader is told why.
    from datetime import timedelta

    from app.services import runtime_config

    max_days = await runtime_config.bid_max_active_days()
    default_days = await runtime_config.bid_default_active_days()

    requested_until = body.active_until
    if requested_until is not None and requested_until.tzinfo is None:
        requested_until = requested_until.replace(tzinfo=timezone.utc)

    now = datetime.now(timezone.utc)
    if requested_until is None:
        active_until = now + timedelta(days=default_days)
    elif requested_until <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "The active-until date must be in the future.",
                "code": "INVALID_ACTIVE_UNTIL",
            },
        )
    elif requested_until > now + timedelta(days=max_days):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": f"A listing may stay active for at most {max_days} days.",
                "code": "ACTIVE_UNTIL_TOO_FAR",
                "max_days": max_days,
            },
        )
    else:
        active_until = requested_until

    bid = TraderBid(
        trader_id=trader.id,
        commodity=body.commodity,
        bid_price_per_kg=body.bid_price_per_kg,
        active_until=active_until,
    )
    db.add(bid)
    await db.commit()
    await db.refresh(bid)
    return bid


@router.post("/bids/{bid_id}/upload", response_model=TraderBidResponse)
async def upload_bid_photo(
    bid_id: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    from app.core.rate_limiter import check_rate_limit

    check_rate_limit(f"upload:{current_user.id}", max_attempts=20, window_seconds=3600)
    bid = await require_bid(bid_id, db)

    trader = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader.scalar_one_or_none()
    if not trader or bid.trader_id != trader.id:
        raise HTTPException(status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"})

    allowed_types = {"image/jpeg", "image/png", "image/webp", "image/gif"}
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail={"detail": "File must be JPEG, PNG, WebP, or GIF", "code": "INVALID_FILE_TYPE"})

    # F-11: stream in chunks with a running cap — never buffer an unbounded
    # body before the size check.
    max_size = 5 * 1024 * 1024
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_size:
            raise HTTPException(status_code=400, detail={"detail": "File must be under 5MB", "code": "FILE_TOO_LARGE"})
        chunks.append(chunk)
    contents = b"".join(chunks)

    ext_map = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
    ext = ext_map.get(file.content_type, "jpg")
    # The public reference, never the internal UUID: this filename is served
    # as a public static asset and ends up in logs, caches and Referer headers.
    filename = f"bid_{bid.public_id}_{uuid.uuid4().hex[:8]}.{ext}"
    upload_path = os.path.join(settings.upload_dir, "bids", filename)
    os.makedirs(os.path.dirname(upload_path), exist_ok=True)

    with open(upload_path, "wb") as f:
        f.write(contents)

    bid.image_url = f"/uploads/bids/{filename}"
    await db.commit()
    await db.refresh(bid)
    return bid


@router.patch("/bids/{bid_id}", response_model=TraderBidResponse)
async def update_bid(
    bid_id: str,
    body: TraderBidUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    from datetime import timedelta
    from app.services import runtime_config

    bid = await require_bid(bid_id, db)

    trader = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader.scalar_one_or_none()
    if not trader or bid.trader_id != trader.id:
        raise HTTPException(status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"})

    # F-09/F-33: same gates as create_bid — verified trader, future
    # active_until within max window, UTC-normalized.
    if not trader.verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Trader account not yet verified by admin", "code": "TRADER_NOT_VERIFIED"},
        )

    if body.bid_price_per_kg is not None:
        bid.bid_price_per_kg = body.bid_price_per_kg
    if body.active_until is not None:
        requested = body.active_until
        if requested.tzinfo is None:
            requested = requested.replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        max_days = await runtime_config.bid_max_active_days()
        if requested <= now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"detail": "The active-until date must be in the future.", "code": "INVALID_ACTIVE_UNTIL"},
            )
        if requested > now + timedelta(days=max_days):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"detail": f"A listing may stay active for at most {max_days} days.", "code": "ACTIVE_UNTIL_TOO_FAR", "max_days": max_days},
            )
        bid.active_until = requested
    if body.commodity is not None:
        bid.commodity = body.commodity

    await db.commit()
    await db.refresh(bid)
    return bid


@router.delete("/bids/{bid_id}", response_model=dict)
async def delete_bid(
    bid_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    bid = await require_bid(bid_id, db)

    trader = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader.scalar_one_or_none()
    if not trader or bid.trader_id != trader.id:
        raise HTTPException(status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"})

    await db.delete(bid)
    await db.commit()
    return {"detail": "Bid deleted", "code": "BID_DELETED"}


@router.get("/bids/incoming", response_model=list[BidExpressionResponse])
async def get_incoming_bids(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(status_code=404, detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"})

    expressions = await db.execute(
        select(BidExpression, User.name.label("farmer_name"))
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .outerjoin(User, BidExpression.farmer_id == User.id)
        .where(TraderBid.trader_id == trader.id)
        .order_by(desc(BidExpression.created_at))
    )

    result = []
    for expr, farmer_name in expressions:
        expr_dict = {c.name: getattr(expr, c.name) for c in expr.__table__.columns}
        expr_dict["farmer_name"] = farmer_name or ""
        result.append(BidExpressionResponse(**expr_dict))
    return result


@router.patch("/expressions/{expression_id}", response_model=dict)
async def update_bid_status(
    expression_id: str,
    status: str = Query(..., pattern="^(contacted|transacted|accepted|declined)$"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    try:
        eid = uuid.UUID(expression_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"detail": "Invalid expression ID", "code": "INVALID_ID"})

    result = await db.execute(select(BidExpression).where(BidExpression.id == eid))
    expression = result.scalar_one_or_none()
    if not expression:
        raise HTTPException(status_code=404, detail={"detail": "Bid expression not found", "code": "EXPRESSION_NOT_FOUND"})

    trader_result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader_result.scalar_one_or_none()
    if not trader:
        raise HTTPException(status_code=404, detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"})

    bid_result = await db.execute(select(TraderBid).where(TraderBid.id == expression.trader_bid_id))
    bid = bid_result.scalar_one_or_none()

    if not bid or bid.trader_id != trader.id:
        raise HTTPException(status_code=403, detail={"detail": "Not your bid expression", "code": "NOT_OWNER"})

    # F-10: moderation-terminal states are immutable from the trader path;
    # idempotent no-ops skip notifications and audit noise.
    TERMINAL_FROM_TRADER = {"declined"}
    if expression.status in TERMINAL_FROM_TRADER:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "This expression has a final moderation outcome and cannot be changed.", "code": "EXPRESSION_TERMINAL"},
        )
    if expression.status == status:
        return {"expression_id": expression_id, "status": status}

    old_status = expression.status
    expression.status = status
    await db.commit()

    # Audit every real transition (actor, from, to).
    try:
        from app.models import AuditLog
        db.add(AuditLog(
            actor_id=current_user.id,
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="bid_expression.status_changed",
            entity_type="bid_expression",
            entity_id=expression_id,
            outcome="success",
            before_state={"status": old_status},
            after_state={"status": status},
        ))
        await db.commit()
    except Exception:
        pass

    # Send notifications based on status change
    try:
        farmer_result = await db.execute(select(User).where(User.id == expression.farmer_id))
        farmer_user = farmer_result.scalar_one_or_none()
        trader_user_result = await db.execute(select(User).where(User.id == current_user.id))
        trader_user = trader_user_result.scalar_one_or_none()

        farmer_name = farmer_user.name or farmer_user.email.split("@")[0] if farmer_user else "A farmer"
        trader_name = trader_user.name or trader_user.email.split("@")[0] if trader_user else "A trader"

        notification_svc = NotificationService(db)

        if status == "contacted" and farmer_user:
            await notification_svc.create_and_notify(
                user_id=farmer_user.id,
                type="trader_contacted",
                title="Trader Reached Out",
                body=f"{trader_name} has contacted you about your {bid.commodity} expression",
                metadata={"bid_id": bid.public_id, "expression_id": expression_id, "commodity": bid.commodity},
            )

        elif status == "declined" and farmer_user:
            await notification_svc.create_and_notify(
                user_id=farmer_user.id,
                type="bid_declined",
                title="Expression Declined",
                body=f"{trader_name} declined your expression for {bid.commodity}",
                metadata={"bid_id": bid.public_id, "expression_id": expression_id, "commodity": bid.commodity},
            )

        elif status == "transacted":
            if farmer_user:
                await notification_svc.create_and_notify(
                    user_id=farmer_user.id,
                    type="bid_completed",
                    title="Deal Completed!",
                    body=f"Your {bid.commodity} deal with {trader_name} was completed successfully!",
                    metadata={"bid_id": bid.public_id, "expression_id": expression_id, "commodity": bid.commodity},
                )
            if trader_user:
                await notification_svc.create_and_notify(
                    user_id=trader_user.id,
                    type="bid_completed",
                    title="Deal Completed!",
                    body=f"Your {bid.commodity} deal with {farmer_name} was completed successfully!",
                    metadata={"bid_id": bid.public_id, "expression_id": expression_id, "commodity": bid.commodity},
                )
    except Exception:
        pass  # Don't fail the status update if notification fails

    return {"expression_id": expression_id, "status": status}


@router.get("/bids/mine", response_model=list[TraderBidResponse])
async def get_my_bids(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(status_code=404, detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"})

    bids_result = await db.execute(
        select(TraderBid)
        .where(TraderBid.trader_id == trader.id)
        .order_by(desc(TraderBid.created_at))
    )
    return bids_result.scalars().all()


@router.post("/bids/express", response_model=dict)
async def express_interest(
    body: BidExpressionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("farmer")),
):
    from sqlalchemy.exc import IntegrityError
    from app.core.rate_limiter import check_rate_limit

    check_rate_limit(f"express:{current_user.id}", max_attempts=20, window_seconds=3600)
    bid = await require_bid(body.trader_bid_id, db)

    if bid.active_until and bid.active_until < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail={"detail": "This bid has expired", "code": "BID_EXPIRED"})

    # Prevent duplicate expressions from the same farmer on the same bid
    existing_result = await db.execute(
        select(BidExpression).where(
            BidExpression.farmer_id == current_user.id,
            BidExpression.trader_bid_id == bid.id,
        )
    )
    if existing_result.scalar_one_or_none():
        raise HTTPException(status_code=409, detail={"detail": "You have already expressed interest in this bid", "code": "DUPLICATE_EXPRESSION"})

    # PAYMENT_GATE_REMOVED — Previously deducted a token for free-tier users expressing interest.
    # To reinstate: restore the deduct_token("trader_bid_info") check above this line.

    expression = BidExpression(
        farmer_id=current_user.id,
        trader_bid_id=bid.id,
        yield_qty_kg=body.yield_qty_kg,
    )
    db.add(expression)
    try:
        await db.commit()
    except IntegrityError:
        # F-22: concurrent double-submit race — unique constraint wins.
        await db.rollback()
        raise HTTPException(status_code=409, detail={"detail": "You have already expressed interest in this bid", "code": "DUPLICATE_EXPRESSION"})
    await db.refresh(expression)

    # Notify the trader who owns this bid
    try:
        from sqlalchemy import select as sa_select
        trader_result = await db.execute(sa_select(Trader).where(Trader.id == bid.trader_id))
        trader = trader_result.scalar_one_or_none()
        if trader:
            trader_user_result = await db.execute(
                sa_select(User).where(User.id == trader.user_id)
            )
            trader_user = trader_user_result.scalar_one_or_none()
            if trader_user:
                notification_svc = NotificationService(db)
                farmer_name = current_user.name or current_user.email.split("@")[0]
                await notification_svc.create_and_notify(
                    user_id=trader_user.id,
                    type="farmer_interested",
                    title="New Interest in Your Bid",
                    body=f"{farmer_name} is interested in your {bid.commodity} bid at ₹{float(bid.bid_price_per_kg)}/kg",
                    metadata={
                        "bid_id": bid.public_id,
                        "commodity": bid.commodity,
                        "expression_id": str(expression.id),
                        "farmer_name": farmer_name,
                    },
                )
    except Exception:
        pass  # Don't fail the expression if notification fails

    return {
        "expression_id": str(expression.id),
        "status": expression.status,
    }


@router.patch("/profile", response_model=dict)
async def update_my_profile(
    body: TraderProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    if body.store_name is not None:
        trader.store_name = body.store_name.strip()
    if body.zone is not None:
        trader.zone = body.zone.strip() or None
    if body.address is not None:
        trader.address = body.address.strip() or None

    await db.commit()
    await db.refresh(trader)

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "zone": trader.zone,
        "address": trader.address,
        "verified": trader.verified,
        "business_type": trader.business_type,
    }


@router.patch("/business-type", response_model=dict)
async def update_business_type(
    body: TraderBusinessTypeUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    trader.business_type = body.business_type
    await db.commit()

    return {
        "id": str(trader.id),
        "business_type": trader.business_type,
    }


@router.patch("/location", response_model=dict)
async def update_store_location(
    body: TraderLocationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    from sqlalchemy import text
    await db.execute(
        text("UPDATE traders SET location = ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography WHERE id = :id"),
        {"lng": body.lng, "lat": body.lat, "id": str(trader.id)},
    )
    await db.commit()

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "lat": body.lat,
        "lng": body.lng,
    }


@router.get("/map/farmers")
async def get_map_farmers(
    minLat: float = Query(...),
    minLng: float = Query(...),
    maxLat: float = Query(...),
    maxLng: float = Query(...),
    query: str | None = Query(None),
    spices: str | None = Query(None),
    minRating: float | None = Query(None),
    organic: bool | None = Query(None),
    export_ready: bool | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _feature=Depends(
        feature_gate(
            FLAG_TRADER_DISCOVERY_MAP,
            message=(
                "Trader discovery is temporarily unavailable. "
                "It has been switched off by the platform."
            ),
        )
    ),
):
    from sqlalchemy import text as sa_text
    from fastapi import status as _status

    # F-04: authenticated, verified-only, bounded bbox. Anonymous enumeration
    # of names + exact coordinates (incl. unverified) is closed.
    # F-31: advertised filters are no longer silently ignored — unsupported
    # filters are rejected so the contract is honest.
    if spices is not None or minRating is not None or organic is not None or export_ready is not None:
        raise HTTPException(
            status_code=_status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Filters spices/minRating/organic/export_ready are not supported by this endpoint.",
                "code": "UNSUPPORTED_FILTER",
            },
        )
    # Bound bbox area to prevent world-scale tiling (max ~2x2 degrees).
    if abs(maxLat - minLat) > 2 or abs(maxLng - minLng) > 2:
        raise HTTPException(
            status_code=_status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Bounding box too large. Zoom in to search.", "code": "BBOX_TOO_LARGE"},
        )

    sql = """
        SELECT
            t.id,
            u.name,
            t.verified AS is_verified,
            false AS is_premium,
            false AS is_organic,
            false AS is_export_ready,
            NULL::float AS rating,
            ST_Y(t.location::geometry) AS latitude,
            ST_X(t.location::geometry) AS longitude,
            t.zone AS village,
            NULL AS district,
            '[]'::jsonb AS inventory
        FROM traders t
        JOIN users u ON u.id = t.user_id
        WHERE t.location IS NOT NULL
          AND t.verified IS TRUE
          AND u.deleted_at IS NULL
          AND ST_Y(t.location::geometry) BETWEEN :min_lat AND :max_lat
          AND ST_X(t.location::geometry) BETWEEN :min_lng AND :max_lng
    """
    params = {"min_lat": minLat, "min_lng": minLng, "max_lat": maxLat, "max_lng": maxLng}

    if query:
        sql += " AND u.name ILIKE :q"
        params["q"] = f"%{query}%"

    sql += " ORDER BY u.name LIMIT 100"

    result = await db.execute(sa_text(sql), params)
    rows = result.fetchall()

    data = []
    for row in rows:
        # Round coordinates to ~100m so exact farm-gate locations are not
        # disclosed; street address is never returned (F-04).
        lat = round(float(row[7]), 3) if row[7] else None
        lng = round(float(row[8]), 3) if row[8] else None
        data.append({
            "id": str(row[0]),
            "name": row[1] or "Unknown",
            "profile_image": None,
            "is_verified": row[2],
            "is_premium": row[3],
            "is_organic": row[4],
            "is_export_ready": row[5],
            "rating": row[6],
            "latitude": lat,
            "longitude": lng,
            "village": row[9],
            "district": row[10],
            "inventory": row[11] if row[11] else [],
        })

    return {"data": data}
