import logging
import re
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import feature_gate, get_current_user, require_role
from app.core.rate_limiter import check_rate_limit
from app.models import BidExpression, PrivacySettings, Trader, TraderBid, User
from app.schemas import (
    BidExpressionCreate,
    BidExpressionResponse,
    CloseBidDealRequest,
    TraderBidCreate,
    TraderBidResponse,
    TraderBidUpdate,
    TraderBusinessTypeUpdate,
    TraderCityLocationUpdate,
    TraderDetailPremium,
    TraderLocationUpdate,
    TraderProfileUpdate,
)
from app.services import image_storage
from app.services.admin_settings import FLAG_TRADER_DISCOVERY_MAP
from app.services.bid_deals import (
    TERMINAL_FROM_TRADER,
    audit_expression_transition,
    notify_bid_closed,
    notify_expression_transition,
)
from app.services.bid_identity import require_bid

# PAYMENT_GATE_REMOVED — deduct_token, token_gate imports removed from token_guard
from app.services.geo_service import (
    CityLookupError,
    CityNotFoundError,
    calculate_distance,
    coarse_point,
    find_nearby_traders,
    resolve_city,
)
from app.services.notification_service import NotificationService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/traders", tags=["traders"])


@router.get("/nearby", response_model=list[dict])
async def get_nearby_traders(
    lat: float = Query(...),
    lng: float = Query(...),
    commodity: str = Query(None),
    radius: float = Query(20),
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

        logging.getLogger("spicikles.traders").error(
            f"Nearby traders query failed: {e}", exc_info=True
        )
        return []
    # PAYMENT_GATE_REMOVED — is_premium tier check removed. All farmers get full trader data.
    result = []
    for t in nearby:
        trader_data = {
            "id": str(t["id"]),
            "trader_id": str(t["id"]),
            "store_name": t["store_name"],
            "commodity": t.get("commodity"),
            "bid_price_per_kg": float(t["bid_price_per_kg"])
            if t.get("bid_price_per_kg")
            else None,
            "bid_active": bool(t.get("bid_active")),
            "distance_km": round(float(t["distance_km"]), 1)
            if t.get("distance_km") is not None
            else None,
            "active_until": t["active_until"].isoformat()
            if t.get("active_until")
            else None,
            "zone": t.get("zone") or "Unknown",
            "address": t.get("address"),
            "verified": t.get("verified", False),
        }

        # Location publication rules — nothing finer than the platform's
        # stated resolution ever leaves this router:
        #
        # - 'city' rows: the stored point IS the ~1 km coarse centroid; it is
        #   returned as-is because no finer value exists to leak. The human
        #   place label + the trader's own landmark description ride along.
        # - legacy 'pin' rows: coordinates rounded to ~110 m before
        #   publication (the same ~100 m posture the farmer-map endpoint
        #   already had); an exact farm-gate point was never meant to be
        #   public.
        # - both: a trader who turned OFF "show approximate location" in
        #   their privacy settings gets NO coordinates at all — text only.
        method = t.get("location_method")
        if (
            t.get("show_approximate_location", True)
            and t.get("latitude") is not None
            and t.get("longitude") is not None
        ):
            if method == "city":
                trader_data["latitude"] = float(t["latitude"])
                trader_data["longitude"] = float(t["longitude"])
            else:
                trader_data["latitude"] = round(float(t["latitude"]), 3)
                trader_data["longitude"] = round(float(t["longitude"]), 3)

        if method == "city":
            place_label = ", ".join(
                part
                for part in (
                    t.get("manual_city") or t.get("zone"),
                    t.get("manual_state"),
                )
                if part
            )
            trader_data.update(
                {
                    "place_label": place_label or "Unknown place",
                    "landmark_note": t.get("manual_landmark_note"),
                    "approximate": True,
                    "location_updated_at": (
                        t["location_updated_at"].isoformat()
                        if t.get("location_updated_at")
                        else None
                    ),
                }
            )
        else:
            trader_data["approximate"] = False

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
        # The trader's own location bookkeeping for the map's "set location"
        # bar. Coordinates are deliberately not echoed here — the place names
        # and note are exactly what the trader chose to type, nothing more.
        "location": {
            "method": trader.location_method,
            "city": trader.manual_city,
            "state": trader.manual_state,
            "country": trader.manual_country,
            "landmark_note": trader.manual_landmark_note,
            "has_location": trader.location_method is not None,
            "updated_at": (
                trader.location_updated_at.isoformat()
                if trader.location_updated_at
                else None
            ),
        },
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

    now = datetime.now(UTC)

    active_bids_result = await db.execute(
        select(func.count(TraderBid.id)).where(
            TraderBid.trader_id == trader.id,
            (TraderBid.active_until.is_(None)) | (TraderBid.active_until > now),
        )
    )
    active_bids = active_bids_result.scalar() or 0

    all_bids_result = await db.execute(
        select(func.count(TraderBid.id)).where(TraderBid.trader_id == trader.id)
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

    conversion = round(
        (accepted_count / total_expressions * 100) if total_expressions > 0 else 0
    )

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
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid trader ID format", "code": "INVALID_ID"},
        ) from exc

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
    if (
        not trader.verified
        and owner.id != current_user.id
        and current_user.role != "admin"
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )

    # A trader who set profile_discoverable = false in their privacy settings
    # is invisible to discovery AND direct detail lookups — a handle that
    # still resolves would make the toggle meaningless. Owner and admins can
    # always view.
    ps_result = await db.execute(
        select(PrivacySettings).where(PrivacySettings.user_id == trader.user_id)
    )
    ps = ps_result.scalar_one_or_none()
    if (
        ps
        and ps.profile_discoverable is False
        and current_user.id != owner.id
        and current_user.role != "admin"
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader not found", "code": "TRADER_NOT_FOUND"},
        )
    # To reinstate: restore the is_premium check and deduct_token() call above this line.

    distance = await calculate_distance(db, lat, lng, tid)

    bids_result = await db.execute(
        select(TraderBid)
        .where(
            TraderBid.trader_id == tid,
            TraderBid.active_until > datetime.now(UTC),
        )
        .order_by(desc(TraderBid.created_at))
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
            detail={
                "detail": "Trader profile not found. Contact admin.",
                "code": "TRADER_PROFILE_NOT_FOUND",
            },
        )
    if not trader.verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "Trader account not yet verified by admin",
                "code": "TRADER_NOT_VERIFIED",
            },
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
        requested_until = requested_until.replace(tzinfo=UTC)

    now = datetime.now(UTC)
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
    check_rate_limit(f"upload:{current_user.id}", max_attempts=20, window_seconds=3600)
    bid = await require_bid(bid_id, db)

    trader = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader.scalar_one_or_none()
    if not trader or bid.trader_id != trader.id:
        raise HTTPException(
            status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"}
        )

    if file.content_type not in image_storage.ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "File must be JPEG, PNG, WebP, or GIF",
                "code": "INVALID_FILE_TYPE",
            },
        )

    # F-11: stream in chunks with a running cap — never buffer an unbounded
    # body before the size check.
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > image_storage.MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail={"detail": "File must be under 5MB", "code": "FILE_TOO_LARGE"},
            )
        chunks.append(chunk)
    contents = b"".join(chunks)

    # The photo is re-encoded before it is stored: upright (the EXIF
    # orientation is applied, so a phone photo is not stored sideways),
    # RGB, and bounded to 1200px on its long edge. The raw upload was
    # stored untouched before, which left an undecodable file, an
    # arbitrary extension and an unbounded size in the bucket.
    try:
        processed = image_storage.process_image(
            contents, image_storage.LISTING_MAX_DIMENSION
        )
        card = image_storage.make_thumbnail(processed)
    except Exception as e:  # noqa: BLE001 — image decode raises heterogeneous
        # errors (PIL UnidentifiedImageError, truncated data, OOM) and every
        # one maps to the same client-facing 400.
        logger.error("Listing photo could not be processed: %s", e)
        raise HTTPException(
            status_code=400,
            detail={
                "detail": "The photo is corrupt or could not be read",
                "code": "INVALID_IMAGE",
            },
        ) from e

    path = image_storage.new_object_path("listings", str(current_user.id))
    card_path = image_storage.thumbnail_path_for(path)

    # The same two tiers as the avatar: Supabase when it is configured
    # and reachable, the instance disk otherwise. The response says which
    # one took the file, and the boot log says the same.
    public_url, storage = await image_storage.store(
        "listings", path, processed, "image/jpeg"
    )
    try:
        card_url, _ = await image_storage.store(
            "listings", card_path, card, "image/jpeg"
        )
    except HTTPException:
        # The full photo is stored but its card-sized companion is not.
        # Leave neither behind: an orphaned object is exactly the thing
        # that quietly fills a storage quota.
        await image_storage.delete("listings", path)
        raise

    # Replacing a photo must not leave the old one behind: every
    # replacement used to orphan the previous file, and the orphaned
    # files were never removed.
    previous = bid.image_url
    if previous:
        await image_storage.delete("listings", None, previous)
        previous_card = image_storage.thumbnail_url_for(previous)
        if previous_card:
            await image_storage.delete("listings", None, previous_card)

    bid.image_url = public_url
    await db.commit()
    await db.refresh(bid)

    response = TraderBidResponse.model_validate(bid)
    return {**response.model_dump(), "storage": storage, "thumbnail_url": card_url}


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
        raise HTTPException(
            status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"}
        )

    # F-09/F-33: same gates as create_bid — verified trader, future
    # active_until within max window, UTC-normalized.
    if not trader.verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "Trader account not yet verified by admin",
                "code": "TRADER_NOT_VERIFIED",
            },
        )

    # A closed bid has left the marketplace for good. Extending its dates
    # would look like it worked while the bid stayed hidden, so the
    # change is refused instead.
    if bid.closed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "This deal is closed. The bid cannot be re-activated.",
                "code": "BID_CLOSED",
            },
        )

    if body.bid_price_per_kg is not None:
        bid.bid_price_per_kg = body.bid_price_per_kg
    if body.active_until is not None:
        requested = body.active_until
        if requested.tzinfo is None:
            requested = requested.replace(tzinfo=UTC)
        now = datetime.now(UTC)
        max_days = await runtime_config.bid_max_active_days()
        if requested <= now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "detail": "The active-until date must be in the future.",
                    "code": "INVALID_ACTIVE_UNTIL",
                },
            )
        if requested > now + timedelta(days=max_days):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "detail": f"A listing may stay active for at most {max_days} days.",
                    "code": "ACTIVE_UNTIL_TOO_FAR",
                    "max_days": max_days,
                },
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
        raise HTTPException(
            status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"}
        )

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
        raise HTTPException(
            status_code=404,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    expressions = await db.execute(
        select(
            BidExpression,
            User.name.label("farmer_name"),
            TraderBid.public_id.label("bid_public_id"),
        )
        .join(TraderBid, BidExpression.trader_bid_id == TraderBid.id)
        .outerjoin(User, BidExpression.farmer_id == User.id)
        .where(TraderBid.trader_id == trader.id)
        .order_by(desc(BidExpression.created_at))
    )

    result = []
    for expr, farmer_name, bid_public_id in expressions:
        expr_dict = {c.name: getattr(expr, c.name) for c in expr.__table__.columns}
        expr_dict["farmer_name"] = farmer_name or ""
        # The listing response carries only the public reference, so the
        # client needs it to match an expression to the bid it belongs to.
        expr_dict["bid_public_id"] = bid_public_id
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
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    result = await db.execute(select(BidExpression).where(BidExpression.id == eid))
    expression = result.scalar_one_or_none()
    if not expression:
        raise HTTPException(
            status_code=404,
            detail={
                "detail": "Bid expression not found",
                "code": "EXPRESSION_NOT_FOUND",
            },
        )

    trader_result = await db.execute(
        select(Trader).where(Trader.user_id == current_user.id)
    )
    trader = trader_result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    bid_result = await db.execute(
        select(TraderBid).where(TraderBid.id == expression.trader_bid_id)
    )
    bid = bid_result.scalar_one_or_none()

    if not bid or bid.trader_id != trader.id:
        raise HTTPException(
            status_code=403,
            detail={"detail": "Not your bid expression", "code": "NOT_OWNER"},
        )

    # F-10: moderation-terminal states are immutable from the trader path;
    # idempotent no-ops skip notifications and audit noise.
    if expression.status in TERMINAL_FROM_TRADER:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "This expression has a final moderation outcome and cannot be changed.",
                "code": "EXPRESSION_TERMINAL",
            },
        )
    if expression.status == status:
        return {"expression_id": expression_id, "status": status}

    old_status = expression.status
    expression.status = status
    await db.commit()

    # Audit every real transition (actor, from, to), then tell the farmer.
    # Both are best-effort: the status change is already committed.
    await audit_expression_transition(
        db,
        expression=expression,
        status=status,
        actor=current_user,
        old_status=old_status,
    )
    await notify_expression_transition(
        db, expression=expression, bid=bid, status=status, actor=current_user
    )

    return {"expression_id": expression_id, "status": status}


