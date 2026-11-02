"""Bid identifier handling.

A bid has two identifiers:

* ``id``        - the internal UUID primary key. Never leaves the server.
* ``public_id`` - a short, non-sequential reference. This is the only form that
  may appear in a URL, a rendered page, or a stored filename.

Endpoints that are reachable from a browser take the public reference. They
still accept the legacy UUID so that links, bookmarks and queued requests made
before the rollout keep working.
"""

import re
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import PUBLIC_ID_ALPHABET, PUBLIC_ID_LENGTH, TraderBid

# Built from the same constants the generator uses, so a reference the app
# issues is always a reference the app accepts.
PUBLIC_ID_PATTERN = re.compile(
    rf"^[{re.escape(PUBLIC_ID_ALPHABET)}]{{{PUBLIC_ID_LENGTH}}}$",
    re.IGNORECASE,
)


def is_public_id(value: str) -> bool:
    return bool(PUBLIC_ID_PATTERN.match(value.strip().lower()))


async def resolve_bid(value: str, db: AsyncSession) -> TraderBid | None:
    """Look a bid up by public reference, falling back to the internal UUID."""
    candidate = (value or "").strip()

    if is_public_id(candidate):
        result = await db.execute(
            select(TraderBid).where(TraderBid.public_id == candidate.lower())
        )
        bid = result.scalar_one_or_none()
        if bid is not None:
            return bid

    try:
        bid_uuid = uuid.UUID(candidate)
    except (ValueError, AttributeError, TypeError):
        return None

    result = await db.execute(select(TraderBid).where(TraderBid.id == bid_uuid))
    return result.scalar_one_or_none()


async def require_bid(value: str, db: AsyncSession) -> TraderBid:
    """Resolve a bid or raise the standard 400/404 pair."""
    if not (value or "").strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Bid id is required", "code": "INVALID_ID"},
        )

    bid = await resolve_bid(value, db)
    if bid is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Bid not found", "code": "BID_NOT_FOUND"},
        )
    return bid


def bid_lookup_clause(value: str):
    """A SQL predicate matching a bid by public reference or legacy UUID.

    Use this when the rest of the query is expressed in SQL, so the bid is
    fetched in one round trip instead of resolving and then re-reading it.
    """
    candidate = (value or "").strip()

    if is_public_id(candidate):
        return TraderBid.public_id == candidate.lower()

    try:
        bid_uuid = uuid.UUID(candidate)
    except (ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid bid reference", "code": "INVALID_ID"},
        ) from exc

    return TraderBid.id == bid_uuid
