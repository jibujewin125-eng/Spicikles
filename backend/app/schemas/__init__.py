import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    condecimal,
    model_validator,
)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str
    role: Literal["farmer", "trader"]
    name: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr = Field(max_length=254)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    requires_2fa: bool = False


class RefreshRequest(BaseModel):
    refresh_token: str


class UserResponse(BaseModel):
    id: str
    name: str | None = None
    email: str
    role: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LiveRateResponse(BaseModel):
    id: str
    commodity: str
    price_per_kg: float
    max_price_per_kg: float | None = None
    unit: str
    source: str | None
    is_indicative: bool
    scraped_at: datetime
    auction_date: date | None = None
    previous_price_per_kg: float | None = None
    change_percent: float | None = None
    stale: bool = False

    model_config = ConfigDict(from_attributes=True)


class HistoricalRateResponse(BaseModel):
    commodity: str
    price_per_kg: float
    date: datetime


class TraderResponse(BaseModel):
    id: str
    store_name: str
    verified: bool
    business_type: str | None = None
    distance_km: float | None = None
    zone: str | None = None
    commodity: str | None = None
    bid_price_per_kg: float | None = None
    active_until: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class TraderDetailPremium(BaseModel):
    id: str
    store_name: str
    verified: bool
    business_type: str | None = None
    address: str | None = None
    distance_km: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    zone: str | None = None
    current_bids: list[dict] = []

    model_config = ConfigDict(from_attributes=True)


class TraderBusinessTypeUpdate(BaseModel):
    business_type: Literal["exporter", "processor", "wholesaler", "retail_buyer"]


class ProfitAdvancedCosts(BaseModel):
    labour: float = Field(default=0, ge=0)
    drying: float = Field(default=0, ge=0)
    energy: float = Field(default=0, ge=0)
    transport: float = Field(default=0, ge=0)
    packaging: float = Field(default=0, ge=0)
    other: float = Field(default=0, ge=0)


class ProfitAnalyseRequest(BaseModel):
    spice: Literal[
        "cardamom", "black_pepper", "turmeric", "ginger", "nutmeg", "coriander", "other"
    ]
    raw_weight_kg: float = Field(gt=0)
    processed_weight_kg: float = Field(gt=0)
    raw_cost_per_kg: float = Field(ge=0)
    processing_cost: float = Field(ge=0)
    advanced_costs: ProfitAdvancedCosts | None = None
    selling_price_per_kg: float = Field(ge=0)
    # Farmer-entered expected yield range (estimates, never scientific
    # benchmarks). Both or neither — required for a yield rating.
    expected_min_yield: float | None = Field(default=None, gt=0, le=100)
    expected_max_yield: float | None = Field(default=None, gt=0, le=100)

    @model_validator(mode="after")
    def check_batch(self):
        if self.processed_weight_kg > self.raw_weight_kg:
            raise ValueError("Processed weight cannot exceed raw weight.")
        has_min = self.expected_min_yield is not None
        has_max = self.expected_max_yield is not None
        if has_min != has_max:
            raise ValueError(
                "Enter both minimum and maximum expected yield, or leave both empty."
            )
        if (
            has_min
            and has_max
            and self.expected_min_yield is not None
            and self.expected_max_yield is not None
            and self.expected_min_yield > self.expected_max_yield
        ):
            raise ValueError("Minimum expected yield cannot exceed the maximum.")
        return self


class ProfitCostLine(BaseModel):
    label: str
    amount: float


class ProfitScenario(BaseModel):
    label: str
    yield_percent: float
    selling_price_per_kg: float
    processing_cost: float
    revenue: float
    profit: float
    profit_margin: float


class ProfitOpportunity(BaseModel):
    lever: str
    gain: float
    text: str


class ProfitTakeaway(BaseModel):
    headline: str
    yield_line: str
    finance_line: str
    watch_line: str
    opportunity_line: str


