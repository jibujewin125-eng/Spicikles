"""Conversation management endpoints.

Handles creation, retrieval, and read-state management for conversations.
Conversations are normalized to a single record per user pair (user_one_id < user_two_id).
"""

import logging
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Conversation, ConversationMember, Message, User
from app.schemas import (
    ConversationCreate,
    ConversationReadRequest,
    ConversationResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/conversations", tags=["conversations"])


def _normalize_user_pair(
    user_id_1: uuid.UUID, user_id_2: uuid.UUID
) -> tuple[uuid.UUID, uuid.UUID]:
    """Normalize user pair so user_one_id < user_two_id for consistent storage."""
    if user_id_1 < user_id_2:
        return user_id_1, user_id_2
    return user_id_2, user_id_1


async def _get_or_create_conversation(
    db: AsyncSession,
    user_id: uuid.UUID,
    recipient_id: uuid.UUID,
) -> tuple[str, bool]:
    """
    Get existing conversation between two users or create a new one.

    Returns:
        (conversation_id, is_new)
    """
    if user_id == recipient_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Cannot start a conversation with yourself",
                "code": "SELF_MESSAGE",
            },
        ) from None

    user_one_id, user_two_id = _normalize_user_pair(user_id, recipient_id)

    # Check for existing conversation
    result = await db.execute(
        select(Conversation).where(
            Conversation.user_one_id == user_one_id,
            Conversation.user_two_id == user_two_id,
        )
    )
    existing = result.scalar_one_or_none()

    if existing:
        return str(existing.id), False

    # Create new conversation
    conversation = Conversation(
        user_one_id=user_one_id,
        user_two_id=user_two_id,
    )
    db.add(conversation)
    await db.flush()

    # Add both participants as members
    member_1 = ConversationMember(
        conversation_id=conversation.id,
        user_id=user_one_id,
    )
    member_2 = ConversationMember(
        conversation_id=conversation.id,
        user_id=user_two_id,
    )
    db.add_all([member_1, member_2])
    await db.flush()
    await db.commit()

    logger.info(
        f"Created new conversation {conversation.id} between {user_one_id} and {user_two_id}"
    )
    return str(conversation.id), True


async def _verify_participant(
    conversation_id: uuid.UUID,
    user_id: uuid.UUID,
    db: AsyncSession,
) -> Conversation:
    """Verify user is a participant of the conversation."""
    result = await db.execute(
        select(Conversation)
        .options(selectinload(Conversation.members))
        .where(Conversation.id == conversation_id)
    )
    conversation = result.scalar_one_or_none()

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Conversation not found", "code": "NOT_FOUND"},
        ) from None

    member_ids = [m.user_id for m in conversation.members]
    if user_id not in member_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Not a participant", "code": "FORBIDDEN"},
        ) from None

    return conversation


