"""The signed-in hiker's own account: profile, email, password, links, bookings, wishlist."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import emailer
from ..db import get_db
from ..models import Booking, Departure, OAuthAccount, Review, Trail, User, Wishlist
from ..ratelimit import limit
from ..schemas import AccountUpdate, EmailIn, PasswordChangeIn
from ..security import current_user, hash_password, set_session, verify_password
from ..services import booking_out, review_outs, trail_cards, user_out
from .auth import queue_verification

router = APIRouter(prefix="/api/account", tags=["account"])


@router.patch("")
def update_account(body: AccountUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(user, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    return {"user": user_out(user)}


@router.post("/email", dependencies=[Depends(limit("change-email", 5, 300))])
def change_email(body: EmailIn, bg: BackgroundTasks, user: User = Depends(current_user), db: Session = Depends(get_db)):
    email = body.email.lower()
    if email == user.email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That's already your email.")
    if db.scalar(select(User).where(User.email == email, User.id != user.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Another account already uses this email.")
    user.email = email
    user.email_verified = False
    outbox_id = queue_verification(db, user)
    db.commit()
    bg.add_task(emailer.deliver, outbox_id)
    return {"user": user_out(user)}


@router.post("/password", dependencies=[Depends(limit("change-password", 5, 300))])
def change_password(body: PasswordChangeIn, response: Response, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    if user.password_hash and not verify_password(body.current_password or "", user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your current password is incorrect.")
    user.password_hash = hash_password(body.new_password)
    user.token_version += 1
    db.commit()
    set_session(response, user)  # keep this device signed in, sign out the rest
    return {"user": user_out(user)}


@router.delete("/providers/{provider}")
def unlink_provider(provider: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    account = db.scalar(select(OAuthAccount).where(OAuthAccount.user_id == user.id, OAuthAccount.provider == provider))
    if account is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That sign-in method isn't linked.")
    if user.password_hash is None and len(user.oauth_accounts) <= 1:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Set a password first so you can still sign in.")
    db.delete(account)
    db.commit()
    db.refresh(user)
    return {"user": user_out(user)}


@router.get("/bookings")
def my_bookings(user: User = Depends(current_user), db: Session = Depends(get_db)):
    bookings = db.scalars(
        select(Booking).where(Booking.user_id == user.id)
        .options(selectinload(Booking.departure).selectinload(Departure.trail).selectinload(Trail.region))
        .order_by(Booking.created_at.desc())
    ).all()
    return [booking_out(db, b) for b in bookings]


@router.get("/reviews")
def my_reviews(user: User = Depends(current_user), db: Session = Depends(get_db)):
    reviews = db.scalars(
        select(Review).where(Review.user_id == user.id)
        .options(selectinload(Review.user), selectinload(Review.trail))
        .order_by(Review.created_at.desc())
    ).all()
    return review_outs(db, list(reviews))


@router.get("/wishlist")
def my_wishlist(user: User = Depends(current_user), db: Session = Depends(get_db)):
    trails = db.scalars(
        select(Trail).join(Wishlist, Wishlist.trail_id == Trail.id).where(Wishlist.user_id == user.id)
        .options(selectinload(Trail.region)).order_by(Wishlist.created_at.desc())
    ).all()
    return trail_cards(db, list(trails))


def _trail_or_404(db: Session, slug: str) -> Trail:
    trail = db.scalar(select(Trail).where(Trail.slug == slug))
    if trail is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trail not found.")
    return trail


@router.put("/wishlist/{slug}")
def save_trail(slug: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    trail = _trail_or_404(db, slug)
    exists = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id, Wishlist.trail_id == trail.id))
    if exists is None:
        db.add(Wishlist(user_id=user.id, trail_id=trail.id))
        db.commit()
    return {"saved": True}


@router.delete("/wishlist/{slug}")
def unsave_trail(slug: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    trail = _trail_or_404(db, slug)
    row = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id, Wishlist.trail_id == trail.id))
    if row is not None:
        db.delete(row)
        db.commit()
    return {"saved": False}
