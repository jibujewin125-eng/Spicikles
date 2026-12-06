import secrets
import string
import uuid

import sqlalchemy as sa
from geoalchemy2 import Geography
from sqlalchemy import (
    Boolean,
    Column,
    Computed,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    password_changed_at = Column(DateTime(timezone=True), nullable=True)
    username_changed_at = Column(DateTime(timezone=True), nullable=True)
    avatar_url = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    two_factor_enabled = Column(Boolean, nullable=False, default=False)
    two_factor_secret = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    # Revocation epoch: bumped on password change/reset, revoke-all, disable,
    # 2FA changes and account deletion. Issued JWTs carry ``ver`` and are
    # rejected when it no longer matches. Restores server-side revocation
    # for otherwise-stateless tokens.
    token_version = Column(Integer, nullable=False, default=0, server_default="0")
    # Soft-delete / anonymisation marker. Read paths must exclude rows where
    # this is set; admin restore is only allowed when this is NULL (F-20).
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    # Reversible suspension. Enforcement lives in deps.get_current_user, which
    # rejects an access token whose subject is suspended. No rows are deleted
    # and no trading history is touched.
    suspended_at = Column(DateTime(timezone=True), nullable=True)
    suspension_reason = Column(Text, nullable=True)
    suspension_expires_at = Column(DateTime(timezone=True), nullable=True)
    suspended_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    # ``Trader`` has two foreign keys to ``users``: ``user_id`` (the account that
    # owns the profile) and ``verified_by`` (the administrator who made the
    # verification decision). SQLAlchemy cannot infer which this relationship
    # uses, so it is named explicitly; without it the mapper fails to configure
    # and every query touching User raises at runtime.
    trader = relationship(
        "Trader",
        back_populates="user",
        uselist=False,
        foreign_keys="Trader.user_id",
    )
    admin_assignment = relationship(
        "AdminAssignment",
        back_populates="user",
        uselist=False,
        foreign_keys="AdminAssignment.user_id",
    )


# Administrative roles. Kept in a separate table so ``users.role`` keeps its
# existing farmer/trader/admin CHECK constraint and every existing
# ``require_role()`` call site, registration path and nav filter is untouched.
ADMIN_ROLES = (
    "super_admin",
    "admin",
    "verification_officer",
    "marketplace_ops",
    "support_officer",
    "analyst",
)


class AdminAssignment(Base):
    """Grants one administrative role to an existing user.

    ``super_admin`` is the only role permitted to grant or revoke access, and it
    can never be self-assigned: the endpoint requires an existing super_admin
    actor and rejects attempts to modify one's own assignment.
    """

    __tablename__ = "admin_assignments"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    admin_role = Column(String(40), nullable=False)
    granted_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    granted_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
    note = Column(Text, nullable=True)

    user = relationship(
        "User", back_populates="admin_assignment", foreign_keys=[user_id]
    )


class AuditLog(Base):
    """Append-only administrative audit record.

    A database trigger rejects UPDATE and DELETE on this table, so the
    application cannot rewrite its own history even though it connects as the
    table owner. There is intentionally no foreign key on ``actor_id``: the
    record must survive deletion of the account it refers to, and an FK would
    also emit an UPDATE that the trigger would reject.

    Only accountability-relevant data is stored. Tokens, password hashes, TOTP
    secrets and precise farmer coordinates are stripped before insert.
    """

    __tablename__ = "audit_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    actor_id = Column(UUID(as_uuid=True), nullable=True)
    actor_email = Column(String(255), nullable=True)
    actor_role = Column(String(40), nullable=True)
    action = Column(String(80), nullable=False)
    entity_type = Column(String(60), nullable=True)
    entity_id = Column(String(120), nullable=True)
    outcome = Column(String(20), nullable=False, default="success")
    reason = Column(Text, nullable=True)
    before_state = Column(JSONB, nullable=True)
    after_state = Column(JSONB, nullable=True)
    context = Column(JSONB, nullable=True)
    request_id = Column(String(64), nullable=True)
    ip_address = Column(String(45), nullable=True)
    user_agent = Column(String(400), nullable=True)


class PlatformSetting(Base):
    """Versioned, runtime-editable platform configuration.

    ``version`` increments on every write so concurrent edits are detectable and
    a stale write can be rejected rather than silently overwriting newer data.
    """

    __tablename__ = "platform_settings"

    key = Column(String(120), primary_key=True)
    value = Column(JSONB, nullable=False)
    value_type = Column(String(20), nullable=False)
    category = Column(String(40), nullable=False)
    description = Column(Text, nullable=False)
    is_public = Column(Boolean, nullable=False, default=False)
    version = Column(Integer, nullable=False, default=1)
    updated_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class FeatureFlag(Base):
    """A switch that changes real application behaviour, never a cosmetic toggle.

    Each flag is read at the point where the behaviour is enforced, so disabling
    one has a demonstrable effect.
    """

    __tablename__ = "feature_flags"

    key = Column(String(80), primary_key=True)
    enabled = Column(Boolean, nullable=False, default=False)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(40), nullable=False)
    updated_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class EmergencyControl(Base):
    """Platform-wide restriction, enforced by middleware rather than by UI.

    Setting ``active`` causes the middleware in app.main to reject affected
    requests with 503, so the control has a genuine effect across the whole
    application.
    """

    __tablename__ = "emergency_controls"

    key = Column(String(60), primary_key=True)
    active = Column(Boolean, nullable=False, default=False)
    reason = Column(Text, nullable=True)
    activated_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    activated_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)