@router.post("/bids/{bid_id}/close", response_model=TraderBidResponse)
async def close_bid_deal(
    bid_id: str,
    body: CloseBidDealRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    """Close the deal behind a bid.

    A bid used to have two states: live, and expired. There was no way
    to say that a deal had actually been made, so "this bid is over" and
    "this bid traded" were indistinguishable. Closing records the deal:
    the expression becomes "transacted", the bid leaves the marketplace
    and cannot be re-activated, the farmer is told the deal completed,
    and the other farmers who wanted the same bid are told it is gone
    rather than left waiting on a bid that can no longer trade.

    The bid row survives: the trading record does.
    """
    try:
        eid = uuid.UUID(body.expression_id)
    except (ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Invalid expression ID", "code": "INVALID_ID"},
        ) from exc

    bid = await require_bid(bid_id, db)

    trader = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = trader.scalar_one_or_none()
    if not trader or bid.trader_id != trader.id:
        raise HTTPException(
            status_code=403, detail={"detail": "Not your bid", "code": "NOT_OWNER"}
        )
    if not trader.verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "Trader account not yet verified by admin",
                "code": "TRADER_NOT_VERIFIED",
            },
        )

    result = await db.execute(select(BidExpression).where(BidExpression.id == eid))
    expression = result.scalar_one_or_none()
    if not expression or expression.trader_bid_id != bid.id:
        raise HTTPException(
            status_code=404,
            detail={
                "detail": "No expression from that farmer on this bid",
                "code": "EXPRESSION_NOT_FOUND",
            },
        )

    if expression.status in TERMINAL_FROM_TRADER:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "This expression has a final moderation outcome and cannot be changed.",
                "code": "EXPRESSION_TERMINAL",
            },
        )

    # Closing twice against the same farmer is the same act seen twice,
    # and answering it as one keeps a double-click from looking like a
    # failure. Closing against a DIFFERENT farmer is a real conflict:
    # two farmers cannot both have this deal.
    if bid.closed_at is not None:
        if str(bid.closed_expression_id) == str(eid):
            return TraderBidResponse.model_validate(bid)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "This bid is already closed with another farmer.",
                "code": "BID_ALREADY_CLOSED",
            },
        )

    old_status = expression.status
    expression.status = "transacted"
    bid.closed_at = datetime.now(UTC)
    bid.closed_expression_id = eid
    await db.commit()
    await db.refresh(bid)

    await audit_expression_transition(
        db,
        expression=expression,
        status="transacted",
        actor=current_user,
        old_status=old_status,
    )
    await notify_expression_transition(
        db,
        expression=expression,
        bid=bid,
        status="transacted",
        actor=current_user,
        notify_actor=False,
    )
    await notify_bid_closed(
        db, bid=bid, closed_expression=expression, actor=current_user
    )

    return TraderBidResponse.model_validate(bid)


