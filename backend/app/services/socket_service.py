"""Socket.IO server — handles real-time WebSocket connections.

Rooms:
  - user:{user_id}  — all authenticated users (traders + farmers) join their own room
  - trader:{trader_id}  — (legacy, kept for backward compat) traders join their trader-specific room

Events:
  - connect:     decode JWT → store session → join user room
  - disconnect:  log
  - notification: server → client (emitted by NotificationService)
  - typing_start/typing_stop: typing indicators
  - mark_read: read receipts
  - user_online/user_offline: online status broadcasting

Helper functions:
  - notify_user(user_id, data)      — emit "notification" to user:{user_id}
  - send_chat_message(user_id, data)  — emit "chat_message" to user:{user_id}
"""

import logging
import uuid

import socketio

from app.core.auth import decode_token
from app.core.config import settings

logger = logging.getLogger("spicikles.socket")

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins=settings.cors_origin_list,
    path="/socket.io",
)

# Track online users: sid -> user_id
_sid_to_user: dict[str, str] = {}
# Track which rooms each user is in (for typing events)
_user_rooms: dict[str, set[str]] = {}


@sio.event
async def connect(sid, environ, auth):
    from sqlalchemy import select

    from app.core.database import async_session_factory
    from app.models import User

    token = auth.get("token") if auth else None

    if not token:
        cookies_str = environ.get("HTTP_COOKIE", "")
        for item in cookies_str.split(";"):
            if "=" in item:
                key, value = item.strip().split("=", 1)
                if key == "access_token":
                    token = value
                    break

    if not token:
        logger.warning(f"Socket connect without token: {sid}")
        raise socketio.exceptions.ConnectionRefusedError("Authentication required")

    try:
        payload = decode_token(token)
    except Exception as e:  # noqa: BLE001 — untrusted token; all decode errors
        # mean the same thing: refuse the connection.
        logger.warning(f"Socket connect with invalid token: {sid} ({e})")
        raise socketio.exceptions.ConnectionRefusedError("Invalid token") from e

    user_id = payload.get("sub")
    role = payload.get("role")

    # F-35/F-01: only full access tokens open sockets — 2fa_pending,
    # refresh or revoked-epoch tokens are refused like the REST layer does.
    if not user_id or payload.get("type") != "access":
        raise socketio.exceptions.ConnectionRefusedError("Invalid token")

    try:
        async with async_session_factory() as session:
            result = await session.execute(
                select(User).where(User.id == uuid.UUID(user_id))
            )
            user = result.scalar_one_or_none()
            if not user or not user.is_active or user.deleted_at is not None:
                raise socketio.exceptions.ConnectionRefusedError("Account unavailable")
            if (user.token_version or 0) != int(payload.get("ver", 0)):
                raise socketio.exceptions.ConnectionRefusedError("Session revoked")
            if user.suspended_at is not None:
                raise socketio.exceptions.ConnectionRefusedError("Account suspended")
    except socketio.exceptions.ConnectionRefusedError:
        raise
    except Exception as e:  # noqa: BLE001 — DB/auth check can fail for many
        # reasons (timeout, DB unavailable, malformed UUID) — all treated
        # identically: refuse connection.
        logger.warning(f"Socket auth DB check failed: {sid} ({e})")
        raise socketio.exceptions.ConnectionRefusedError(
            "Authentication required"
        ) from e

    await sio.save_session(sid, {"user_id": user_id, "role": role})
    await sio.enter_room(sid, f"user:{user_id}")

    _sid_to_user[sid] = user_id

    if role == "trader":
        await sio.enter_room(sid, f"trader:{user_id}")

    # Broadcast online status to all connected users
    await sio.emit("user_online", {"user_id": user_id})
    logger.info(f"Socket connected: {sid} (user={user_id}, role={role})")


@sio.event
async def disconnect(sid):
    user_id = _sid_to_user.pop(sid, None)
    if user_id:
        # Check if user has other connections
        other_sids = [s for s, uid in _sid_to_user.items() if uid == user_id]
        if not other_sids:
            await sio.emit("user_offline", {"user_id": user_id})
    logger.info(f"Socket disconnected: {sid}")


@sio.event
async def ping(sid):
    await sio.emit("pong", {}, to=sid)


