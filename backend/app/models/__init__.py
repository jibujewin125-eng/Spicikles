import uuid

from sqlalchemy import Column, String, Integer, Numeric, Boolean, DateTime, Date, Time, Text, ForeignKey, Computed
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
    tier = Column(String(20), nullable=False, default="free")
    tokens_remaining = Column(Integer, nullable=False, default=2)
    token_version = Column(Integer, nullable=False, default=0)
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
    contact_phone = Column(String(20))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="trader")
    bids = relationship("TraderBid", back_populates="trader")


class LiveRate(Base):
    __tablename__ = "live_rates"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    commodity = Column(String(50), nullable=False, index=True)
    price_per_kg = Column(Numeric(12, 2), nullable=False)
    unit = Column(String(20), nullable=False, default="kg")
    source = Column(String(255), nullable=False)
    is_indicative = Column(Boolean, nullable=False, default=False)
    scraped_at = Column(DateTime(timezone=True), server_default=func.now())


class HistoricalRate(Base):
    __tablename__ = "historical_rates"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    commodity = Column(String(50), nullable=False)
    price_per_kg = Column(Numeric(12, 2), nullable=False)
    date = Column(Date, nullable=False)


class TraderBid(Base):
    __tablename__ = "trader_bids"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    trader_id = Column(UUID(as_uuid=True), ForeignKey("traders.id", ondelete="CASCADE"), nullable=False)
    commodity = Column(String(50), nullable=False, index=True)
    bid_price_per_kg = Column(Numeric(12, 2), nullable=False)
    image_url = Column(String(500), nullable=True)
    active_until = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    trader = relationship("Trader", back_populates="bids")
    expressions = relationship("BidExpression", back_populates="trader_bid")


class BidExpression(Base):
    __tablename__ = "bid_expressions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    trader_bid_id = Column(UUID(as_uuid=True), ForeignKey("trader_bids.id", ondelete="CASCADE"), nullable=False)
    yield_qty_kg = Column(Numeric(12, 2), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    trader_bid = relationship("TraderBid", back_populates="expressions")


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


class UserUsageLog(Base):
    __tablename__ = "user_usage_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    feature_key = Column(String(100), nullable=False)
    tokens_deducted = Column(Integer, nullable=False, default=1)
    performed_at = Column(DateTime(timezone=True), server_default=func.now())


class ScrapeErrorLog(Base):
    __tablename__ = "scrape_error_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_name = Column(String(255), nullable=False)
    error_type = Column(String(100), nullable=False)
    raw_message = Column(Text)
    occurred_at = Column(DateTime(timezone=True), server_default=func.now())


class SubscriptionEvent(Base):
    __tablename__ = "subscription_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    razorpay_subscription_id = Column(String(255), nullable=False)
    event_type = Column(String(100), nullable=False)
    amount_paise = Column(Integer)
    recorded_at = Column(DateTime(timezone=True), server_default=func.now())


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
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
