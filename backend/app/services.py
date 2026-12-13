"""Query helpers shared by routers: seat counts, ratings and serializers."""
from __future__ import annotations

import secrets
from collections import defaultdict
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .models import Booking, Departure, Review, Trail, User
from .schemas import BookingOut, DepartureOut, RegionRef, ReviewOut, TrailCard, TrailDetail, UserOut

ACTIVE_BOOKING = ("pending", "confirmed")
REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CANCEL_CUTOFF_DAYS = 3


def today() -> date:
    return date.today()


def new_booking_ref() -> str:
    return "BH-" + "".join(secrets.choice(REF_ALPHABET) for _ in range(6))


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        email_verified=user.email_verified,
        name=user.name,
        avatar_url=user.avatar_url,
        phone=user.phone,
        role=user.role,
        marketing_opt_in=user.marketing_opt_in,
        has_password=user.password_hash is not None,
        providers=sorted(a.provider for a in user.oauth_accounts),
        created_at=user.created_at,
    )


def seats_booked(db: Session, departure_ids: list[int]) -> dict[int, int]:
    if not departure_ids:
        return {}
    rows = db.execute(
        select(Booking.departure_id, func.coalesce(func.sum(Booking.seats), 0))
        .where(Booking.departure_id.in_(departure_ids), Booking.status.in_(ACTIVE_BOOKING))
        .group_by(Booking.departure_id)
    ).all()
    return {dep_id: int(total) for dep_id, total in rows}


def current_price(dep: Departure, on: date | None = None) -> int:
    on = on or today()
    if dep.early_bird_until and dep.early_bird_pct and on <= dep.early_bird_until:
        return round(dep.price_bdt * (100 - dep.early_bird_pct) / 100)
    return dep.price_bdt


def departure_out(dep: Departure, booked: int) -> DepartureOut:
    trail = dep.trail
    return DepartureOut(
        id=dep.id,
        trail_slug=trail.slug,
        trail_name=trail.name,
        region_name=trail.region.name,
        cover_media=trail.cover_media,
        difficulty=trail.difficulty,
        days=trail.days,
        start_date=dep.start_date,
        end_date=dep.end_date,
        price_bdt=dep.price_bdt,
        current_price_bdt=current_price(dep),
        early_bird_until=dep.early_bird_until,
        early_bird_pct=dep.early_bird_pct,
        seats_total=dep.seats_total,
        seats_left=max(dep.seats_total - booked, 0),
        meeting_point=dep.meeting_point,
        leader=dep.leader,
        status=dep.status,
    )


def upcoming_departures_query():
    return (
        select(Departure)
        .where(Departure.start_date >= today(), Departure.status == "open")
        .options(selectinload(Departure.trail).selectinload(Trail.region))
        .order_by(Departure.start_date)
    )


def rating_stats(db: Session, trail_ids: list[int]) -> dict[int, tuple[float, int]]:
    if not trail_ids:
        return {}
    rows = db.execute(
        select(Review.trail_id, func.avg(Review.rating), func.count(Review.id))
        .where(Review.trail_id.in_(trail_ids))
        .group_by(Review.trail_id)
    ).all()
    return {tid: (round(float(avg), 1), int(cnt)) for tid, avg, cnt in rows}


def trail_cards(db: Session, trails: list[Trail]) -> list[TrailCard]:
    ids = [t.id for t in trails]
    ratings = rating_stats(db, ids)
    deps = db.scalars(upcoming_departures_query().where(Departure.trail_id.in_(ids))).all() if ids else []
    booked = seats_booked(db, [d.id for d in deps])
    by_trail: dict[int, list[Departure]] = defaultdict(list)
    for d in deps:
        by_trail[d.trail_id].append(d)

    cards = []
    for t in trails:
        upcoming = by_trail.get(t.id, [])
        open_deps = [d for d in upcoming if d.seats_total - booked.get(d.id, 0) > 0]
        nxt = open_deps[0] if open_deps else (upcoming[0] if upcoming else None)
        rating, count = ratings.get(t.id, (None, 0))
        cards.append(TrailCard(
            slug=t.slug, name=t.name, summary=t.summary, difficulty=t.difficulty,
            distance_km=t.distance_km, elevation_gain_m=t.elevation_gain_m, days=t.days,
            best_season=t.best_season, cover_media=t.cover_media, featured=t.featured,
            region=RegionRef.model_validate(t.region), rating=rating, review_count=count,
            from_price_bdt=min((current_price(d) for d in upcoming), default=None),
            next_departure=departure_out(nxt, booked.get(nxt.id, 0)) if nxt else None,
        ))
    return cards