@router.get("/bids/mine", response_model=list[TraderBidResponse])
async def get_my_bids(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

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

    if bid.active_until and bid.active_until < datetime.now(UTC):
        raise HTTPException(
            status_code=400,
            detail={"detail": "This bid has expired", "code": "BID_EXPIRED"},
        )

    # A closed bid has traded: it is off the marketplace, so nobody new
    # can express interest in it.
    if bid.closed_at is not None:
        raise HTTPException(
            status_code=409,
            detail={"detail": "This bid is closed", "code": "BID_CLOSED"},
        )

    # Prevent duplicate expressions from the same farmer on the same bid
    existing_result = await db.execute(
        select(BidExpression).where(
            BidExpression.farmer_id == current_user.id,
            BidExpression.trader_bid_id == bid.id,
        )
    )
    if existing_result.scalar_one_or_none():
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "You have already expressed interest in this bid",
                "code": "DUPLICATE_EXPRESSION",
            },
        )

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
    except IntegrityError as exc:
        # F-22: concurrent double-submit race — unique constraint wins.
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "You have already expressed interest in this bid",
                "code": "DUPLICATE_EXPRESSION",
            },
        ) from exc
    await db.refresh(expression)

    # Notify the trader who owns this bid
    try:
        from sqlalchemy import select as sa_select

        trader_result = await db.execute(
            sa_select(Trader).where(Trader.id == bid.trader_id)
        )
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
    except Exception:  # noqa: BLE001 — notification push is best-effort; the
        # expression is already committed.
        logger.warning("Expression notification failed", exc_info=True)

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

    # Legacy precise-pin entry. Bookkeeping mirrors the city flow: method tag,
    # timestamp, and curated city names cleared — so switching between methods
    # never mixes stories. The response is the trader's OWN row, so echoing
    # the pin they just sent is fine; the map endpoint applies the publication
    # rounding (~110 m) before anyone else sees it.
    await db.execute(
        text(
            "UPDATE traders SET location = ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,"
            " location_method = 'pin',"
            " manual_city = NULL, manual_state = NULL, manual_country = NULL,"
            " manual_landmark_note = NULL, location_updated_at = NOW()"
            " WHERE id = :id"
        ),
        {"lng": body.lng, "lat": body.lat, "id": str(trader.id)},
    )
    await db.commit()

    return {
        "id": str(trader.id),
        "store_name": trader.store_name,
        "lat": body.lat,
        "lng": body.lng,
        "location_method": "pin",
    }