@router.post("", response_model=dict)
async def create_conversation(
    body: ConversationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create or retrieve a direct conversation with another user."""
    try:
        recipient_id = uuid.UUID(body.recipient_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid recipient ID", "code": "INVALID_RECIPIENT"},
        ) from None

    conversation_id, is_new = await _get_or_create_conversation(
        db, current_user.id, recipient_id
    )

    # Fetch the full conversation for response
    conv = await _verify_participant(uuid.UUID(conversation_id), current_user.id, db)
    result = await db.execute(
        select(ConversationMember, User)
        .join(User, ConversationMember.user_id == User.id)
        .where(ConversationMember.conversation_id == conv.id)
    )
    members = result.all()

    members_data = [
        {
            "user_id": str(m.ConversationMember.user_id),
            "joined_at": m.ConversationMember.joined_at.isoformat()
            if m.ConversationMember.joined_at
            else None,
            "last_read_at": m.ConversationMember.last_read_at.isoformat()
            if m.ConversationMember.last_read_at
            else None,
            "last_read_message_id": str(m.ConversationMember.last_read_message_id)
            if m.ConversationMember.last_read_message_id
            else None,
        }
        for m in members
    ]

    other_member = next((m for m in members if m.User.id != current_user.id), None)
    other_user = other_member.User if other_member else None

    return {
        "conversation_id": conversation_id,
        "is_new": is_new,
        "user_one_id": str(conv.user_one_id),
        "user_two_id": str(conv.user_two_id),
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "members": members_data,
        "other_user": {
            "id": str(other_user.id),
            "name": other_user.name or other_user.email.split("@")[0],
            "role": other_user.role,
        }
        if other_user
        else None,
    }


@router.get("", response_model=list[ConversationResponse])
async def get_conversations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get the authenticated user's conversations with last message and unread count."""
    user_id = current_user.id

    # Get conversations where user is a member
    result = await db.execute(
        select(Conversation)
        .join(ConversationMember, Conversation.id == ConversationMember.conversation_id)
        .where(ConversationMember.user_id == user_id)
        .options(
            selectinload(Conversation.members).joinedload(ConversationMember.user),
            joinedload(Conversation.last_message),
        )
        .order_by(desc(Conversation.updated_at))
    )
    conversations = result.scalars().all()

    if not conversations:
        return []

    # Batch load last messages and unread counts for all conversations
    conversation_ids = [str(c.id) for c in conversations]

    # Last message per conversation
    last_msg_subq = (
        select(
            Message.conversation_id,
            func.max(Message.created_at).label("max_created"),
        )
        .where(Message.conversation_id.in_(conversation_ids))
        .group_by(Message.conversation_id)
        .subquery()
    )

    last_messages_result = await db.execute(
        select(Message)
        .options(joinedload(Message.sender))
        .join(
            last_msg_subq,
            and_(
                Message.conversation_id == last_msg_subq.c.conversation_id,
                Message.created_at == last_msg_subq.c.max_created,
            ),
        )
    )
    _ = last_messages_result.scalars().all()  # Unused, kept for potential future use

    # Unread counts per conversation (messages after last_read_at)
    unread_counts_result = await db.execute(
        select(
            Message.conversation_id,
            func.count(Message.id).label("cnt"),
        )
        .join(
            ConversationMember,
            Message.conversation_id == ConversationMember.conversation_id,
        )
        .where(
            and_(
                ConversationMember.user_id == user_id,
                Message.sender_id != user_id,
                Message.created_at > ConversationMember.last_read_at,
                ConversationMember.last_read_at.is_not(None),
            )
        )
        .group_by(Message.conversation_id)
    )
    unread_map = {
        str(row.conversation_id): row.cnt for row in unread_counts_result.all()
    }

    # Also handle members with no last_read_at (all messages unread)
    no_read_counts_result = await db.execute(
        select(
            Message.conversation_id,
            func.count(Message.id).label("cnt"),
        )
        .join(
            ConversationMember,
            Message.conversation_id == ConversationMember.conversation_id,
        )
        .where(
            and_(
                ConversationMember.user_id == user_id,
                Message.sender_id != user_id,
                ConversationMember.last_read_at.is_(None),
            )
        )
        .group_by(Message.conversation_id)
    )
    for row in no_read_counts_result.all():
        cid = str(row.conversation_id)
        unread_map[cid] = unread_map.get(cid, 0) + row.cnt

    # Build response
    result = []
    for conv in conversations:
        other_member = next((m for m in conv.members if m.user_id != user_id), None)
        other_user = other_member.user if other_member else None

        if not other_user:
            continue

        # Build members list
        members_data = [
            {
                "user_id": str(m.user_id),
                "joined_at": m.joined_at.isoformat() if m.joined_at else None,
                "last_read_at": m.last_read_at.isoformat() if m.last_read_at else None,
                "last_read_message_id": str(m.last_read_message_id)
                if m.last_read_message_id
                else None,
            }
            for m in conv.members
        ]

        result.append(
            ConversationResponse(
                id=str(conv.id),
                user_one_id=str(conv.user_one_id),
                user_two_id=str(conv.user_two_id),
                created_at=conv.created_at,
                updated_at=conv.updated_at,
                last_message_id=str(conv.last_message_id)
                if conv.last_message_id
                else None,
                members=members_data,
            )
        )

    return result


@router.get("/{conversation_id}", response_model=ConversationResponse)
async def get_conversation(
    conversation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a single conversation by ID."""
    try:
        cid = uuid.UUID(conversation_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid conversation ID", "code": "INVALID_ID"},
        ) from None

    conversation = await _verify_participant(cid, current_user.id, db)

    result = await db.execute(
        select(ConversationMember, User)
        .join(User, ConversationMember.user_id == User.id)
        .where(ConversationMember.conversation_id == conversation_id)
    )
    members = result.all()

    members_data = [
        {
            "user_id": str(m.ConversationMember.user_id),
            "joined_at": m.ConversationMember.joined_at.isoformat()
            if m.ConversationMember.joined_at
            else None,
            "last_read_at": m.ConversationMember.last_read_at.isoformat()
            if m.ConversationMember.last_read_at
            else None,
            "last_read_message_id": str(m.ConversationMember.last_read_message_id)
            if m.ConversationMember.last_read_message_id
            else None,
        }
        for m in members
    ]

    return ConversationResponse(
        id=str(conversation.id),
        user_one_id=str(conversation.user_one_id),
        user_two_id=str(conversation.user_two_id),
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        last_message_id=str(conversation.last_message_id)
        if conversation.last_message_id
        else None,
        members=members_data,
    )


@router.post("/{conversation_id}/read", response_model=dict)
async def mark_conversation_read(
    conversation_id: str,
    body: ConversationReadRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark messages in a conversation as read up to a specific message."""
    try:
        cid = uuid.UUID(conversation_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid conversation ID", "code": "INVALID_ID"},
        ) from None

    await _verify_participant(cid, current_user.id, db)

    try:
        last_read_msg_id = uuid.UUID(body.last_read_message_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid message ID", "code": "INVALID_MESSAGE_ID"},
        ) from None

    # Verify the message belongs to this conversation
    msg_result = await db.execute(
        select(Message).where(
            Message.id == last_read_msg_id, Message.conversation_id == cid
        )
    )
    message = msg_result.scalar_one_or_none()

    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Message not found in this conversation",
                "code": "MESSAGE_NOT_FOUND",
            },
        ) from None

    # Update or create member read position
    result = await db.execute(
        select(ConversationMember).where(
            ConversationMember.conversation_id == cid,
            ConversationMember.user_id == current_user.id,
        )
    )
    member = result.scalar_one_or_none()

    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Not a participant", "code": "FORBIDDEN"},
        ) from None

    # Never move read position backwards
    if member.last_read_at and message.created_at <= member.last_read_at:
        return {"status": "ok", "message": "Read position unchanged"}

    member.last_read_at = message.created_at
    member.last_read_message_id = message.id

    # Update conversation updated_at for sorting
    from sqlalchemy import update

    await db.execute(
        update(Conversation)
        .where(Conversation.id == cid)
        .values(updated_at=datetime.now(UTC))
    )

    await db.commit()

    # Notify other participant via WebSocket (if online)
    try:
        from app.services.socket_service import sio

        other_member_result = await db.execute(
            select(ConversationMember.user_id).where(
                ConversationMember.conversation_id == cid,
                ConversationMember.user_id != current_user.id,
            )
        )
        other_user_id = other_member_result.scalar_one_or_none()
        if other_user_id:
            await sio.emit(
                "messages_read",
                {"reader_id": str(current_user.id), "conversation_id": str(cid)},
                room=f"user:{other_user_id}",
            )
    except Exception:
        logger.warning("Failed to emit read receipt", exc_info=True)

    return {"status": "ok", "last_read_message_id": str(last_read_msg_id)}


