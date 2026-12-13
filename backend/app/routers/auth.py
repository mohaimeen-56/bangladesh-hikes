"""Email/password auth, email verification, password reset and social sign-in."""
from __future__ import annotations

import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import emailer, ratelimit
from ..config import get_settings
from ..db import get_db
from ..models import EmailToken, OAuthAccount, User
from ..oauth import PROVIDERS, OAuthError, Profile
from ..ratelimit import limit
from ..schemas import EmailIn, LoginIn, ProviderOut, RegisterIn, ResetIn, TokenIn
from ..security import (
    OAUTH_COOKIE,
    clear_session,
    current_user,
    current_user_optional,
    hash_password,
    hash_token,
    safe_next,
    set_session,
    sign,
    unsign,
    verify_password,
)
from ..services import user_out

router = APIRouter(prefix="/api/auth", tags=["auth"])

VERIFY_MINUTES = 48 * 60
RESET_MINUTES = 60
OAUTH_STATE_MINUTES = 10
ACCOUNT_LOGIN_ATTEMPTS = 8
ACCOUNT_LOGIN_WINDOW = 15 * 60
DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def issue_token(db: Session, user: User, purpose: str, minutes: int) -> str:
    """Create a single-use token; any older unused token for the same purpose stops working."""
    db.execute(
        update(EmailToken)
        .where(EmailToken.user_id == user.id, EmailToken.purpose == purpose, EmailToken.used_at.is_(None))
        .values(used_at=_now())
    )
    raw = secrets.token_urlsafe(32)
    db.add(EmailToken(user_id=user.id, purpose=purpose, token_hash=hash_token(raw),
                      expires_at=_now() + timedelta(minutes=minutes)))
    return raw


def consume_token(db: Session, raw: str, purpose: str) -> User:
    token = db.scalar(select(EmailToken).where(EmailToken.token_hash == hash_token(raw), EmailToken.purpose == purpose))
    if token is None or token.used_at is not None or _aware(token.expires_at) < _now():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This link has expired or was already used. Request a new one.")
    token.used_at = _now()
    return db.get(User, token.user_id)


def queue_verification(db: Session, user: User) -> int:
    raw = issue_token(db, user, "verify", VERIFY_MINUTES)
    link = f"{get_settings().frontend_url}/verify-email?token={raw}"
    return emailer.queue(db, user.email, "verify", {"name": user.name, "link": link})


def evict_unproven_access(user: User) -> None:
    """Someone just proved they own this account's email, which was never confirmed.

    Whoever set the password or linked other sign-ins may have registered the
    address before its owner (pre-account hijacking), so drop that access and
    end every existing session.
    """
    user.password_hash = None
    user.oauth_accounts.clear()
    user.token_version += 1


def _role_for(email: str | None, verified: bool) -> str:
    return "admin" if email and verified and email.lower() in get_settings().admin_email_set else "hiker"


@router.get("/providers", response_model=list[ProviderOut])
def providers() -> list[ProviderOut]:
    settings = get_settings()
    return [
        ProviderOut(name=p.name, label=p.label, enabled=p.enabled(settings), gives_email=p.name in ("google", "facebook"))
        for p in PROVIDERS.values()
    ]