def trail_detail(db: Session, trail: Trail, saved: bool) -> TrailDetail:
    card = trail_cards(db, [trail])[0]
    deps = db.scalars(upcoming_departures_query().where(Departure.trail_id == trail.id)).all()
    booked = seats_booked(db, [d.id for d in deps])
    breakdown = {star: 0 for star in range(5, 0, -1)}
    for rating, count in db.execute(
        select(Review.rating, func.count(Review.id)).where(Review.trail_id == trail.id).group_by(Review.rating)
    ).all():
        breakdown[int(rating)] = int(count)
    return TrailDetail(
        **card.model_dump(),
        description=trail.description, start_point=trail.start_point, highlights=trail.highlights,
        itinerary=trail.itinerary, gear=trail.gear, profile=trail.profile, gallery=trail.gallery,
        departures=[departure_out(d, booked.get(d.id, 0)) for d in deps],
        rating_breakdown=breakdown, saved=saved,
    )


def verified_reviewers(db: Session, pairs: list[tuple[int, int]]) -> set[tuple[int, int]]:
    """Return the (user_id, trail_id) pairs where the user has an active booking on that trail."""
    if not pairs:
        return set()
    user_ids = {u for u, _ in pairs}
    rows = db.execute(
        select(Booking.user_id, Departure.trail_id)
        .join(Departure, Booking.departure_id == Departure.id)
        .where(Booking.user_id.in_(user_ids), Booking.status.in_(ACTIVE_BOOKING))
    ).all()
    return {(u, t) for u, t in rows}


def review_outs(db: Session, reviews: list[Review]) -> list[ReviewOut]:
    verified = verified_reviewers(db, [(r.user_id, r.trail_id) for r in reviews])
    return [
        ReviewOut(
            id=r.id, rating=r.rating, title=r.title, body=r.body, created_at=r.created_at,
            author=r.user.name, author_avatar=r.user.avatar_url,
            verified=(r.user_id, r.trail_id) in verified, is_sample=r.is_sample,
            trail_slug=r.trail.slug, trail_name=r.trail.name,
        )
        for r in reviews
    ]


def booking_out(db: Session, booking: Booking) -> BookingOut:
    dep = booking.departure
    booked = seats_booked(db, [dep.id]).get(dep.id, 0)
    can_cancel = booking.status != "cancelled" and (dep.start_date - today()).days >= CANCEL_CUTOFF_DAYS
    return BookingOut(
        ref=booking.ref, status=booking.status, seats=booking.seats,
        unit_price_bdt=booking.unit_price_bdt, total_bdt=booking.total_bdt,
        contact_name=booking.contact_name, contact_phone=booking.contact_phone,
        contact_email=booking.contact_email, emergency_name=booking.emergency_name,
        emergency_phone=booking.emergency_phone, notes=booking.notes,
        created_at=booking.created_at, can_cancel=can_cancel,
        departure=departure_out(dep, booked),
    )


def booking_email_rows(booking: Booking) -> list[tuple[str, str]]:
    dep = booking.departure
    return [
        ("Reference", booking.ref),
        ("Trail", dep.trail.name),
        ("Dates", f"{dep.start_date:%d %b %Y} to {dep.end_date:%d %b %Y}"),
        ("Seats", str(booking.seats)),
        ("Total", f"BDT {booking.total_bdt:,}"),
        ("Meeting point", dep.meeting_point),
        ("Trip leader", dep.leader),
    ]