@router.patch("/location/city", response_model=dict)
async def update_city_location(
    body: TraderCityLocationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    """Manual city-level location upload.

    The trader types a city name and optionally a landmark-anchored note; the
    server resolves the name itself and stores ONLY the coarse (~1 km grid)
    centroid plus the canonical place names. A precise pin previously set is
    overwritten at the same time, so once a trader is on the city method the
    database holds no fine coordinates at all. Rate-limited like every other
    user write: 5 changes an hour.
    """
    check_rate_limit(
        f"trader_cityloc:{current_user.id}", max_attempts=5, window_seconds=3600
    )

    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    # The landmark note is published text — scrub markup/control characters,
    # collapse whitespace, keep it bounded (Pydantic already caps the length).
    note = body.landmark_note or ""
    note = re.sub(r"\s+", " ", note).strip()
    note = re.sub(r"[<>]", "", note)[:120].strip()
    note = note or None

    try:
        city = await resolve_city(body.city_query)
    except CityNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "We could not find a city with that name. Try the nearest larger town.",
                "code": "CITY_NOT_FOUND",
            },
        ) from exc
    except CityLookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "The geocoding service is temporarily unavailable. Try again shortly.",
                "code": "GEO_UNAVAILABLE",
            },
        ) from exc

    lat, lng = coarse_point(city["lat"], city["lon"])
    now = datetime.now(UTC)

    from sqlalchemy import text

    # Write the coarse centroid over `location` itself — existing maps and
    # distance queries keep working unchanged, and the fine pin (if any) is
    # replaced rather than retained.
    await db.execute(
        text(
            "UPDATE traders SET location = ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,"
            " location_method = 'city', manual_city = :city, manual_state = :state,"
            " manual_country = :country, manual_landmark_note = :note, location_updated_at = :now"
            " WHERE id = :id"
        ),
        {
            "lng": lng,
            "lat": lat,
            "city": city["city"],
            "state": city["state"] or None,
            "country": city["country"] or None,
            "note": note,
            "now": now,
            "id": str(trader.id),
        },
    )
    await db.commit()

    place_label = ", ".join(part for part in (city["city"], city["state"]) if part)
    return {
        "id": str(trader.id),
        "location_method": "city",
        "city": city["city"],
        "state": city["state"] or None,
        "country": city["country"] or None,
        "place_label": place_label or "Unknown place",
        "landmark_note": note,
        "approximate": True,
        "location_updated_at": now.isoformat(),
    }


