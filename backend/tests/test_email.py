import json

import httpx
import pytest

from app import emailer
from app.config import get_settings
from conftest import last_email, register


@pytest.fixture
def brevo(monkeypatch):
    """Turn on Brevo with a fake HTTP transport and record every request it makes."""
    settings = get_settings()
    monkeypatch.setattr(settings, "brevo_api_key", "test-brevo-key")
    monkeypatch.setattr(settings, "mail_from", "team@example.com")
    calls: list[httpx.Request] = []
    state = {"status": 201}

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if state["status"] >= 400:
            return httpx.Response(state["status"], json={"code": "unauthorized", "message": "Key not found"})
        return httpx.Response(201, json={"messageId": "<abc@smtp-relay.brevo.com>"})

    monkeypatch.setattr(emailer, "http_transport", httpx.MockTransport(handler))
    return calls, state


def test_brevo_sends_the_email_over_https(client, db_factory, brevo):
    calls, _ = brevo
    register(client)
    row = last_email(db_factory, "hiker@example.com")
    assert row.status == "sent"
    request = calls[-1]
    assert str(request.url) == emailer.BREVO_URL
    assert request.headers["api-key"] == "test-brevo-key"
    body = json.loads(request.content)
    assert body["to"] == [{"email": "hiker@example.com"}]
    assert body["sender"] == {"name": "Bangladesh Hikes", "email": "team@example.com"}
    assert body["subject"] == row.subject
    assert "Confirm email" in body["htmlContent"] and "token=" in body["textContent"]


def test_brevo_rejection_is_recorded_for_retry(client, db_factory, brevo):
    _, state = brevo
    state["status"] = 401
    register(client)
    row = last_email(db_factory, "hiker@example.com")
    assert row.status == "failed"
    assert row.last_error.startswith("Brevo 401")
    assert row.attempts == 1


def test_brevo_needs_a_sender_address(client, db_factory, brevo, monkeypatch):
    calls, _ = brevo
    monkeypatch.setattr(get_settings(), "mail_from", "")
    register(client)
    row = last_email(db_factory, "hiker@example.com")
    assert row.status == "failed"
    assert "MAIL_FROM" in row.last_error
    assert calls == []


def test_provider_order_prefers_brevo_then_smtp_then_log(monkeypatch):
    settings = get_settings()
    assert settings.email_provider == "log"
    monkeypatch.setattr(settings, "smtp_user", "me@gmail.com")
    monkeypatch.setattr(settings, "smtp_password", "app-password")
    assert settings.email_provider == "smtp"
    monkeypatch.setattr(settings, "brevo_api_key", "k")
    assert settings.email_provider == "brevo"
