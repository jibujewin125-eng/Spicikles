"""Shared helpers for the administrative routers.

Pagination, error construction and audit context live here so every module
behaves identically: the same envelope, the same error codes, the same bounds.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

MAX_PAGE_SIZE = 100
DEFAULT_PAGE_SIZE = 25


@dataclass(frozen=True)
class Page:
    page: int
    page_size: int
    total: int

    @property
    def total_pages(self) -> int:
        return max(1, math.ceil(self.total / self.page_size)) if self.page_size else 1

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size

    def envelope(self, items: Sequence[Any]) -> dict[str, Any]:
        return {
            "items": list(items),
            "page": self.page,
            "page_size": self.page_size,
            "total": self.total,
            "total_pages": self.total_pages,
            "has_next": self.page < self.total_pages,
            "has_previous": self.page > 1,
        }


def pagination_params(
    page: int = Query(1, ge=1, le=10_000, description="1-based page number"),
    page_size: int = Query(
        DEFAULT_PAGE_SIZE,
        ge=1,
        le=MAX_PAGE_SIZE,
        description=f"Rows per page (max {MAX_PAGE_SIZE})",
    ),
) -> tuple[int, int]:
    return page, page_size


async def count_rows(db: AsyncSession, query) -> int:
    """Count the rows a select would return, without fetching them."""
    counted = select(func.count()).select_from(query.order_by(None).subquery())
    result = await db.execute(counted)
    return int(result.scalar() or 0)


def not_found(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"detail": message, "code": code},
    )


def bad_request(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail={"detail": message, "code": code},
    )


def conflict(code: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={"detail": message, "code": code},
    )


def parse_uuid(value: str, code: str = "INVALID_ID"):
    import uuid as _uuid

    try:
        return _uuid.UUID(value)
    except (ValueError, TypeError) as exc:
        raise bad_request(code, "That identifier is not valid.") from exc


def require_reason(reason: str | None, *, minimum: int = 3) -> str:
    """Enforce that a consequential action carries a usable reason.

    Suspensions, rejections and moderation actions are hard to review after the
    fact if the reason is empty or a single character, so a minimum length is
    enforced on the server rather than only in the interface.
    """
    if reason is None or len(reason.strip()) < minimum:
        raise bad_request(
            "REASON_REQUIRED",
            f"A reason of at least {minimum} characters is required for this action.",
        )
    return reason.strip()


@dataclass
class ActorInfo:
    """Minimal identity captured for the audit trail."""

    id: Any
    email: str | None
    admin_role: str | None
    request: Request | None = None


def actor_from(ctx, request: Request | None = None) -> ActorInfo:
    return ActorInfo(
        id=ctx.user.id,
        email=ctx.user.email,
        admin_role=ctx.admin_role,
        request=request,
    )


def to_iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def csv_safe(value: Any) -> str:
    """Render a value for CSV, neutralising spreadsheet formula injection.

    A cell beginning with = + - @ or a control character is interpreted as a
    formula by Excel and Sheets. Prefixing a single quote forces it to be read
    as text, which is what an export should contain.
    """
    if value is None:
        text = ""
    elif isinstance(value, bool):
        text = "true" if value else "false"
    else:
        text = str(value)

    stripped = text.lstrip()
    if stripped and stripped[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def csv_row(values: Sequence[Any]) -> str:
    import csv as _csv
    import io

    buffer = io.StringIO()
    writer = _csv.writer(buffer, quoting=_csv.QUOTE_MINIMAL, lineterminator="\n")
    writer.writerow([csv_safe(v) for v in values])
    return buffer.getvalue()
