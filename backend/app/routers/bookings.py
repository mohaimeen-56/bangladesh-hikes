"""Trail bookings: reserve seats on a departure, view a ticket, cancel."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import emailer
from ..config import get_settings
from ..db import get_db
from ..models import Booking, Departure, Trail, User
from ..ratelimit import limit
from ..schemas import BookingIn
from ..security import current_user
from ..services import booking_email_rows, booking_out, current_price, new_booking_ref, seats_booked, today

router = APIRouter(prefix="/api/bookings", tags=["bookings"])

MAX_REF_ATTEMPTS = 5
MAX_PENDING_PER_USER = 3


def _load(db: Session, ref: str) -> Booking | None:
    return db.scalar(
        select(Booking).where(Booking.ref == ref)
        .options(selectinload(Booking.departure).selectinload(Departure.trail).selectinload(Trail.region))
    )


def _ticket_link(ref: str) -> str:
    return f"{get_settings().frontend_url}/bookings/{ref}"


def _unused_ref(db: Session) -> str:
    for _ in range(MAX_REF_ATTEMPTS):
        ref = new_booking_ref()
        if db.scalar(select(Booking.id).where(Booking.ref == ref)) is None:
            return ref
    raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Couldn't create a booking reference. Try again.")


def ensure_seats(db: Session, dep: Departure, seats: int) -> None:
    left = dep.seats_total - seats_booked(db, [dep.id]).get(dep.id, 0)
    if seats > left:
        msg = "This departure is full." if left <= 0 else f"Only {left} seat{'s' if left != 1 else ''} left on this departure."
        raise HTTPException(status.HTTP_409_CONFLICT, msg)


def ticket_recipient(booking: Booking, user: User) -> str:
    """Tickets go to the account's confirmed email, so the form can't be used to mail strangers."""
    return user.email if user.email and user.email_verified else booking.contact_email


@router.post("", status_code=201, dependencies=[Depends(limit("booking", 10, 60))])
def create_booking(body: BookingIn, bg: BackgroundTasks, user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    # Lock the departure row (Postgres) so two people can't take the last seats at once.
    dep = db.scalar(select(Departure).where(Departure.id == body.departure_id).with_for_update())
    if dep is None or dep.status != "open":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This departure isn't open for booking.")
    if dep.start_date <= today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This departure has already left.")
    pending = db.scalar(select(func.count(Booking.id)).where(Booking.user_id == user.id, Booking.status == "pending"))
    if pending >= MAX_PENDING_PER_USER:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"You have {pending} bookings waiting for confirmation. Wait for those, or cancel one, before holding more seats.")
    ensure_seats(db, dep, body.seats)

    unit = current_price(dep)
    booking = Booking(
        ref=_unused_ref(db), user_id=user.id, departure_id=dep.id, seats=body.seats,
        contact_name=body.contact_name.strip(), contact_phone=body.contact_phone.strip(),
        contact_email=body.contact_email.lower(), emergency_name=body.emergency_name.strip(),
        emergency_phone=body.emergency_phone.strip(), notes=body.notes.strip(),
        unit_price_bdt=unit, total_bdt=unit * body.seats, status="pending",
    )
    db.add(booking)
    try:
        db.flush()
    except IntegrityError as exc:  # a reference collision slipped through; nothing was saved
        db.rollback()
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Couldn't create a booking reference. Try again.") from exc

    booking = _load(db, booking.ref)
    rows = booking_email_rows(booking)
    ids = [emailer.queue(db, ticket_recipient(booking, user), "booking_received",
                         {"name": booking.contact_name, "ref": booking.ref, "trail": dep.trail.name,
                          "rows": rows, "link": _ticket_link(booking.ref)})]
    team = get_settings().team_inbox
    if team:
        ids.append(emailer.queue(db, team, "team_booking", {
            "ref": booking.ref, "trail": dep.trail.name, "seats": booking.seats,
            "contact": f"{booking.contact_name} ({booking.contact_phone})", "rows": rows}))
    db.commit()
    for outbox_id in ids:
        bg.add_task(emailer.deliver, outbox_id)
    return booking_out(db, booking)


def _owned(db: Session, ref: str, user: User) -> Booking:
    booking = _load(db, ref.upper())
    if booking is None or (booking.user_id != user.id and user.role != "admin"):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Booking not found.")
    return booking


@router.get("/{ref}")
def get_booking(ref: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return booking_out(db, _owned(db, ref, user))


@router.post("/{ref}/cancel")
def cancel_booking(ref: str, bg: BackgroundTasks, user: User = Depends(current_user), db: Session = Depends(get_db)):
    booking = _owned(db, ref, user)
    if not booking_out(db, booking).can_cancel:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "This booking can't be cancelled online. Call us and we'll sort it out.")
    booking.status = "cancelled"
    outbox_id = emailer.queue(db, ticket_recipient(booking, booking.user), "booking_status", {
        "name": booking.contact_name, "ref": booking.ref, "trail": booking.departure.trail.name,
        "status": "cancelled", "rows": booking_email_rows(booking), "link": _ticket_link(booking.ref)})
    db.commit()
    bg.add_task(emailer.deliver, outbox_id)
    return booking_out(db, booking)