class ProfitAnalyseResponse(BaseModel):
    id: str = ""
    spice: str = ""
    raw_weight_kg: float = 0
    processed_weight_kg: float = 0
    raw_cost_per_kg: float = 0
    processing_cost: float = 0
    selling_price_per_kg: float = 0
    expected_min_yield: float | None = None
    expected_max_yield: float | None = None
    ratio_x: float
    yield_percent: float
    yield_loss_percent: float
    raw_material_cost: float
    total_cost: float
    cost_breakdown: list[ProfitCostLine]
    revenue: float
    profit: float
    profit_margin: float
    effective_cost_per_kg: float
    profit_per_kg: float
    break_even_price: float
    break_even_gap_per_kg: float
    benchmark_provided: bool
    expected_midpoint: float | None = None
    deviation_from_benchmark: float | None = None
    yield_assessment: str
    financial_assessment: str
    overall_assessment: str
    scenarios: list[ProfitScenario]
    opportunity: ProfitOpportunity
    takeaway: ProfitTakeaway
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def convert_fields(cls, data):
        if hasattr(data, "__dict__"):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith("_")}
        if isinstance(data, dict):
            if "id" in data and not isinstance(data["id"], str):
                data["id"] = str(data["id"])
            for field in (
                "ratio_x",
                "yield_percent",
                "yield_loss_percent",
                "raw_material_cost",
                "total_cost",
                "revenue",
                "profit",
                "profit_margin",
                "effective_cost_per_kg",
                "break_even_price",
            ):
                if field in data and hasattr(data[field], "__float__"):
                    data[field] = float(data[field])
        return data


class ProfitHistoryItem(BaseModel):
    id: str
    spice: str
    raw_weight_kg: float
    processed_weight_kg: float
    ratio_x: float
    yield_percent: float
    total_cost: float
    revenue: float
    profit: float
    profit_margin: float
    break_even_price: float
    selling_price_per_kg: float
    yield_assessment: str
    financial_assessment: str
    overall_assessment: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def convert_fields(cls, data):
        if hasattr(data, "__dict__"):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith("_")}
        if isinstance(data, dict):
            for field in ("id",):
                if field in data and not isinstance(data[field], str):
                    data[field] = str(data[field])
            for field in (
                "raw_weight_kg",
                "processed_weight_kg",
                "ratio_x",
                "yield_percent",
                "total_cost",
                "revenue",
                "profit",
                "profit_margin",
                "break_even_price",
                "selling_price_per_kg",
            ):
                if field in data and hasattr(data[field], "__float__"):
                    data[field] = float(data[field])
        return data


class ProfitTrendsResponse(BaseModel):
    batch_count: int
    avg_yield_percent: float | None = None
    best_yield_percent: float | None = None
    worst_yield_percent: float | None = None
    avg_profit: float | None = None
    best_profit: float | None = None
    yield_delta_last5: float | None = None
    profit_delta_last5: float | None = None


