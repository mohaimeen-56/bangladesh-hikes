"""Site-wide endpoints: health, live stats, waitlist, contact form."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import emailer
from ..config import get_settings
from ..db import get_db
from ..models import Booking, ContactMessage, Region, Review, Trail, WaitlistSignup
from ..ratelimit import limit
from ..schemas import ContactIn, StatsOut, WaitlistIn
from ..services import ACTIVE_BOOKING, seats_booked, upcoming_departures_query

router = APIRouter(prefix="/api", tags=["site"])

DESTINATION_NAMES = {"nepal": "Nepal", "tibet": "Tibet", "mongolia": "Mongolia", "europe": "Europe",
                     "newsletter": "Bangladesh Hikes newsletter"}


@router.get("/health")
def health():
    return {"ok": True}


@router.get("/stats", response_model=StatsOut)
def stats(db: Session = Depends(get_db)):
    deps = db.scalars(upcoming_departures_query()).all()
    booked = seats_booked(db, [d.id for d in deps])
    avg = db.scalar(select(func.avg(Review.rating)))
    return StatsOut(
        trails=int(db.scalar(select(func.count(Trail.id))) or 0),
        regions=int(db.scalar(select(func.count(Region.id)).where(Region.status == "open")) or 0),
        upcoming_departures=len(deps),
        seats_open=sum(max(d.seats_total - booked.get(d.id, 0), 0) for d in deps),
        hikers_booked=int(db.scalar(select(func.sum(Booking.seats)).where(Booking.status.in_(ACTIVE_BOOKING))) or 0),
        average_rating=round(float(avg), 1) if avg is not None else None,
    )


@router.post("/waitlist", dependencies=[Depends(limit("waitlist", 10, 300))])
def join_waitlist(body: WaitlistIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    email = body.email.lower()
    exists = db.scalar(select(WaitlistSignup).where(WaitlistSignup.email == email,
                                                    WaitlistSignup.destination == body.destination))
    if exists is None:
        db.add(WaitlistSignup(email=email, destination=body.destination))
        outbox_id = emailer.queue(db, email, "waitlist", {"destination": DESTINATION_NAMES[body.destination]})
        db.commit()
        bg.add_task(emailer.deliver, outbox_id)
    return {"ok": True, "already": exists is not None}


@router.post("/contact", status_code=201, dependencies=[Depends(limit("contact", 5, 300))])
def contact(body: ContactIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    db.add(ContactMessage(name=body.name.strip(), email=body.email.lower(), topic=body.topic, body=body.body.strip()))
    outbox_id = None
    team = get_settings().team_inbox
    if team:
        outbox_id = emailer.queue(db, team, "contact", {"name": body.name, "email": body.email,
                                                        "topic": body.topic, "body": body.body})
    db.commit()
    if outbox_id:
        bg.add_task(emailer.deliver, outbox_id)
    return {"ok": True}