@router.post("/register", status_code=201, dependencies=[Depends(limit("register", 5, 60))])
def register(body: RegisterIn, response: Response, bg: BackgroundTasks, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists. Sign in instead.")
    user = User(email=email, name=body.name, password_hash=hash_password(body.password),
                marketing_opt_in=body.marketing_opt_in, role="hiker")
    db.add(user)
    db.flush()
    outbox_id = queue_verification(db, user)
    db.commit()
    bg.add_task(emailer.deliver, outbox_id)
    set_session(response, user)
    return {"user": user_out(user)}


@router.post("/login", dependencies=[Depends(limit("login", 10, 60))])
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    email = body.email.lower()
    ratelimit.check(f"login-account:{email}", ACCOUNT_LOGIN_ATTEMPTS, ACCOUNT_LOGIN_WINDOW)
    user = db.scalar(select(User).where(User.email == email))
    # Hash even for unknown emails so response time doesn't reveal which accounts exist.
    stored = user.password_hash if user and user.password_hash else DUMMY_HASH
    if not verify_password(body.password, stored) or user is None or user.password_hash is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    set_session(response, user)
    return {"user": user_out(user)}


@router.post("/logout")
def logout(response: Response):
    clear_session(response)
    return {"ok": True}


@router.post("/logout-all")
def logout_all(response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.token_version += 1
    db.commit()
    clear_session(response)
    return {"ok": True}


@router.get("/me")
def me(user: User | None = Depends(current_user_optional)):
    return {"user": user_out(user) if user else None}


@router.post("/verify-email")
def verify_email(body: TokenIn, current: User = Depends(current_user), db: Session = Depends(get_db)):
    # Must be signed in as the account that asked: otherwise a stranger could register
    # someone's address and get its owner to "confirm" an account the stranger controls.
    token = db.scalar(select(EmailToken).where(EmailToken.token_hash == hash_token(body.token)))
    if token is not None and token.user_id != current.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Sign in as the account that asked for this link, then open it again.")
    user = consume_token(db, body.token, "verify")
    user.email_verified = True
    if user.role != "admin":
        user.role = _role_for(user.email, True)
    db.commit()
    return {"user": user_out(user)}


@router.post("/resend-verification", dependencies=[Depends(limit("resend", 3, 300))])
def resend_verification(bg: BackgroundTasks, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Add an email address to your account first.")
    if user.email_verified:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This email is already confirmed.")
    outbox_id = queue_verification(db, user)
    db.commit()
    bg.add_task(emailer.deliver, outbox_id)
    return {"ok": True}


@router.post("/forgot-password", dependencies=[Depends(limit("forgot", 5, 300))])
def forgot_password(body: EmailIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is not None:
        raw = issue_token(db, user, "reset", RESET_MINUTES)
        link = f"{get_settings().frontend_url}/reset-password?token={raw}"
        outbox_id = emailer.queue(db, user.email, "reset", {"name": user.name, "link": link})
        db.commit()
        bg.add_task(emailer.deliver, outbox_id)
    # Same answer either way, so the form can't be used to discover accounts.
    return {"ok": True}


@router.post("/reset-password", dependencies=[Depends(limit("reset", 10, 300))])
def reset_password(body: ResetIn, response: Response, db: Session = Depends(get_db)):
    user = consume_token(db, body.token, "reset")
    if not user.email_verified:
        evict_unproven_access(user)
    user.password_hash = hash_password(body.password)
    user.email_verified = True  # they proved they own the inbox
    user.token_version += 1  # sign out every other session
    db.commit()
    set_session(response, user)
    return {"user": user_out(user)}


# ---------------- social sign-in ----------------
class AccountConflict(Exception):
    def __init__(self, reason: str):
        self.reason = reason


def resolve_social_user(db: Session, profile: Profile, current: User | None) -> User:
    account = db.scalar(select(OAuthAccount).where(
        OAuthAccount.provider == profile.provider, OAuthAccount.provider_user_id == profile.provider_user_id))
    if account is not None:
        if current is not None and account.user_id != current.id:
            raise AccountConflict("linked_elsewhere")
        user = account.user
        if not user.avatar_url and profile.avatar_url:
            user.avatar_url = profile.avatar_url
        return user

    def link(user: User) -> User:
        db.add(OAuthAccount(user=user, provider=profile.provider, provider_user_id=profile.provider_user_id,
                            username=profile.username))
        if not user.avatar_url and profile.avatar_url:
            user.avatar_url = profile.avatar_url
        return user

    if current is not None:
        return link(current)

    email = profile.email.lower() if profile.email else None
    if email:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            if not profile.email_verified:
                raise AccountConflict("email_in_use")
            if not existing.email_verified:
                evict_unproven_access(existing)
            existing.email_verified = True
            return link(existing)

    user = User(email=email, email_verified=bool(email and profile.email_verified), name=profile.name[:120],
                avatar_url=profile.avatar_url, role=_role_for(email, profile.email_verified))
    db.add(user)
    db.flush()
    return link(user)


def _signin_redirect(reason: str, provider: str) -> RedirectResponse:
    url = f"{get_settings().frontend_url}/signin?error={reason}&provider={provider}"
    resp = RedirectResponse(url, status_code=302)
    resp.delete_cookie(OAUTH_COOKIE, path="/api/auth/oauth")
    return resp


@router.get("/oauth/{provider}/start", dependencies=[Depends(limit("oauth", 20, 60))])
def oauth_start(provider: str, next: str | None = None):
    settings = get_settings()
    p = PROVIDERS.get(provider)
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown sign-in provider.")
    if not p.enabled(settings):
        return _signin_redirect("not_configured", provider)
    state = secrets.token_urlsafe(24)
    resp = RedirectResponse(p.authorize(settings, state), status_code=302)
    resp.set_cookie(
        OAUTH_COOKIE,
        sign({"typ": "oauth", "state": state, "p": provider, "next": safe_next(next)}, OAUTH_STATE_MINUTES),
        max_age=OAUTH_STATE_MINUTES * 60, httponly=True, secure=settings.cookie_secure,
        samesite="lax", path="/api/auth/oauth",
    )
    return resp


@router.get("/oauth/{provider}/callback")
def oauth_callback(provider: str, request: Request, code: str | None = None, state: str | None = None,
                   error: str | None = None, db: Session = Depends(get_db)):
    p = PROVIDERS.get(provider)
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown sign-in provider.")
    data = unsign(request.cookies.get(OAUTH_COOKIE, ""))
    if (not data or data.get("typ") != "oauth" or data.get("p") != provider or not state
            or not hmac.compare_digest(state, data.get("state", ""))):
        return _signin_redirect("state", provider)
    if error or not code:
        return _signin_redirect("cancelled", provider)
    try:
        profile = p.exchange(code)
    except OAuthError:
        return _signin_redirect("provider", provider)

    try:
        user = resolve_social_user(db, profile, current_user_optional(request, db))
    except AccountConflict as conflict:
        db.rollback()
        return _signin_redirect(conflict.reason, provider)
    db.commit()

    next_path = safe_next(data.get("next"))
    sep = "&" if "?" in next_path else "?"
    resp = RedirectResponse(f"{get_settings().frontend_url}{next_path}{sep}signed_in={provider}", status_code=302)
    resp.delete_cookie(OAUTH_COOKIE, path="/api/auth/oauth")
    set_session(resp, user)
    return resp