@router.get("/{conversation_id}/messages")
async def get_messages(
    conversation_id: str,
    before: str | None = None,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get messages for a conversation with cursor-based pagination."""
    try:
        cid = uuid.UUID(conversation_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid conversation ID", "code": "INVALID_ID"},
        ) from None

    await _verify_participant(cid, current_user.id, db)

    query = (
        select(Message)
        .options(joinedload(Message.sender))
        .where(Message.conversation_id == cid)
    )

    if before:
        try:
            before_dt = datetime.fromisoformat(before.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"detail": "Invalid before timestamp", "code": "INVALID_BEFORE"},
            ) from None
        query = query.where(Message.created_at < before_dt)

    query = query.order_by(desc(Message.created_at)).limit(limit + 1)
    result = await db.execute(query)
    messages = result.unique().scalars().all()

    has_more = len(messages) > limit
    if has_more:
        messages = messages[:-1]

    # Mark unread messages as read for this user
    unread_ids = [
        m.id for m in messages if m.receiver_id == current_user.id and not m.is_read
    ]
    if unread_ids:
        from sqlalchemy import update

        await db.execute(
            update(Message).where(Message.id.in_(unread_ids)).values(is_read=True)
        )

    # Return in chronological order
    return {
        "messages": [
            {
                "id": str(m.id),
                "sender_id": str(m.sender_id),
                "sender_name": m.sender.name or m.sender.email.split("@")[0],
                "sender_role": m.sender.role,
                "receiver_id": str(m.receiver_id),
                "conversation_id": str(m.conversation_id)
                if m.conversation_id
                else None,
                "expression_id": str(m.expression_id) if m.expression_id else None,
                "content": m.content,
                "is_read": m.is_read,
                "created_at": m.created_at.isoformat() if m.created_at else None,
                "edited_at": m.edited_at.isoformat() if m.edited_at else None,
                "deleted_at": m.deleted_at.isoformat() if m.deleted_at else None,
                "client_message_id": m.client_message_id,
            }
            for m in reversed(messages)
        ],
        "has_more": has_more,
    }


@router.post("/{conversation_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: str,
    body: dict,  # Use dict to allow client_message_id
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send a message in a conversation."""
    try:
        cid = uuid.UUID(conversation_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid conversation ID", "code": "INVALID_ID"},
        ) from None

    await _verify_participant(cid, current_user.id, db)

    content = body.get("content", "").strip()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Message content cannot be empty",
                "code": "EMPTY_MESSAGE",
            },
        ) from None

    if len(content) > 5000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "detail": "Message too long (max 5000 characters)",
                "code": "MESSAGE_TOO_LONG",
            },
        ) from None

    client_message_id = body.get("client_message_id")
    if client_message_id:
        # Check for duplicate
        existing = await db.execute(
            select(Message).where(
                Message.sender_id == current_user.id,
                Message.client_message_id == client_message_id,
            )
        )
        existing_msg = existing.scalar_one_or_none()
        if existing_msg:
            return {
                "id": str(existing_msg.id),
                "sender_id": str(existing_msg.sender_id),
                "receiver_id": str(existing_msg.receiver_id),
                "conversation_id": str(existing_msg.conversation_id),
                "expression_id": str(existing_msg.expression_id)
                if existing_msg.expression_id
                else None,
                "content": existing_msg.content,
                "is_read": existing_msg.is_read,
                "created_at": existing_msg.created_at.isoformat()
                if existing_msg.created_at
                else None,
                "edited_at": existing_msg.edited_at.isoformat()
                if existing_msg.edited_at
                else None,
                "deleted_at": existing_msg.deleted_at.isoformat()
                if existing_msg.deleted_at
                else None,
                "client_message_id": existing_msg.client_message_id,
                "duplicate": True,
            }

    # Determine receiver (other participant)
    conv_result = await db.execute(select(Conversation).where(Conversation.id == cid))
    conversation = conv_result.scalar_one_or_none()
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found") from None

    receiver_id = (
        conversation.user_one_id
        if conversation.user_two_id == current_user.id
        else conversation.user_two_id
    )

    msg = Message(
        sender_id=current_user.id,
        receiver_id=receiver_id,
        conversation_id=cid,
        content=content,
        client_message_id=client_message_id,
    )
    db.add(msg)

    # Update conversation updated_at
    from sqlalchemy import update

    await db.execute(
        update(Conversation)
        .where(Conversation.id == cid)
        .values(updated_at=datetime.now(UTC))
    )

    await db.commit()
    await db.refresh(msg)

    # Reload with sender
    result = await db.execute(
        select(Message).options(joinedload(Message.sender)).where(Message.id == msg.id)
    )
    msg_full = result.unique().scalar_one()

    return {
        "id": str(msg_full.id),
        "sender_id": str(msg_full.sender_id),
        "sender_name": msg_full.sender.name or msg_full.sender.email.split("@")[0],
        "sender_role": msg_full.sender.role,
        "receiver_id": str(msg_full.receiver_id),
        "conversation_id": str(msg_full.conversation_id)
        if msg_full.conversation_id
        else None,
        "expression_id": str(msg_full.expression_id)
        if msg_full.expression_id
        else None,
        "content": msg_full.content,
        "is_read": msg_full.is_read,
        "created_at": msg_full.created_at.isoformat() if msg_full.created_at else None,
        "edited_at": msg_full.edited_at.isoformat() if msg_full.edited_at else None,
        "deleted_at": msg_full.deleted_at.isoformat() if msg_full.deleted_at else None,
        "client_message_id": msg_full.client_message_id,
    }
