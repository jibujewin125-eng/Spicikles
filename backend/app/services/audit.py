"""Administrative audit trail.

Every consequential administrative action records a row here. The table is
append-only at the database level (a trigger rejects UPDATE and DELETE), so this
module deliberately exposes only an insert path — there is no update or delete
function, and adding one would fail at the database anyway.

What is recorded: who acted, what they did, to what, whether it succeeded, why,
and the before/after state where that is meaningful.

What is never recorded: passwords, password hashes, authentication tokens, TOTP
secrets, backup codes, API keys, or precise farmer coordinates. The redaction
below is applied defensively to every payload so that a future caller cannot
accidentally leak a secret by passing an ORM object.
"""

from __future__ import annotations

import uuid
from collections.abc import Iterable, Mapping
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog, User

# Keys whose values are never written to the audit trail, matched
# case-insensitively as substrings so that e.g. ``two_factor_secret`` and
# ``client_secret`` are both caught.
_REDACT_SUBSTRINGS = (
    "password",
    "passwd",
    "secret",
    "token",
    "api_key",
    "apikey",
    "authorization",
    "credential",
    "private_key",
    "backup_code",
    "recovery_code",
    "session_id",
    "cookie",
)

# Location data is withheld from the audit trail: accountability does not
# require it, and farmer coordinates must not be replicated into a second table.
_REDACT_EXACT = frozenset(
    {
        "location",
        "latitude",
        "longitude",
        "lat",
        "lng",
        "lon",
        "coordinates",
        "geography",
        "point",
    }
)

_REDACTED = "[redacted]"

# Action identifiers. Grouped by area so the audit browser can filter sensibly.
ACTION_USER_SUSPENDED = "user.suspended"
ACTION_USER_RESTORED = "user.restored"
ACTION_USER_DEACTIVATED = "user.deactivated"
ACTION_USER_ROLE_CHANGED = "user.role_changed"
ACTION_USER_UPDATED = "user.updated"
ACTION_TRADER_VERIFIED = "trader.verified"
ACTION_TRADER_REJECTED = "trader.rejected"
ACTION_TRADER_INFO_REQUESTED = "trader.info_requested"
ACTION_TRADER_UNVERIFIED = "trader.unverified"
ACTION_TRADER_UPDATED = "trader.updated"
ACTION_BID_DEACTIVATED = "bid.deactivated"
ACTION_BID_RESTORED = "bid.restored"
ACTION_EXPRESSION_STATUS_CHANGED = "expression.status_changed"
ACTION_EXPRESSION_DECLINED = "expression.declined"
ACTION_REPORT_STATUS_CHANGED = "report.status_changed"
ACTION_REPORT_ASSIGNED = "report.assigned"
ACTION_REPORT_NOTE_ADDED = "report.note_added"
ACTION_REPORT_CREATED = "report.created"
ACTION_SETTING_UPDATED = "setting.updated"
ACTION_FEATURE_TOGGLED = "feature.toggled"
ACTION_EMERGENCY_ACTIVATED = "emergency.activated"
ACTION_EMERGENCY_DEACTIVATED = "emergency.deactivated"
ACTION_ADMIN_GRANTED = "admin.granted"
ACTION_ADMIN_REVOKED = "admin.revoked"
ACTION_ADMIN_ROLE_CHANGED = "admin.role_changed"
ACTION_ANNOUNCEMENT_SENT = "announcement.sent"
ACTION_EXPORT_GENERATED = "export.generated"
ACTION_ACCESS_DENIED = "access.denied"
ACTION_PERMISSION_DENIED = "access.permission_denied"


def _is_sensitive(key: str) -> bool:
    lowered = key.lower()
    if lowered in _REDACT_EXACT:
        return True
    return any(marker in lowered for marker in _REDACT_SUBSTRINGS)


def redact(value: Any, _depth: int = 0) -> Any:
    """Return a JSON-safe copy of ``value`` with secrets and locations removed.

    Depth is bounded so a cyclic or pathologically deep structure cannot hang the
    request.
    """
    if _depth > 6:
        return "[truncated]"

    if value is None or isinstance(value, (bool, int, float, str)):
        # A bare string could itself be a secret if a caller passes one directly;
        # callers should pass state dicts, so leave scalars alone but cap length.
        if isinstance(value, str) and len(value) > 500:
            return value[:500] + "…"
        return value

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, uuid.UUID):
        return str(value)

    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, Mapping):
        out: dict[str, Any] = {}
        for key, item in value.items():
            key_str = str(key)
            out[key_str] = (
                _REDACTED if _is_sensitive(key_str) else redact(item, _depth + 1)
            )
        return out

    if isinstance(value, (list, tuple, set, frozenset)):
        items: Iterable[Any] = value
        return [redact(item, _depth + 1) for item in items]

    # ORM objects and anything else: fall back to a small, safe projection.
    if hasattr(value, "__table__"):
        return redact(
            {
                col.name: getattr(value, col.name, None)
                for col in value.__table__.columns  # type: ignore[attr-defined]
            },
            _depth + 1,
        )

    return str(value)[:200]


def _client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    # The app sits behind Next.js rewrites and, in production, a proxy.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:45]
    if request.client:
        return request.client.host[:45]
    return None


async def record_audit(
    db: AsyncSession,
    *,
    actor: User | None,
    action: str,
    admin_role: str | None = None,
    entity_type: str | None = None,
    entity_id: str | uuid.UUID | None = None,
    outcome: str = "success",
    reason: str | None = None,
    before: Any = None,
    after: Any = None,
    context: Mapping[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    """Append an audit record.

    This participates in the caller's transaction: if the surrounding operation
    rolls back, so does the audit row, so the trail never claims an action that
    did not happen. Callers that must record a *denied* attempt should commit the
    audit row explicitly after catching the failure.
    """
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        # Denormalised so the record remains meaningful after the account is
        # gone; there is intentionally no foreign key on actor_id.
        actor_email=actor.email if actor else None,
        actor_role=admin_role or (actor.role if actor else None),
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        outcome=outcome,
        reason=(reason[:2000] if reason else None),
        before_state=redact(before) if before is not None else None,
        after_state=redact(after) if after is not None else None,
        context=redact(dict(context)) if context else None,
        request_id=(request.headers.get("x-request-id", "")[:64] or None)
        if request
        else None,
        ip_address=_client_ip(request),
        user_agent=(request.headers.get("user-agent", "")[:400] or None)
        if request
        else None,
    )
    db.add(entry)
    await db.flush()
    return entry


def snapshot(*, fields: Iterable[str], obj: Any) -> dict[str, Any]:
    """Build a before/after mapping from selected attributes of an object.

    Only the named, non-sensitive fields are captured, so a model gaining a new
    secret column cannot leak it into the trail by default.
    """
    return {name: getattr(obj, name, None) for name in fields}
