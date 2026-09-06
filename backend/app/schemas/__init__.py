from pydantic import BaseModel, EmailStr, Field, ConfigDict, model_validator
from typing import Optional, Literal
from datetime import datetime, date


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str
    role: Literal["farmer", "trader"]
    name: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class UserResponse(BaseModel):
    id: str
    name: Optional[str] = None
    email: str
    role: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LiveRateResponse(BaseModel):
    id: str
    commodity: str
    price_per_kg: float
    max_price_per_kg: Optional[float] = None
    unit: str
    source: Optional[str]
    is_indicative: bool
    scraped_at: datetime

    model_config = ConfigDict(from_attributes=True)


class HistoricalRateResponse(BaseModel):
    commodity: str
    price_per_kg: float
    date: datetime


class TraderResponse(BaseModel):
    id: str
    store_name: str
    verified: bool
    business_type: Optional[str] = None
    distance_km: Optional[float] = None
    zone: Optional[str] = None
    commodity: Optional[str] = None
    bid_price_per_kg: Optional[float] = None
    active_until: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class TraderDetailPremium(BaseModel):
    id: str
    store_name: str
    verified: bool
    business_type: Optional[str] = None
    address: Optional[str] = None
    distance_km: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    zone: Optional[str] = None
    current_bids: list[dict] = []

    model_config = ConfigDict(from_attributes=True)


class TraderBusinessTypeUpdate(BaseModel):
    business_type: Literal["exporter", "processor", "wholesaler", "retail_buyer"]


class ProfitCalculateRequest(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]
    yield_qty_kg: float = Field(gt=0)
    latitude: float
    longitude: float
    sell_window: Literal["today", "this_week", "flexible"] = "flexible"


class ProfitResultItem(BaseModel):
    trader_id: str
    trader_name: str
    bid_price_per_kg: float
    bid_id: str = ""
    distance_km: float
    transport_cost: float
    net_profit_per_kg: float
    net_profit_total: float


class TrendAdvice(BaseModel):
    advice: str
    reason: str


class ProfitCalculateResponse(BaseModel):
    results: list[ProfitResultItem]
    trend_advice: TrendAdvice
    # TOKEN_SYSTEM_REMOVED — tokens_remaining removed from response
    current_market_price_per_kg: float = 0
    market_profit_per_kg: float = 0
    market_profit_total: float = 0


class TraderBidCreate(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]
    bid_price_per_kg: float = Field(gt=0)
    image_url: Optional[str] = None
    active_until: Optional[datetime] = None


class TraderBidUpdate(BaseModel):
    commodity: Optional[Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]] = None
    bid_price_per_kg: Optional[float] = Field(default=None, gt=0)
    active_until: Optional[datetime] = None


class TraderBidResponse(BaseModel):
    id: str
    trader_id: str
    commodity: str
    bid_price_per_kg: float
    image_url: Optional[str] = None
    active_until: Optional[datetime]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode='before')
    @classmethod
    def convert_uuids(cls, data):
        if hasattr(data, '__dict__'):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith('_')}
        if 'id' in data and not isinstance(data['id'], str):
            data['id'] = str(data['id'])
        if 'trader_id' in data and not isinstance(data['trader_id'], str):
            data['trader_id'] = str(data['trader_id'])
        if 'bid_price_per_kg' in data and hasattr(data['bid_price_per_kg'], '__float__'):
            data['bid_price_per_kg'] = float(data['bid_price_per_kg'])
        return data


class BidExpressionCreate(BaseModel):
    trader_bid_id: str
    yield_qty_kg: float = Field(gt=0)


class TraderLocationUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class BidExpressionResponse(BaseModel):
    id: str
    farmer_id: str
    farmer_name: str = ""
    trader_bid_id: str
    yield_qty_kg: float
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode='before')
    @classmethod
    def convert_uuids(cls, data):
        if hasattr(data, '__dict__'):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith('_')}
        for field in ("id", "farmer_id", "trader_bid_id"):
            if field in data and not isinstance(data[field], str):
                data[field] = str(data[field])
        if "yield_qty_kg" in data and hasattr(data["yield_qty_kg"], "__float__"):
            data["yield_qty_kg"] = float(data["yield_qty_kg"])
        return data


