from urllib.parse import parse_qs, urlparse

import pytest

from app.config import get_settings
from app.oauth import Profile, Provider
from conftest import PASSWORD, last_email, register, token_from


@pytest.fixture
def google_on(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "test-google-id")
    monkeypatch.setattr(settings, "google_client_secret", "test-google-secret")


@pytest.fixture
def all_on(monkeypatch, google_on):
    settings = get_settings()
    for name in ("facebook_client_id", "facebook_client_secret", "tiktok_client_key", "tiktok_client_secret"):
        monkeypatch.setattr(settings, name, "x")


def fake_profile(monkeypatch, profile: Profile):
    monkeypatch.setattr(Provider, "exchange", lambda self, code: profile)


def start(client, provider: str, next_path: str = "/account") -> str:
    resp = client.get(f"/api/auth/oauth/{provider}/start", params={"next": next_path}, follow_redirects=False)
    assert resp.status_code == 302
    return parse_qs(urlparse(resp.headers["location"]).query).get("state", [""])[0]


def callback(client, provider: str, state: str):
    return client.get(f"/api/auth/oauth/{provider}/callback", params={"code": "abc", "state": state},
                      follow_redirects=False)


def test_providers_are_disabled_without_keys(client):
    providers = {p["name"]: p for p in client.get("/api/auth/providers").json()}
    assert set(providers) == {"google", "facebook", "instagram", "tiktok"}
    assert not any(p["enabled"] for p in providers.values())


def test_start_unconfigured_redirects_back_with_error(client):
    resp = client.get("/api/auth/oauth/tiktok/start", follow_redirects=False)
    assert resp.status_code == 302
    assert "error=not_configured" in resp.headers["location"]


def test_start_redirects_to_google_with_state(client, google_on):
    resp = client.get("/api/auth/oauth/google/start", follow_redirects=False)
    location = urlparse(resp.headers["location"])
    assert location.netloc == "accounts.google.com"
    query = parse_qs(location.query)
    assert query["client_id"] == ["test-google-id"]
    assert query["redirect_uri"][0].endswith("/api/auth/oauth/google/callback")
    assert query["state"][0]


def test_callback_rejects_wrong_state(client, google_on, monkeypatch):
    fake_profile(monkeypatch, Profile("google", "g-1", "Ana", "ana@example.com", True))
    start(client, "google")
    resp = callback(client, "google", "forged-state")
    assert "error=state" in resp.headers["location"]


def test_google_sign_up_creates_verified_account(client, google_on, monkeypatch):
    fake_profile(monkeypatch, Profile("google", "g-1", "Ana Rahman", "Ana@Example.com", True, "https://pic"))
    state = start(client, "google", "/trails/keokradong-summit")
    resp = callback(client, "google", state)
    assert resp.headers["location"].endswith("/trails/keokradong-summit?signed_in=google")
    user = client.get("/api/auth/me").json()["user"]
    assert user["email"] == "ana@example.com"
    assert user["email_verified"] is True
    assert user["providers"] == ["google"]
    assert user["has_password"] is False


def test_google_links_to_existing_verified_account_and_keeps_password(client, other_client, db_factory, google_on, monkeypatch):
    existing = register(client, "ana@example.com")
    client.post("/api/auth/verify-email", json={"token": token_from(last_email(db_factory, "ana@example.com"))})
    fake_profile(monkeypatch, Profile("google", "g-2", "Ana", "ana@example.com", True))
    callback(other_client, "google", start(other_client, "google"))
    user = other_client.get("/api/auth/me").json()["user"]
    assert user["id"] == existing["id"]
    assert user["providers"] == ["google"]
    assert user["has_password"] is True


def test_pre_registered_unconfirmed_email_is_reclaimed_by_its_owner(client, other_client, all_on, monkeypatch):
    """An attacker signs up with the victim's address and links their own TikTok.
    When the real owner signs in with Google, the attacker's password, links and sessions are dropped."""
    register(client, "victim@example.com", name="Attacker")
    fake_profile(monkeypatch, Profile("tiktok", "tt-attacker", "Attacker"))
    callback(client, "tiktok", start(client, "tiktok"))
    assert client.get("/api/auth/me").json()["user"]["providers"] == ["tiktok"]

    fake_profile(monkeypatch, Profile("google", "g-victim", "Victim", "victim@example.com", True))
    callback(other_client, "google", start(other_client, "google"))
    owner = other_client.get("/api/auth/me").json()["user"]
    assert owner["providers"] == ["google"]
    assert owner["has_password"] is False
    assert owner["email_verified"] is True
    assert client.get("/api/auth/me").json()["user"] is None  # attacker's session is gone
    login = client.post("/api/auth/login", json={"email": "victim@example.com", "password": PASSWORD})
    assert login.status_code == 401


def test_unverified_email_collision_is_refused(client, other_client, all_on, monkeypatch):
    register(client, "ana@example.com")
    fake_profile(monkeypatch, Profile("facebook", "fb-1", "Ana", "ana@example.com", False))
    resp = callback(other_client, "facebook", start(other_client, "facebook"))
    assert "error=email_in_use" in resp.headers["location"]
    assert other_client.get("/api/auth/me").json()["user"] is None


def test_tiktok_without_email_creates_account(client, all_on, monkeypatch):
    fake_profile(monkeypatch, Profile("tiktok", "tt-1", "Trail Cat"))
    callback(client, "tiktok", start(client, "tiktok"))
    user = client.get("/api/auth/me").json()["user"]
    assert user["email"] is None
    assert user["name"] == "Trail Cat"


def test_signed_in_user_links_second_provider(client, all_on, monkeypatch):
    register(client)
    fake_profile(monkeypatch, Profile("tiktok", "tt-9", "Me"))
    callback(client, "tiktok", start(client, "tiktok"))
    assert client.get("/api/auth/me").json()["user"]["providers"] == ["tiktok"]


def test_next_cannot_redirect_off_site(client, google_on, monkeypatch):
    fake_profile(monkeypatch, Profile("google", "g-3", "Bo", "bo@example.com", True))
    resp = callback(client, "google", start(client, "google", "//evil.example.com"))
    location = urlparse(resp.headers["location"])
    assert location.netloc == urlparse(get_settings().frontend_url).netloc
    assert location.path == "/account"
