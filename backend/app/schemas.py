"""Request and response schemas."""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

PHONE_PATTERN = r"^\+?[0-9 ()-]{7,20}$"
Difficulty = Literal["easy", "moderate", "hard", "extreme"]


def check_strength(v: str) -> str:
    if v.isdigit() or v.isalpha():
        raise ValueError("Use letters and at least one number or symbol.")
    return v


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth / account ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    marketing_opt_in: bool = False

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Enter your name.")
        return v

    @field_validator("password")
    @classmethod
    def _strength(cls, v: str) -> str:
        return check_strength(v)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class EmailIn(BaseModel):
    email: EmailStr


class TokenIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)


class ResetIn(TokenIn):
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def _strength(cls, v: str) -> str:
        return check_strength(v)


class PasswordChangeIn(BaseModel):
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strength(cls, v: str) -> str:
        return check_strength(v)


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    marketing_opt_in: bool | None = None


class UserOut(BaseModel):
    id: int
    email: str | None
    email_verified: bool
    name: str
    avatar_url: str | None
    phone: str | None
    role: str
    marketing_opt_in: bool
    has_password: bool
    providers: list[str]
    created_at: datetime


class ProviderOut(BaseModel):
    name: str
    label: str
    enabled: bool
    gives_email: bool


# ---------- catalogue ----------
class RegionRef(Out):
    slug: str
    name: str


class RegionOut(Out):
    slug: str
    name: str
    country: str
    tagline: str
    description: str
    elevation_m: int
    elevation_note: str
    hero_media: str
    status: str
    trail_count: int = 0


class DepartureOut(BaseModel):
    id: int
    trail_slug: str
    trail_name: str
    region_name: str
    cover_media: str
    difficulty: str
    days: int
    start_date: date
    end_date: date
    price_bdt: int
    current_price_bdt: int
    early_bird_until: date | None
    early_bird_pct: int
    seats_total: int
    seats_left: int
    meeting_point: str
    leader: str
    status: str


class TrailCard(BaseModel):
    slug: str
    name: str
    summary: str
    difficulty: str
    distance_km: float
    elevation_gain_m: int
    days: int
    best_season: str
    cover_media: str
    featured: bool
    region: RegionRef
    rating: float | None
    review_count: int
    from_price_bdt: int | None
    next_departure: DepartureOut | None


class TrailDetail(TrailCard):
    description: str
    start_point: str
    highlights: list[str]
    itinerary: list[dict]
    gear: list[str]
    profile: list[int]
    gallery: list[str]
    departures: list[DepartureOut]
    rating_breakdown: dict[int, int]
    saved: bool = False


# ---------- bookings ----------
class BookingIn(BaseModel):
    departure_id: int
    seats: int = Field(ge=1, le=8)
    contact_name: str = Field(min_length=2, max_length=120)
    contact_phone: str = Field(pattern=PHONE_PATTERN)
    contact_email: EmailStr
    emergency_name: str = Field(min_length=2, max_length=120)
    emergency_phone: str = Field(pattern=PHONE_PATTERN)
    notes: str = Field(default="", max_length=1000)
    accept_terms: Literal[True]


class BookingOut(BaseModel):
    ref: str
    status: str
    seats: int
    unit_price_bdt: int
    total_bdt: int
    contact_name: str
    contact_phone: str
    contact_email: str
    emergency_name: str
    emergency_phone: str
    notes: str
    created_at: datetime
    can_cancel: bool
    departure: DepartureOut


class StatusIn(BaseModel):
    status: Literal["pending", "confirmed", "cancelled"]


# ---------- reviews ----------
class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: str = Field(min_length=3, max_length=120)
    body: str = Field(min_length=20, max_length=2000)


class ReviewOut(BaseModel):
    id: int
    rating: int
    title: str
    body: str
    created_at: datetime
    author: str
    author_avatar: str | None
    verified: bool
    is_sample: bool
    trail_slug: str
    trail_name: str


# ---------- media / stories ----------
class MediaOut(Out):
    key: str
    kind: str
    src: str
    src_small: str
    width: int
    height: int
    title: str
    caption: str
    region_slug: str
    theme: str


class StoryCard(Out):
    slug: str
    title: str
    happened_on: date
    region_slug: str
    summary: str
    cover_media: str
    hikers: int
    distance_km: float
    days: int
    is_sample: bool


class StoryOut(StoryCard):
    body: list[str]
    gallery: list[str]


# ---------- misc ----------
class WaitlistIn(BaseModel):
    email: EmailStr
    destination: Literal["nepal", "tibet", "mongolia", "europe", "newsletter"]


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    topic: Literal["Booking question", "Group or corporate trip", "Partnership", "Something else"]
    body: str = Field(min_length=10, max_length=3000)


class StatsOut(BaseModel):
    trails: int
    regions: int
    upcoming_departures: int
    seats_open: int
    hikers_booked: int
    average_rating: float | None


class DepartureCreate(BaseModel):
    trail_slug: str
    start_date: date
    price_bdt: int = Field(gt=0)
    seats_total: int = Field(gt=0, le=60)
    meeting_point: str = Field(min_length=3, max_length=160)
    leader: str = Field(min_length=2, max_length=80)
    early_bird_until: date | None = None
    early_bird_pct: int = Field(default=0, ge=0, le=50)