class CalendarEntryCreate(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]
    qty_kg: float = Field(gt=0)
    price_per_kg: float = Field(gt=0)
    trader_name: Optional[str] = None
    sale_date: date
    notes: Optional[str] = None


class CalendarEntryUpdate(BaseModel):
    commodity: Optional[Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]] = None
    qty_kg: Optional[float] = None
    price_per_kg: Optional[float] = None
    trader_name: Optional[str] = None
    sale_date: Optional[date] = None
    notes: Optional[str] = None


class CalendarEntryResponse(BaseModel):
    id: str
    farmer_id: str
    commodity: str
    qty_kg: float
    price_per_kg: float
    total_revenue: float
    trader_name: Optional[str]
    sale_date: date
    notes: Optional[str]

    model_config = ConfigDict(from_attributes=True)


class CalendarDashboardResponse(BaseModel):
    total_revenue_this_month: float
    total_revenue_this_year: float
    best_performing_spice: Optional[str]
    avg_price_realized: float
    avg_market_price: float
    monthly_revenue: list[dict]


# TOKEN_SYSTEM_REMOVED — PaymentWebhookResponse schema removed.


class NotificationResponse(BaseModel):
    id: str
    type: str
    title: str
    body: str
    metadata: dict
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NotificationPreferenceUpdate(BaseModel):
    push_enabled: Optional[bool] = None
    email_enabled: Optional[bool] = None
    sound_enabled: Optional[bool] = None
    quiet_hours_start: Optional[str] = None
    quiet_hours_end: Optional[str] = None
    per_type: Optional[dict] = None


class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    email: Optional[EmailStr] = None
    avatar_url: Optional[str] = None


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str


class ChangeUsernameRequest(BaseModel):
    new_name: str = Field(min_length=1, max_length=100)


class UserSettingsUpdate(BaseModel):
    preferred_commodities: Optional[list[str]] = None
    preferred_unit: Optional[str] = None
    preferred_payment_method: Optional[str] = None
    preferred_delivery_method: Optional[str] = None
    preferred_buying_area: Optional[str] = None
    preferred_quantity_range: Optional[str] = None
    preferred_quality_grade: Optional[str] = None
    theme: Optional[str] = None
    language: Optional[str] = None
    currency: Optional[str] = None


class PrivacySettingsUpdate(BaseModel):
    profile_discoverable: Optional[bool] = None
    show_approximate_location: Optional[bool] = None
    contact_permissions: Optional[str] = None


class TwoFactorSetupResponse(BaseModel):
    secret: str
    qr_uri: str
    backup_codes: list[str]


class TwoFactorVerifyRequest(BaseModel):
    code: str


class AccountDeactivationRequest(BaseModel):
    password: str
    reason: Optional[str] = None


class AccountDeletionRequest(BaseModel):
    password: str
    confirmation: str


class TraderProfileUpdate(BaseModel):
    store_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    zone: Optional[str] = Field(default=None, max_length=100)
    address: Optional[str] = Field(default=None, max_length=500)


class MessageResponse(BaseModel):
    id: str
    sender_id: str
    sender_name: str = ""
    sender_role: str = ""
    receiver_id: str
    expression_id: str
    content: str
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def convert_fields(cls, data):
        if hasattr(data, "__dict__"):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith("_")}
        for field in ("id", "sender_id", "receiver_id", "expression_id"):
            if field in data and not isinstance(data[field], str):
                data[field] = str(data[field])
        if "sender" in data and data["sender"]:
            sender = data["sender"]
            data["sender_name"] = sender.name or sender.email.split("@")[0]
            data["sender_role"] = sender.role
        return data


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class ConversationResponse(BaseModel):
    expression_id: str
    bid_id: str
    commodity: str
    other_user_id: str
    other_user_name: str
    other_user_role: str
    last_message: Optional[MessageResponse] = None
    unread_count: int = 0
    updated_at: Optional[datetime] = None
