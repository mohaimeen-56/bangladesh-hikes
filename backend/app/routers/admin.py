"""Team dashboard endpoints (admin role only)."""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import emailer
from ..config import get_settings
from ..db import get_db
from ..models import Booking, ContactMessage, Departure, Trail, User, WaitlistSignup
from ..schemas import DepartureCreate, StatusIn
from ..security import require_admin
from ..services import booking_email_rows, booking_out, departure_out, seats_booked, today
from .bookings import ensure_seats, ticket_recipient

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/summary")
def summary(db: Session = Depends(get_db)):
    count = lambda stmt: int(db.scalar(stmt) or 0)  # noqa: E731
    return {
        "hikers": count(select(func.count(User.id))),
        "bookings_pending": count(select(func.count(Booking.id)).where(Booking.status == "pending")),
        "bookings_confirmed": count(select(func.count(Booking.id)).where(Booking.status == "confirmed")),
        "revenue_confirmed_bdt": count(select(func.sum(Booking.total_bdt)).where(Booking.status == "confirmed")),
        "waitlist": count(select(func.count(WaitlistSignup.id))),
        "messages": count(select(func.count(ContactMessage.id))),
    }


@router.get("/bookings")
def bookings(db: Session = Depends(get_db), status_filter: str | None = Query(default=None, alias="status")):
    stmt = (select(Booking)
            .options(selectinload(Booking.departure).selectinload(Departure.trail).selectinload(Trail.region))
            .order_by(Booking.created_at.desc()))
    if status_filter:
        stmt = stmt.where(Booking.status == status_filter)
    return [booking_out(db, b) for b in db.scalars(stmt).all()]


@router.post("/bookings/{ref}/status")
def set_status(ref: str, body: StatusIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    booking = db.scalar(select(Booking).where(Booking.ref == ref.upper())
                        .options(selectinload(Booking.departure).selectinload(Departure.trail)))
    if booking is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Booking not found.")
    if booking.status == body.status:
        return booking_out(db, booking)
    if booking.status == "cancelled":  # reactivating takes seats again, so they must still be free
        ensure_seats(db, booking.departure, booking.seats)
    booking.status = body.status
    outbox_id = None
    if body.status in ("confirmed", "cancelled"):
        outbox_id = emailer.queue(db, ticket_recipient(booking, booking.user), "booking_status", {
            "name": booking.contact_name, "ref": booking.ref, "trail": booking.departure.trail.name,
            "status": body.status, "rows": booking_email_rows(booking),
            "link": f"{get_settings().frontend_url}/bookings/{booking.ref}"})
    db.commit()
    if outbox_id:
        bg.add_task(emailer.deliver, outbox_id)
    return booking_out(db, booking)


@router.post("/departures", status_code=201)
def create_departure(body: DepartureCreate, db: Session = Depends(get_db)):
    trail = db.scalar(select(Trail).where(Trail.slug == body.trail_slug).options(selectinload(Trail.region)))
    if trail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trail not found.")
    if body.start_date <= today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Pick a start date in the future.")
    dep = Departure(trail=trail, start_date=body.start_date,
                    end_date=body.start_date + timedelta(days=trail.days - 1), price_bdt=body.price_bdt,
                    seats_total=body.seats_total, meeting_point=body.meeting_point, leader=body.leader,
                    early_bird_until=body.early_bird_until, early_bird_pct=body.early_bird_pct)
    db.add(dep)
    db.commit()
    return departure_out(dep, seats_booked(db, [dep.id]).get(dep.id, 0))


@router.get("/messages")
def messages(db: Session = Depends(get_db)):
    rows = db.scalars(select(ContactMessage).order_by(ContactMessage.created_at.desc()).limit(100)).all()
    return [{"id": m.id, "name": m.name, "email": m.email, "topic": m.topic, "body": m.body,
             "created_at": m.created_at} for m in rows]
