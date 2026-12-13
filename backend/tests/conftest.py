"""Shared fixtures: an in-memory seeded database and a TestClient per test."""
from __future__ import annotations

import os
import re

# Never send real email or use real provider keys from a local .env during tests.
for key in ("SMTP_USER", "SMTP_PASSWORD", "BREVO_API_KEY", "MAIL_FROM", "TEAM_INBOX", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
            "FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET", "INSTAGRAM_CLIENT_ID", "INSTAGRAM_CLIENT_SECRET",
            "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "ADMIN_EMAILS"):
    os.environ[key] = ""
os.environ["SEED_DEMO_CONTENT"] = "true"
os.environ["DATABASE_URL"] = "sqlite://"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, select  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import emailer, ratelimit  # noqa: E402
from app.db import Base, get_db  # noqa: E402
from app.main import CLIENT_HEADER, create_app  # noqa: E402
from app.models import EmailOutbox, User  # noqa: E402
from app.seed import seed  # noqa: E402

PASSWORD = "trail-mix-42"


@pytest.fixture
def db_factory():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with factory() as session:
        seed(session)
    yield factory
    engine.dispose()


def _make_client(db_factory) -> TestClient:
    app = create_app(run_lifespan=False)

    def override():
        db = db_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    return TestClient(app, headers={CLIENT_HEADER: "web"})


@pytest.fixture
def client(db_factory, monkeypatch):
    ratelimit.reset()
    monkeypatch.setattr(emailer, "session_factory", db_factory)
    with _make_client(db_factory) as c:
        yield c


@pytest.fixture
def other_client(db_factory):
    """A second browser with its own cookie jar."""
    with _make_client(db_factory) as c:
        yield c


def register(client: TestClient, email: str = "hiker@example.com", name: str = "Test Hiker") -> dict:
    resp = client.post("/api/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert resp.status_code == 201, resp.text
    return resp.json()["user"]


def last_email(db_factory, to: str) -> EmailOutbox:
    with db_factory() as db:
        row = db.scalars(select(EmailOutbox).where(EmailOutbox.to == to).order_by(EmailOutbox.id.desc())).first()
    assert row is not None, f"no email to {to}"
    return row


def token_from(email: EmailOutbox) -> str:
    match = re.search(r"token=([\w-]+)", email.text)
    assert match, email.text
    return match.group(1)


def make_admin(db_factory, email: str) -> None:
    with db_factory() as db:
        user = db.scalar(select(User).where(User.email == email))
        user.role = "admin"
        db.commit()