@sio.event
async def typing_start(sid, data):
    # F-35: typing indicators go to the *other* participant, never back to
    # the sender's own room. The sender must be a participant of the
    # expression; the event is fanned out to both participant rooms.
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id") if isinstance(data, dict) else None
    if not user_id or not expression_id:
        return
    try:
        from app.core.database import async_session_factory

        async with async_session_factory() as db_session:
            from app.routers.chat import _check_participant

            expression = await _check_participant(
                uuid.UUID(str(expression_id)), uuid.UUID(str(user_id)), db_session
            )
            from sqlalchemy import select

            from app.models import Trader

            trader = (
                await db_session.execute(
                    select(Trader).where(Trader.id == expression.trader_bid.trader_id)
                )
            ).scalar_one_or_none()
            recipients = {str(expression.farmer_id)}
            if trader:
                recipients.add(str(trader.user_id))
            for recipient in recipients:
                if recipient == str(user_id):
                    continue
                await sio.emit(
                    "user_typing",
                    {
                        "user_id": user_id,
                        "expression_id": str(expression_id),
                    },
                    room=f"user:{recipient}",
                )
    except Exception:  # noqa: BLE001 — socket emit best-effort; failure is non-critical.
        return


@sio.event
async def typing_stop(sid, data):
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id") if isinstance(data, dict) else None
    if not user_id or not expression_id:
        return
    try:
        from app.core.database import async_session_factory

        async with async_session_factory() as db_session:
            from app.routers.chat import _check_participant

            expression = await _check_participant(
                uuid.UUID(str(expression_id)), uuid.UUID(str(user_id)), db_session
            )
            from sqlalchemy import select

            from app.models import Trader

            trader = (
                await db_session.execute(
                    select(Trader).where(Trader.id == expression.trader_bid.trader_id)
                )
            ).scalar_one_or_none()
            recipients = {str(expression.farmer_id)}
            if trader:
                recipients.add(str(trader.user_id))
            for recipient in recipients:
                if recipient == str(user_id):
                    continue
                await sio.emit(
                    "user_typing_stop",
                    {
                        "user_id": user_id,
                        "expression_id": str(expression_id),
                    },
                    room=f"user:{recipient}",
                )
    except Exception:  # noqa: BLE001 — socket emit best-effort; failure is non-critical.
        return


@sio.event
async def mark_read(sid, data):
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id") if isinstance(data, dict) else None
    if not user_id or not expression_id:
        return
    try:
        from app.core.database import async_session_factory

        async with async_session_factory() as db_session:
            from app.routers.chat import _check_participant

            expression = await _check_participant(
                uuid.UUID(str(expression_id)), uuid.UUID(str(user_id)), db_session
            )
            from sqlalchemy import select

            from app.models import Trader

            trader = (
                await db_session.execute(
                    select(Trader).where(Trader.id == expression.trader_bid.trader_id)
                )
            ).scalar_one_or_none()
            recipients = {str(expression.farmer_id)}
            if trader:
                recipients.add(str(trader.user_id))
            for recipient in recipients:
                if recipient == str(user_id):
                    continue
                await sio.emit(
                    "messages_read",
                    {
                        "reader_id": user_id,
                        "expression_id": str(expression_id),
                    },
                    room=f"user:{recipient}",
                )
    except Exception:  # noqa: BLE001 — socket emit best-effort; failure is non-critical.
        return


# ── Helper functions for server-side emits ──────────────────────────────────


async def notify_user(user_id: uuid.UUID, data: dict):
    """Emit a 'notification' event to a specific user's room."""
    await sio.emit("notification", data, room=f"user:{user_id}")


async def send_chat_message(user_id: uuid.UUID, data: dict):
    """Emit a 'chat_message' event to a user's room for real-time chat."""
    await sio.emit("chat_message", data, room=f"user:{user_id}")


async def notify_trader_new_bid(trader_id: str, bid_data: dict):
    """Emit new_bid event to a trader's room (legacy helper, kept for backward compat)."""
    await sio.emit("new_bid", bid_data, room=f"trader:{trader_id}")


async def notify_bid_status_update(
    expression_id: str, status: str, user_ids: list | None = None
):
    """Emit bid_status_updated scoped to participants (F-35).

    The legacy global broadcast leaked expression activity to every connected
    client. Callers must pass the participant user ids; with none provided
    nothing is emitted.
    """
    if not user_ids:
        logger.warning(
            "notify_bid_status_update called without participants; not broadcasting"
        )
        return
    for uid in user_ids:
        await sio.emit(
            "bid_status_updated",
            {
                "expression_id": expression_id,
                "status": status,
            },
            room=f"user:{uid}",
        )