class TraderBidCreate(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"]
    bid_price_per_kg: float = Field(gt=0)
    image_url: str | None = None
    active_until: datetime | None = None


class TraderBidUpdate(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"] | None = None
    bid_price_per_kg: float | None = Field(default=None, gt=0)
    active_until: datetime | None = None


class CloseBidDealRequest(BaseModel):
    """Close the deal behind a bid.

    The expression is the farmer the deal was made with - the bid is not
    simply retired, it is closed against somebody.
    """

    expression_id: str


class TraderBidResponse(BaseModel):
    # F-32: only the public reference leaves the server. The internal UUID
    # ``id`` and the owner ``trader_id`` are never serialized.
    public_id: str
    commodity: str
    bid_price_per_kg: float
    image_url: str | None = None
    active_until: datetime | None
    created_at: datetime
    # Which store took the photo — "supabase" (durable) or "local" (the
    # instance disk, which does not survive a deploy). Reported so a
    # deployment on the fallback tier is visible rather than silent.
    storage: str | None = None
    # The card-sized copy of the photo, written beside it.
    thumbnail_url: str | None = None
    # When the deal behind this bid was closed, and the farmer it was
    # made with. A closed bid has left the marketplace.
    closed_at: datetime | None = None
    closed_expression_id: uuid.UUID | None = None

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def convert_uuids(cls, data):
        if hasattr(data, "__dict__"):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith("_")}
        # Strip internal identifiers even if present on the ORM object.
        if isinstance(data, dict):
            data.pop("id", None)
            data.pop("trader_id", None)
        if "bid_price_per_kg" in data and hasattr(
            data["bid_price_per_kg"], "__float__"
        ):
            data["bid_price_per_kg"] = float(data["bid_price_per_kg"])
        return data


class BidExpressionCreate(BaseModel):
    trader_bid_id: str
    yield_qty_kg: float = Field(gt=0)


class TraderLocationUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class TraderCityLocationUpdate(BaseModel):
    """Manual city-level location: the trader types the place name; the server
    resolves it to canonical names + a coarse centroid. No client coordinates."""

    city_query: str = Field(min_length=2, max_length=160)
    landmark_note: str | None = Field(default=None, max_length=120)


class BidExpressionResponse(BaseModel):
    id: str
    farmer_id: str
    farmer_name: str = ""
    trader_bid_id: str
    # The bid's PUBLIC reference. A bid listing exposes only its public
    # reference (F-32), so without this the client cannot tell which listing
    # an expression belongs to — it can only see the internal UUID, which
    # never appears in a listing response.
    bid_public_id: str = ""
    yield_qty_kg: float
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def convert_uuids(cls, data):
        if hasattr(data, "__dict__"):
            data = {k: v for k, v in data.__dict__.items() if not k.startswith("_")}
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
    trader_name: str | None = None
    sale_date: date
    notes: str | None = None


class CalendarEntryUpdate(BaseModel):
    commodity: Literal["cardamom", "black_pepper", "nutmeg", "turmeric"] | None = None
    qty_kg: float | None = None
    price_per_kg: float | None = None
    trader_name: str | None = None
    sale_date: date | None = None
    notes: str | None = None


class CalendarEntryResponse(BaseModel):
    id: str
    farmer_id: str
    commodity: str
    qty_kg: float
    price_per_kg: float
    total_revenue: float
    trader_name: str | None
    sale_date: date
    notes: str | None

    model_config = ConfigDict(from_attributes=True)


class CalendarDashboardResponse(BaseModel):
    total_revenue_this_month: float
    total_revenue_this_year: float
    best_performing_spice: str | None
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
    push_enabled: bool | None = None
    email_enabled: bool | None = None
    sound_enabled: bool | None = None
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None
    per_type: dict | None = None


class UserProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    email: EmailStr | None = None
    avatar_url: str | None = None


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str


class ChangeUsernameRequest(BaseModel):
    new_name: str = Field(min_length=1, max_length=100)


class UserSettingsUpdate(BaseModel):
    preferred_commodities: list[str] | None = None
    preferred_unit: str | None = None
    preferred_payment_method: str | None = None
    preferred_delivery_method: str | None = None
    preferred_buying_area: str | None = None
    preferred_quantity_range: str | None = None
    preferred_quality_grade: str | None = None
    theme: str | None = None
    language: str | None = None
    currency: str | None = None


class PrivacySettingsUpdate(BaseModel):
    profile_discoverable: bool | None = None
    show_approximate_location: bool | None = None
    contact_permissions: str | None = None


class TwoFactorSetupResponse(BaseModel):
    secret: str
    qr_uri: str
    backup_codes: list[str]


class TwoFactorVerifyRequest(BaseModel):
    code: str


class TwoFactorLoginRequest(BaseModel):
    temp_token: str
    code: str


class RecoveryRequestSchema(BaseModel):
    email: str


class RecoveryVerifyRequest(BaseModel):
    email: str
    code: str


class AdminSendRecoveryRequest(BaseModel):
    user_email: str


class AccountDeactivationRequest(BaseModel):
    password: str
    reason: str | None = None


class AccountDeletionRequest(BaseModel):
    password: str
    confirmation: str


class TraderProfileUpdate(BaseModel):
    store_name: str | None = Field(default=None, min_length=1, max_length=255)
    zone: str | None = Field(default=None, max_length=100)
    address: str | None = Field(default=None, max_length=500)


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
        if data.get("sender"):
            sender = data["sender"]
            data["sender_name"] = sender.name or sender.email.split("@")[0]
            data["sender_role"] = sender.role
        return data


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    client_message_id: str | None = Field(default=None, max_length=64)


class OfferCreate(BaseModel):
    price_per_kg: condecimal(gt=0)
    quantity_kg: condecimal(gt=0)
    pickup_place: str = Field(min_length=2, max_length=200)
    note: str | None = Field(default=None, max_length=500)
    client_message_id: str | None = Field(default=None, max_length=64)


class OfferRespond(BaseModel):
    decision: Literal["accept", "counter"]
    counter_price_per_kg: condecimal(gt=0) | None = None

    @model_validator(mode="after")
    def counter_requires_price(self):
        if self.decision == "counter" and self.counter_price_per_kg is None:
            raise ValueError("counter_price_per_kg is required when countering")
        return self


class ConversationMemberResponse(BaseModel):
    user_id: str
    joined_at: datetime
    last_read_at: datetime | None = None
    last_read_message_id: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ConversationResponse(BaseModel):
    id: str
    user_one_id: str
    user_two_id: str
    created_at: datetime
    updated_at: datetime
    last_message_id: str | None = None
    members: list[ConversationMemberResponse] = []

    model_config = ConfigDict(from_attributes=True)


class ConversationCreate(BaseModel):
    recipient_id: str


class ConversationReadRequest(BaseModel):
    last_read_message_id: str
