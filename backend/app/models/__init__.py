import secrets
import string
import uuid

from sqlalchemy import Column, String, Integer, Numeric, Boolean, DateTime, Date, Time, Text, ForeignKey, Computed, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from geoalchemy2 import Geography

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

    trader = relationship("Trader", back_populates="user", uselist=False)


class Trader(Base):
    __tablename__ = "traders"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    store_name = Column(String(255), nullable=False)
    verified = Column(Boolean, nullable=False, default=False)
    location = Column(Geography(geometry_type="POINT", srid=4326))
    zone = Column(String(100))
    address = Column(Text)
    business_type = Column(String(20))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="trader")
    bids = relationship("TraderBid", back_populates="trader")


class LiveRate(Base):
    __tablename__ = "live_rates"
    __table_args__ = (
        UniqueConstraint("commodity", name="uq_live_rates_commodity"),
    )

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    commodity        = Column(String(50), nullable=False, index=True)
    price_per_kg     = Column(Numeric(12, 2), nullable=False)
    max_price_per_kg = Column(Numeric(12, 2), nullable=True)
    unit             = Column(String(20), nullable=False, default="kg")
    source           = Column(String(255), nullable=False)
    is_indicative    = Column(Boolean, nullable=False, default=False)
    scraped_at       = Column(DateTime(timezone=True), server_default=func.now())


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
    public_id = Column(String(16), unique=True, nullable=False, default=generate_public_id, index=True)
    trader_id = Column(UUID(as_uuid=True), ForeignKey("traders.id", ondelete="CASCADE"), nullable=False)
    commodity = Column(String(50), nullable=False, index=True)
    bid_price_per_kg = Column(Numeric(12, 2), nullable=False)
    image_url = Column(String(500), nullable=True)
    active_until = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    trader = relationship("Trader", back_populates="bids")
    expressions = relationship("BidExpression", back_populates="trader_bid", passive_deletes=True)


class BidExpression(Base):
    __tablename__ = "bid_expressions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    trader_bid_id = Column(UUID(as_uuid=True), ForeignKey("trader_bids.id", ondelete="CASCADE"), nullable=False)
    yield_qty_kg = Column(Numeric(12, 2), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    trader_bid = relationship("TraderBid", back_populates="expressions")
    messages = relationship("Message", back_populates="expression", order_by="Message.created_at")


class Message(Base):
    __tablename__ = "messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sender_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    receiver_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    expression_id = Column(UUID(as_uuid=True), ForeignKey("bid_expressions.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    sender = relationship("User", foreign_keys=[sender_id], lazy="joined")
    receiver = relationship("User", foreign_keys=[receiver_id], lazy="joined")
    expression = relationship("BidExpression", back_populates="messages")


class TransactionLog(Base):
    __tablename__ = "transaction_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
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
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    metadata_ = Column("metadata", JSONB, nullable=False, default={})
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    push_enabled = Column(Boolean, nullable=False, default=True)
    email_enabled = Column(Boolean, nullable=False, default=True)
    sound_enabled = Column(Boolean, nullable=False, default=True)
    quiet_hours_start = Column(Time(timezone=True))
    quiet_hours_end = Column(Time(timezone=True))
    per_type = Column(JSONB, nullable=False, default={})
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class UserSettings(Base):
    __tablename__ = "user_settings"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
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
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class PrivacySettings(Base):
    __tablename__ = "privacy_settings"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    profile_discoverable = Column(Boolean, nullable=False, default=True)
    show_approximate_location = Column(Boolean, nullable=False, default=True)
    contact_permissions = Column(String(50), nullable=False, default="relevant")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ActiveSession(Base):
    __tablename__ = "active_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    device_info = Column(Text, nullable=False, default="")
    ip_address = Column(String(45), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_active = Column(DateTime(timezone=True), server_default=func.now())


class TotpBackupCode(Base):
    __tablename__ = "totp_backup_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    code_hash = Column(Text, nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class RecoveryRequest(Base):
    __tablename__ = "recovery_requests"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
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
    farmer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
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



