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
    except Exception as e:
        logger.warning(f"Socket connect with invalid token: {sid} ({e})")
        raise socketio.exceptions.ConnectionRefusedError("Invalid token")

    user_id = payload.get("sub")
    role = payload.get("role")

    if not user_id:
        raise socketio.exceptions.ConnectionRefusedError("Invalid token")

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
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id")
    if user_id and expression_id:
        await sio.emit("user_typing", {
            "user_id": user_id,
            "expression_id": expression_id,
        }, room=f"user:{user_id}", skip_sid=sid)


@sio.event
async def typing_stop(sid, data):
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id")
    if user_id and expression_id:
        await sio.emit("user_typing_stop", {
            "user_id": user_id,
            "expression_id": expression_id,
        }, room=f"user:{user_id}", skip_sid=sid)


@sio.event
async def mark_read(sid, data):
    session = await sio.get_session(sid)
    user_id = session.get("user_id")
    expression_id = data.get("expression_id")
    if user_id and expression_id:
        await sio.emit("messages_read", {
            "reader_id": user_id,
            "expression_id": expression_id,
        }, room=f"user:{user_id}", skip_sid=sid)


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


async def notify_bid_status_update(expression_id: str, status: str):
    """Emit bid_status_updated event (legacy helper, emits globally)."""
    await sio.emit("bid_status_updated", {
        "expression_id": expression_id,
        "status": status,
    })
