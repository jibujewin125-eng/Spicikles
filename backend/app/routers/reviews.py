"""In-app review & rating API.

Users rate the Spicikles experience itself (1-5 stars plus an optional
comment). Three properties shape the surface:

* **One review per account, editable.** A rating is an impression, not a log —
  the second submission replaces the first (``created`` tells the client why it
  happened to be cheap). No listing of "all ratings I left over time".
* **Users see only their own row.** ``GET /reviews/me`` is the only read given
  to an ordinary account; there is deliberately no public wall.
* **Aggregates are administrative.** ``GET /reviews/summary`` requires the
  ``reviews.read`` permission, mirroring the averages and recent comments the
  admin console renders.

The table trusts none of the input: rating range and comment length are
checked by Pydantic before any row is touched, and a per-user rate limit
caps how often the same account may write (cheap ID-spoiling protection and a
guard against accidental double-click storms).
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_permission
from app.core.permissions import REVIEWS_READ
from app.core.rate_limiter import check_rate_limit
from app.models import AppReview, User

logger = logging.getLogger("spicikles.reviews")

router = APIRouter(prefix="/reviews", tags=["reviews"])

_COMMENT_LIMIT = 1000


class ReviewSubmitRequest(BaseModel):
    overall_rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=_COMMENT_LIMIT)


def _now() -> datetime:
    return datetime.now(UTC)


def _review_json(review: AppReview) -> dict:
    return {
        "id": str(review.id),
        "overall_rating": review.overall_rating,
        "comment": review.comment,
        "created_at": review.created_at.isoformat(),
        "updated_at": review.updated_at.isoformat(),
    }


def _clean_comment(raw: str | None) -> str | None:
    comment = (raw or "").strip()
    return comment[:_COMMENT_LIMIT] or None


@router.post("")
async def submit_review(
    body: ReviewSubmitRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or replace the caller's review (one row per account)."""
    # The limiter runs after body validation so a malformed submission never
    # consumes budget the user may yet need.
    check_rate_limit(f"reviews:{user.id}", max_attempts=5, window_seconds=3600)

    result = await db.execute(select(AppReview).where(AppReview.user_id == user.id))
    review = result.scalar_one_or_none()
    created = review is None
    if created:
        review = AppReview(user_id=user.id)

    review.overall_rating = body.overall_rating
    review.comment = _clean_comment(body.comment)
    review.updated_at = func.now()
    db.add(review)

    try:
        await db.commit()
    except IntegrityError:
        # A concurrent write won the unique-user race: fold into it rather than
        # erroring — the caller's intent (replace on revisit) is identical.
        await db.rollback()
        result = await db.execute(select(AppReview).where(AppReview.user_id == user.id))
        review = result.scalar_one()
        review.overall_rating = body.overall_rating
        review.comment = _clean_comment(body.comment)
        review.updated_at = func.now()
        created = False
        await db.commit()

    await db.refresh(review)
    payload = {
        "status": "ok",
        "created": created,
        "review": _review_json(review),
    }
    # 201 for a first submission, 200 for the replace-on-revisit — the status
    # line tells the client which happened, without a second read.
    return JSONResponse(status_code=201 if created else 200, content=payload)


@router.get("/me")
async def my_review(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """The caller's own review, or null when they have not rated yet."""
    result = await db.execute(select(AppReview).where(AppReview.user_id == user.id))
    review = result.scalar_one_or_none()
    return {"review": _review_json(review) if review else None}


@router.get("/summary")
async def reviews_summary(
    ctx=Depends(require_permission(REVIEWS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """Administrative aggregate: totals, distribution and recent comments."""
    total = (await db.execute(select(func.count(AppReview.id)))).scalar_one()
    average = (
        await db.execute(select(func.avg(AppReview.overall_rating)))
    ).scalar_one()

    distribution = (
        await db.execute(
            select(AppReview.overall_rating, func.count()).group_by(
                AppReview.overall_rating
            )
        )
    ).all()
    by_rating = {rating: 0 for rating in (1, 2, 3, 4, 5)}
    for rating, count in distribution:
        by_rating[rating] = count

    recent_rows = (
        await db.execute(
            select(AppReview, User)
            .join(User, AppReview.user_id == User.id)
            .order_by(AppReview.updated_at.desc())
            .limit(10)
        )
    ).all()
    recent = [
        {
            "id": str(review.id),
            "overall_rating": review.overall_rating,
            "comment": review.comment,
            "created_at": review.created_at.isoformat(),
            "updated_at": review.updated_at.isoformat(),
            "user": {
                "id": str(user.id),
                "name": user.name,
                "email": user.email,
                "role": user.role,
            },
        }
        for review, user in recent_rows
    ]

    return {
        "total": total,
        "average": round(float(average), 2) if average is not None else None,
        "distribution": by_rating,
        "recent": recent,
        "generated_at": _now().isoformat(),
    }