@router.delete("/location", response_model=dict)
async def clear_store_location(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("trader")),
):
    """Remove the trader's location entirely (their choice, their data)."""
    result = await db.execute(select(Trader).where(Trader.user_id == current_user.id))
    trader = result.scalar_one_or_none()
    if not trader:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Trader profile not found", "code": "TRADER_NOT_FOUND"},
        )

    from sqlalchemy import text

    await db.execute(
        text(
            "UPDATE traders SET location = NULL, location_method = NULL,"
            " manual_city = NULL, manual_state = NULL, manual_country = NULL,"
            " manual_landmark_note = NULL, location_updated_at = NULL"
            " WHERE id = :id"
        ),
        {"id": str(trader.id)},
    )
    await db.commit()

    return {"id": str(trader.id), "cleared": True}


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
    from fastapi import status as _status
    from sqlalchemy import text as sa_text

    # F-04: authenticated, verified-only, bounded bbox. Anonymous enumeration
    # of names + exact coordinates (incl. unverified) is closed.
    # F-31: advertised filters are no longer silently ignored — unsupported
    # filters are rejected so the contract is honest.
    if (
        spices is not None
        or minRating is not None
        or organic is not None
        or export_ready is not None
    ):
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
            detail={
                "detail": "Bounding box too large. Zoom in to search.",
                "code": "BBOX_TOO_LARGE",
            },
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
    params = {
        "min_lat": minLat,
        "min_lng": minLng,
        "max_lat": maxLat,
        "max_lng": maxLng,
    }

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
        data.append(
            {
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
            }
        )

    return {"data": data}