class ContentReport(Base):
    """Trust and safety report raised against a user, trader, bid or message."""

    __tablename__ = "content_reports"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
    reporter_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    category = Column(String(40), nullable=False)
    subject_type = Column(String(40), nullable=False)
    subject_id = Column(String(120), nullable=False)
    description = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="open")
    severity = Column(String(20), nullable=False, default="normal")
    assigned_to = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolution = Column(Text, nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    notes = relationship(
        "ReportNote", back_populates="report", cascade="all, delete-orphan"
    )


class ReportNote(Base):
    """Internal investigation note. Never exposed to ordinary users."""

    __tablename__ = "report_notes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    report_id = Column(
        UUID(as_uuid=True),
        ForeignKey("content_reports.id", ondelete="CASCADE"),
        nullable=False,
    )
    author_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    body = Column(Text, nullable=False)
    is_internal = Column(Boolean, nullable=False, default=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    report = relationship("ContentReport", back_populates="notes")


class Announcement(Base):
    """A platform broadcast.

    The row records what was sent and to which audience. Delivery is performed by
    inserting real ``notifications`` rows, so an announcement genuinely reaches
    each recipient's notification list instead of only appearing on the
    administrator's screen. ``recipient_count`` is the number of notifications
    actually created, not an estimate.
    """

    __tablename__ = "announcements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    audience = Column(String(30), nullable=False)
    severity = Column(String(20), nullable=False, default="info")
    published = Column(Boolean, nullable=False, default=False)
    published_at = Column(DateTime(timezone=True), nullable=True)
    recipient_count = Column(Integer, nullable=False, default=0)
    created_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class Trader(Base):
    __tablename__ = "traders"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    store_name = Column(String(255), nullable=False)
    verified = Column(Boolean, nullable=False, default=False)
    location = Column(Geography(geometry_type="POINT", srid=4326))
    # Manual city-level location (migration 007). When ``location_method`` is
    # 'city', ``location`` holds ONLY the city's coarse centroid (~1 km grid):
    # the precise pin is overwritten, never retained. Place names are resolved
    # server-side via Nominatim — the client submits text, never coordinates.
    location_method = Column(String(8), nullable=True)
    manual_city = Column(String(120), nullable=True)
    manual_state = Column(String(120), nullable=True)
    manual_country = Column(String(80), nullable=True)
    manual_landmark_note = Column(String(120), nullable=True)
    location_updated_at = Column(DateTime(timezone=True), nullable=True)
    zone = Column(String(100))
    address = Column(Text)
    business_type = Column(String(20))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Verification workflow. ``verified`` stays the single enforcement flag —
    # traders.py blocks bidding whenever it is false, and the existing RLS
    # policies key off it — so it is set true only when this reaches 'approved'.
    # The richer state allows rejection, requesting more information and review.
    verification_status = Column(String(20), nullable=False, default="pending")
    verification_note = Column(Text, nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    verified_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    user = relationship("User", back_populates="trader", foreign_keys="Trader.user_id")
    bids = relationship("TraderBid", back_populates="trader")


class LiveRate(Base):
    __tablename__ = "live_rates"
    __table_args__ = (UniqueConstraint("commodity", name="uq_live_rates_commodity"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    commodity = Column(String(50), nullable=False, index=True)
    price_per_kg = Column(Numeric(12, 2), nullable=False)
    max_price_per_kg = Column(Numeric(12, 2), nullable=True)
    unit = Column(String(20), nullable=False, default="kg")
    source = Column(String(255), nullable=False)
    is_indicative = Column(Boolean, nullable=False, default=False)
    scraped_at = Column(DateTime(timezone=True), server_default=func.now())
    auction_date = Column(Date, nullable=True, index=True)


class HistoricalRate(Base):
    __tablename__ = "historical_rates"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    commodity = Column(String(50), nullable=False)
    price_per_kg = Column(Numeric(12, 2), nullable=False)
    date = Column(Date, nullable=False)


PUBLIC_ID_LENGTH = 16
PUBLIC_ID_ALPHABET = string.digits + string.ascii_lowercase


def generate_public_id() -> str:
    """Short, URL-safe, non-sequential public reference.

    This is the only bid identifier that may appear in a URL, a page, or an
    image filename. The internal UUID primary key stays server side.

    The alphabet and length live here because they are part of the contract:
    ``app.services.bid_identity`` validates incoming references against them and
    the backfill migration generates them the same way.
    """
    return "".join(secrets.choice(PUBLIC_ID_ALPHABET) for _ in range(PUBLIC_ID_LENGTH))


class TraderBid(Base):
    __tablename__ = "trader_bids"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    public_id = Column(
        String(16), unique=True, nullable=False, default=generate_public_id, index=True
    )
    trader_id = Column(
        UUID(as_uuid=True), ForeignKey("traders.id", ondelete="CASCADE"), nullable=False
    )
    commodity = Column(String(50), nullable=False, index=True)
    bid_price_per_kg = Column(Numeric(12, 2), nullable=False)
    image_url = Column(String(500), nullable=True)
    active_until = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    # A deal that is done. The bid row survives - so the trading record
    # does - but it has left the marketplace and cannot be re-activated.
    # ``closed_expression_id`` names the farmer the deal was made with. It
    # is a plain reference rather than a foreign key: bid_expressions
    # already points back at trader_bids, and a second key between the
    # same two tables would make the schema circular.
    closed_at = Column(DateTime(timezone=True), nullable=True)
    closed_expression_id = Column(UUID(as_uuid=True), nullable=True)

    trader = relationship("Trader", back_populates="bids")
    expressions = relationship(
        "BidExpression", back_populates="trader_bid", passive_deletes=True
    )


class BidExpression(Base):
    __tablename__ = "bid_expressions"
    __table_args__ = (
        UniqueConstraint(
            "farmer_id", "trader_bid_id", name="uq_bid_expression_farmer_bid"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    trader_bid_id = Column(
        UUID(as_uuid=True),
        ForeignKey("trader_bids.id", ondelete="CASCADE"),
        nullable=False,
    )
    yield_qty_kg = Column(Numeric(12, 2), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    trader_bid = relationship("TraderBid", back_populates="expressions")
    messages = relationship(
        "Message", back_populates="expression", order_by="Message.created_at"
    )


class Message(Base):
    __tablename__ = "messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sender_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    receiver_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    expression_id = Column(
        UUID(as_uuid=True),
        ForeignKey("bid_expressions.id", ondelete="CASCADE"),
        nullable=False,
    )
    client_message_id = Column(String(64), nullable=True)
    content = Column(Text, nullable=False)
    message_type = Column(String(20), nullable=False, default="text", index=True)
    offer = Column(JSONB, nullable=True)
    offer_status = Column(String(20), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    edited_at = Column(DateTime(timezone=True), nullable=True)
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    sender = relationship("User", foreign_keys=[sender_id], lazy="joined")
    receiver = relationship("User", foreign_keys=[receiver_id], lazy="joined")
    expression = relationship("BidExpression", back_populates="messages")

    __table_args__ = (
        sa.Index(
            "ix_messages_sender_client_msg",
            "sender_id",
            "client_message_id",
            unique=True,
            postgresql_where=sa.text("client_message_id IS NOT NULL"),
        ),
        sa.Index("ix_messages_expression_created", "expression_id", "created_at"),
    )


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_one_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    user_two_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_message_id = Column(
        UUID(as_uuid=True),
        ForeignKey("messages.id", ondelete="SET NULL"),
        nullable=True,
    )

    members = relationship(
        "ConversationMember",
        back_populates="conversation",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        sa.UniqueConstraint(
            "user_one_id", "user_two_id", name="uq_conversations_users"
        ),
        sa.Index("ix_conversations_user_one", "user_one_id"),
        sa.Index("ix_conversations_user_two", "user_two_id"),
        sa.Index("ix_conversations_updated", "updated_at"),
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    joined_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_read_at = Column(DateTime(timezone=True), nullable=True)
    last_read_message_id = Column(
        UUID(as_uuid=True),
        ForeignKey("messages.id", ondelete="SET NULL"),
        nullable=True,
    )

    conversation = relationship("Conversation", back_populates="members")

    __table_args__ = (
        sa.UniqueConstraint(
            "conversation_id", "user_id", name="uq_conversation_members"
        ),
        sa.Index("ix_conversation_members_conversation", "conversation_id"),
        sa.Index("ix_conversation_members_user", "user_id"),
    )


class TransactionLog(Base):
    __tablename__ = "transaction_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    commodity = Column(String(50), nullable=False)
    qty_kg = Column(Numeric(12, 2), nullable=False)
    price_per_kg = Column(Numeric(12, 2), nullable=False)
    total_revenue = Column(Numeric(12, 2), Computed("qty_kg * price_per_kg"))
    trader_name = Column(String(255))
    sale_date = Column(Date, nullable=False)
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


# PAYMENT_GATE_REMOVED — UserUsageLog model removed on 2026-07-24
# This table tracked every token deduction for audit purposes.
# To reinstate:
#   class UserUsageLog(Base):
#       __tablename__ = "user_usage_logs"
#       id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
#       user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
#       feature_key = Column(String(100), nullable=False)
#       tokens_deducted = Column(Integer, nullable=False, default=1)
#       performed_at = Column(DateTime(timezone=True), server_default=func.now())
#   Then run: CREATE TABLE user_usage_logs (...);


class ScrapeErrorLog(Base):
    __tablename__ = "scrape_error_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_name = Column(String(255), nullable=False)
    error_type = Column(String(100), nullable=False)
    raw_message = Column(Text)
    occurred_at = Column(DateTime(timezone=True), server_default=func.now())


# PAYMENT_GATE_REMOVED — SubscriptionEvent model removed on 2026-07-24
# This table logged Razorpay subscription lifecycle events.
# To reinstate:
#   class SubscriptionEvent(Base):
#       __tablename__ = "subscription_events"
#       id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
#       user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
#       razorpay_subscription_id = Column(String(255), nullable=False)
#       event_type = Column(String(100), nullable=False)
#       amount_paise = Column(Integer)
#       recorded_at = Column(DateTime(timezone=True), server_default=func.now())
#   Then run: CREATE TABLE subscription_events (...);


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    type = Column(String(50), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    metadata_ = Column("metadata", JSONB, nullable=False, default={})
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    push_enabled = Column(Boolean, nullable=False, default=True)
    email_enabled = Column(Boolean, nullable=False, default=True)
    sound_enabled = Column(Boolean, nullable=False, default=True)
    quiet_hours_start = Column(Time(timezone=True))
    quiet_hours_end = Column(Time(timezone=True))
    per_type = Column(JSONB, nullable=False, default={})
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class UserSettings(Base):
    __tablename__ = "user_settings"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    preferred_commodities = Column(JSONB, nullable=False, default=list)
    preferred_unit = Column(String(10), nullable=False, default="kg")
    preferred_payment_method = Column(String(50), nullable=False, default="")
    preferred_delivery_method = Column(String(50), nullable=False, default="")
    preferred_buying_area = Column(String(200), nullable=False, default="")
    preferred_quantity_range = Column(String(50), nullable=False, default="")
    preferred_quality_grade = Column(String(50), nullable=False, default="")
    theme = Column(String(20), nullable=False, default="system")
    language = Column(String(10), nullable=False, default="en")
    currency = Column(String(10), nullable=False, default="INR")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class PrivacySettings(Base):
    __tablename__ = "privacy_settings"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    profile_discoverable = Column(Boolean, nullable=False, default=True)
    show_approximate_location = Column(Boolean, nullable=False, default=True)
    contact_permissions = Column(String(50), nullable=False, default="relevant")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ActiveSession(Base):
    __tablename__ = "active_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    device_info = Column(Text, nullable=False, default="")
    ip_address = Column(String(45), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_active = Column(DateTime(timezone=True), server_default=func.now())
    # Binds a DB row to issued JWTs so revocation is enforceable (F-02/F-07).
    # ``jti`` is the refresh-token ID; ``refresh_token_hash`` stores a
    # SHA-256 hex of the refresh token (never the token itself).
    jti = Column(String(64), nullable=True, unique=True, index=True)
    refresh_token_hash = Column(String(64), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    revoked = Column(Boolean, nullable=False, default=False, server_default="false")
    user_agent = Column(Text, nullable=True)


class TotpBackupCode(Base):
    __tablename__ = "totp_backup_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    code_hash = Column(Text, nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PasswordResetToken(Base):
    """A single-use password-reset token.

    The plaintext token exists only in the emailed link and in the browser
    that submitted it. PostgreSQL stores a SHA-256 hex digest, an expiry and
    the consumption timestamp. The uniqueness constraint on ``token_hash``
    plus the atomic conditional UPDATE in the reset router make replay and
    double consumption impossible even under concurrent requests.
    """

    __tablename__ = "password_reset_tokens"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_password_reset_token_hash"),
        Index("ix_password_reset_user_unused", "user_id", "used_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash = Column(String(64), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class RecoveryRequest(Base):
    __tablename__ = "recovery_requests"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recovery_code = Column(String(8), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ProfitAnalysis(Base):
    """Saved Profit Analyser batch.

    Inputs are farmer-entered; computed columns are ALWAYS produced
    server-side by app.services.profit_analysis (never trusted from client).
    expected_min/max_yield are farmer-entered estimates, not validated
    agricultural data — the API never presents them as scientific benchmarks.
    """

    __tablename__ = "profit_analyses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    spice = Column(String(50), nullable=False)
    raw_weight_kg = Column(Numeric(12, 2), nullable=False)
    processed_weight_kg = Column(Numeric(12, 2), nullable=False)
    raw_cost_per_kg = Column(Numeric(12, 2), nullable=False)
    processing_cost = Column(Numeric(12, 2), nullable=False)
    advanced_costs = Column(JSONB, nullable=False, default=dict)
    selling_price_per_kg = Column(Numeric(12, 2), nullable=False)
    expected_min_yield = Column(Numeric(6, 2), nullable=True)
    expected_max_yield = Column(Numeric(6, 2), nullable=True)
    # Server-computed results
    ratio_x = Column(Numeric(10, 4), nullable=False)
    yield_percent = Column(Numeric(8, 4), nullable=False)
    total_cost = Column(Numeric(14, 2), nullable=False)
    revenue = Column(Numeric(14, 2), nullable=False)
    profit = Column(Numeric(14, 2), nullable=False)
    profit_margin = Column(Numeric(8, 4), nullable=False)
    effective_cost_per_kg = Column(Numeric(12, 2), nullable=False)
    break_even_price = Column(Numeric(12, 2), nullable=False)
    yield_assessment = Column(String(20), nullable=False)
    financial_assessment = Column(String(20), nullable=False)
    overall_assessment = Column(String(20), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class HelpTicket(Base):
    """A message from the floating support widget.

    One row per submission. The contact address is stored verbatim because the
    sender is usually anonymous and may not even have an account; when the
    address (or the signed-in session) matches a real account, ``user_id`` links
    the ticket to it so support can see the account context — linking is a
    convenience for the administrator, not a proof of identity.

    ``topic`` is the chip the user picked (a bounded vocabulary), and ``message``
    is the free text. Replies live in ``help_replies``; reading an anonymous
    thread inside the widget requires a TOTP proof tied to the linked 2FA
    account, which is why the link (not the address) is what gates retrieval.
    """

    __tablename__ = "help_tickets"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # The account the ticket is about, when it can be resolved. No ON DELETE:
    # keeping the row is deliberately impossible to reconcile silently — see
    # TicketDeleted handling in the routers instead.
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # The reply-to address, always present: even when the ticket is linked to an
    # account this may differ from the account's own address.
    contact_email = Column(String(255), nullable=False, index=True)

    topic = Column(String(60), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="open")

    replies = relationship(
        "HelpReply",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="HelpReply.created_at",
    )


class HelpReply(Base):
    """An administrator's answer on a help ticket.

    ``email_sent`` records whether delivery was attempted and returned success,
    so an operator can see which replies reached the user by mail versus which
    can only be read through the widget. The body is stored as-is and rendered
    as text by every client — never as HTML.
    """

    __tablename__ = "help_replies"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id = Column(
        UUID(as_uuid=True),
        ForeignKey("help_tickets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    body = Column(Text, nullable=False)
    email_sent = Column(Boolean, nullable=False, default=False)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    ticket = relationship("HelpTicket", back_populates="replies")


class AppReview(Base):
    """An in-app review of the Spicikles experience itself.

    One row per account (``user_id`` is unique), editable on revisit — a rating
    is an impression, not a log, so the second submission REPLACES the first
    rather than accumulating. ``overall_rating`` is 1-5; ``comment`` is optional
    free text (bounded at the router, never trusted by the table).

    Reading aggregated results is an administrative surface gated on
    ``reviews.read``; a user only ever sees their own row. The table is
    server-only like the support desk: no policies, deny by default —
    see 005_rls_admin_and_new_tables.sql for the posture rationale. The row is
    deleted when its account is (CASCADE): a rating with no account is noise.
    """

    __tablename__ = "app_reviews"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    overall_rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Communication infrastructure ────────────────────────────────────────────
#
# These tables are server-only (REVOKE + FORCE RLS, no policies). All access
# goes through the privileged backend connection. No authentication secret,
# OTP, reset link or raw provider payload is ever stored here.


class EmailLog(Base):
    """One row per important outbound email, with delivery-status tracking.

    ``sent_at`` means "Resend accepted the request", never "the recipient
    read it". Actual delivery is reported by Resend webhooks and recorded in
    ``email_events``. Provider identifiers and safe errors only — no tokens.
    """

    __tablename__ = "email_logs"
    __table_args__ = (
        Index("ix_email_logs_user_created", "user_id", "created_at"),
        Index("ix_email_logs_status_created", "status", "created_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    recipient_email = Column(String(255), nullable=False, index=True)
    sender_email = Column(String(255), nullable=False)
    email_type = Column(String(50), nullable=False, index=True)
    subject = Column(String(500), nullable=False)
    resend_email_id = Column(String(100), nullable=True, index=True)
    status = Column(String(20), nullable=False, default="queued", index=True)
    related_entity_type = Column(String(50), nullable=True)
    related_entity_id = Column(String(120), nullable=True)
    attempt_count = Column(Integer, nullable=False, default=0)
    error_code = Column(String(50), nullable=True)
    safe_error_message = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    sent_at = Column(DateTime(timezone=True), nullable=True)
    delivered_at = Column(DateTime(timezone=True), nullable=True)
    last_updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class EmailEvent(Base):
    """A Resend lifecycle event for an email log (webhook-derived)."""

    __tablename__ = "email_events"
    __table_args__ = (
        UniqueConstraint("resend_event_id", name="uq_email_events_resend_event"),
        Index("ix_email_events_log", "email_log_id", "event_timestamp"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email_log_id = Column(
        UUID(as_uuid=True),
        ForeignKey("email_logs.id", ondelete="CASCADE"),
        nullable=False,
    )
    resend_event_id = Column(String(100), nullable=True, index=True)
    event_type = Column(String(50), nullable=False, index=True)
    event_timestamp = Column(DateTime(timezone=True), nullable=False)
    safe_event_metadata = Column(JSONB, nullable=False, default=dict)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class EmailPreference(Base):
    """Category-based email preferences. Security mail is never user-disableable."""

    __tablename__ = "email_preferences"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    verification_enabled = Column(Boolean, nullable=False, default=True)
    welcome_enabled = Column(Boolean, nullable=False, default=True)
    bid_notifications_enabled = Column(Boolean, nullable=False, default=True)
    message_notifications_enabled = Column(Boolean, nullable=False, default=True)
    marketplace_updates_enabled = Column(Boolean, nullable=False, default=True)
    account_activity_enabled = Column(Boolean, nullable=False, default=True)
    admin_announcements_enabled = Column(Boolean, nullable=False, default=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PushSubscription(Base):
    """A browser/device Web Push subscription owned by one user."""

    __tablename__ = "push_subscriptions"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "endpoint", name="uq_push_subscription_user_endpoint"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    endpoint = Column(Text, nullable=False)
    p256dh = Column(Text, nullable=False)
    auth = Column(Text, nullable=False)
    user_agent = Column(String(400), nullable=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_used_at = Column(DateTime(timezone=True), nullable=True)


class NotificationOutbox(Base):
    """Durable notification jobs processed asynchronously with bounded retries."""

    __tablename__ = "notification_outbox"
    __table_args__ = (
        Index("ix_outbox_status_retry", "status", "next_retry_at"),
        UniqueConstraint("idempotency_key", name="uq_outbox_idempotency"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    channel = Column(String(20), nullable=False)  # email | push | in_app
    notification_type = Column(String(50), nullable=False)
    payload = Column(JSONB, nullable=False, default=dict)
    status = Column(String(20), nullable=False, default="pending", index=True)
    attempts = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    next_retry_at = Column(DateTime(timezone=True), nullable=True)
    error_message = Column(Text, nullable=True)
    idempotency_key = Column(String(100), nullable=False)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    sent_at = Column(DateTime(timezone=True), nullable=True)


class NotificationLog(Base):
    """Delivery record for in-app/push notifications (no private payload)."""

    __tablename__ = "notification_logs"
    __table_args__ = (Index("ix_notification_logs_user", "user_id", "created_at"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notification_type = Column(String(50), nullable=False)
    channel = Column(String(20), nullable=False)
    related_entity_type = Column(String(50), nullable=True)
    related_entity_id = Column(String(120), nullable=True)
    status = Column(String(20), nullable=False, default="sent")
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    delivered_at = Column(DateTime(timezone=True), nullable=True)
    read_at = Column(DateTime(timezone=True), nullable=True)
    error_message = Column(Text, nullable=True)


class AdminAlert(Base):
    """Internal alert for administrators; deduplicated by dedupe_key."""

    __tablename__ = "admin_alerts"
    __table_args__ = (
        UniqueConstraint("dedupe_key", name="uq_admin_alerts_dedupe"),
        Index("ix_admin_alerts_open", "status", "severity", "created_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    alert_type = Column(String(50), nullable=False, index=True)
    severity = Column(String(20), nullable=False, default="informational")
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False, default="")
    dedupe_key = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="open")
    related_entity_type = Column(String(50), nullable=True)
    related_entity_id = Column(String(120), nullable=True)
    email_sent = Column(Boolean, nullable=False, default=False)
    acknowledged_by = Column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)


class IssueReport(Base):
    """A farmer/trader-reported problem, visible to authorized administrators."""

    __tablename__ = "issue_reports"
    __table_args__ = (Index("ix_issue_reports_status", "status", "created_at"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    category = Column(String(50), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    page_url = Column(String(500), nullable=True)
    screenshot_url = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="open")
    severity = Column(String(20), nullable=False, default="medium")
    admin_notes = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at = Column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    resolved_at = Column(DateTime(timezone=True), nullable=True)
