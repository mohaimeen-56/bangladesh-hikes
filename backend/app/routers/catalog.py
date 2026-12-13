"""Public catalogue: regions, trails, departures, reviews, media and stories."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..models import Departure, MediaItem, Region, Review, Story, Trail, User, Wishlist
from ..schemas import Difficulty, MediaOut, RegionOut, ReviewIn, StoryCard, StoryOut
from ..security import current_user, current_user_optional
from ..services import (
    departure_out,
    review_outs,
    seats_booked,
    trail_cards,
    trail_detail,
    upcoming_departures_query,
)

router = APIRouter(prefix="/api", tags=["catalog"])

DIFFICULTY_ORDER = {"easy": 0, "moderate": 1, "hard": 2, "extreme": 3}


@router.get("/regions", response_model=list[RegionOut])
def regions(db: Session = Depends(get_db)):
    counts = dict(db.execute(select(Trail.region_id, func.count(Trail.id)).group_by(Trail.region_id)).all())
    rows = db.scalars(select(Region).order_by(Region.sort_order)).all()
    return [RegionOut.model_validate(r).model_copy(update={"trail_count": counts.get(r.id, 0)}) for r in rows]


@router.get("/trails")
def list_trails(
    db: Session = Depends(get_db),
    region: str | None = None,
    difficulty: Difficulty | None = None,
    q: str | None = Query(default=None, max_length=80),
    max_days: int | None = Query(default=None, ge=1, le=30),
    sort: str = Query(default="featured", pattern="^(featured|price|days|difficulty|rating)$"),
):
    stmt = select(Trail).join(Region).options(selectinload(Trail.region))
    if region:
        stmt = stmt.where(Region.slug == region)
    if difficulty:
        stmt = stmt.where(Trail.difficulty == difficulty)
    if max_days:
        stmt = stmt.where(Trail.days <= max_days)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Trail.name.ilike(like), Trail.summary.ilike(like), Region.name.ilike(like)))
    cards = trail_cards(db, list(db.scalars(stmt).all()))
    keys = {
        "featured": lambda c: (not c.featured, c.region.slug, c.name),
        "price": lambda c: (c.from_price_bdt is None, c.from_price_bdt or 0),
        "days": lambda c: (c.days, c.name),
        "difficulty": lambda c: (DIFFICULTY_ORDER[c.difficulty], c.name),
        "rating": lambda c: (-(c.rating or 0), c.name),
    }
    return sorted(cards, key=keys[sort])


@router.get("/trails/{slug}")
def get_trail(slug: str, db: Session = Depends(get_db), user: User | None = Depends(current_user_optional)):
    trail = db.scalar(select(Trail).where(Trail.slug == slug).options(selectinload(Trail.region)))
    if trail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trail not found.")
    saved = bool(user and db.scalar(select(Wishlist.id).where(Wishlist.user_id == user.id, Wishlist.trail_id == trail.id)))
    return trail_detail(db, trail, saved)


def _review_query():
    return select(Review).options(selectinload(Review.user), selectinload(Review.trail)).order_by(Review.created_at.desc())


@router.get("/trails/{slug}/reviews")
def trail_reviews(slug: str, db: Session = Depends(get_db)):
    trail = db.scalar(select(Trail).where(Trail.slug == slug))
    if trail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trail not found.")
    return review_outs(db, list(db.scalars(_review_query().where(Review.trail_id == trail.id)).all()))


@router.post("/trails/{slug}/reviews", status_code=201)
def write_review(slug: str, body: ReviewIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    trail = db.scalar(select(Trail).where(Trail.slug == slug))
    if trail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trail not found.")
    review = db.scalar(select(Review).where(Review.user_id == user.id, Review.trail_id == trail.id))
    if review is None:
        review = Review(user_id=user.id, trail_id=trail.id, rating=body.rating, title=body.title.strip(),
                        body=body.body.strip())
        db.add(review)
    else:  # one review per hiker per trail; writing again updates it
        review.rating, review.title, review.body = body.rating, body.title.strip(), body.body.strip()
    db.commit()
    db.refresh(review)
    return review_outs(db, [review])[0]


@router.get("/reviews")
def all_reviews(db: Session = Depends(get_db), limit: int = Query(default=30, ge=1, le=100),
                min_rating: int = Query(default=1, ge=1, le=5)):
    rows = db.scalars(_review_query().where(Review.rating >= min_rating).limit(limit)).all()
    return review_outs(db, list(rows))


@router.get("/departures")
def departures(db: Session = Depends(get_db), region: str | None = None,
               month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$")):
    stmt = upcoming_departures_query()
    if region:
        stmt = stmt.join(Trail, Departure.trail_id == Trail.id).join(Region).where(Region.slug == region)
    if month:
        year, mon = (int(x) for x in month.split("-"))
        start = date(year, mon, 1)
        end = date(year + (mon == 12), mon % 12 + 1, 1)
        stmt = stmt.where(Departure.start_date >= start, Departure.start_date < end)
    deps = db.scalars(stmt).all()
    booked = seats_booked(db, [d.id for d in deps])
    return [departure_out(d, booked.get(d.id, 0)) for d in deps]


@router.get("/departures/next")
def next_departure(db: Session = Depends(get_db)):
    deps = db.scalars(upcoming_departures_query().limit(10)).all()
    booked = seats_booked(db, [d.id for d in deps])
    for d in deps:
        if d.seats_total - booked.get(d.id, 0) > 0:
            return departure_out(d, booked.get(d.id, 0))
    return None


@router.get("/media", response_model=list[MediaOut])
def media(db: Session = Depends(get_db), region: str | None = None, kind: str | None = None,
          theme: str | None = None):
    stmt = select(MediaItem).order_by(MediaItem.sort_order)
    if region:
        stmt = stmt.where(MediaItem.region_slug == region)
    if kind:
        stmt = stmt.where(MediaItem.kind == kind)
    if theme:
        stmt = stmt.where(MediaItem.theme == theme)
    return db.scalars(stmt).all()


@router.get("/stories", response_model=list[StoryCard])
def stories(db: Session = Depends(get_db)):
    return db.scalars(select(Story).order_by(Story.happened_on.desc())).all()


@router.get("/stories/{slug}", response_model=StoryOut)
def story(slug: str, db: Session = Depends(get_db)):
    row = db.scalar(select(Story).where(Story.slug == slug))
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Story not found.")
    return row
