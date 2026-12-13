"""Transactional email: templates, an outbox table, and delivery.

Every email is stored in `email_outbox` first and then delivered in a
background task, so a slow or failing mail service never breaks a request.

Delivery uses Brevo's HTTPS API when BREVO_API_KEY is set (works on hosts that
block SMTP ports), otherwise Gmail SMTP, otherwise the email is only logged
(local dev, tests).
"""
from __future__ import annotations

import logging
import smtplib
from collections.abc import Callable
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import db as db_module
from .config import get_settings
from .models import EmailOutbox

log = logging.getLogger("bdhikes.email")

MAX_ATTEMPTS = 5
BREVO_URL = "https://api.brevo.com/v3/smtp/email"
BREVO_TIMEOUT_SECONDS = 20
ERROR_TEXT_LIMIT = 500

# Tests swap these for their own session factory and a fake HTTP transport.
session_factory: Callable[[], Session] = lambda: db_module.SessionLocal()  # noqa: E731
http_transport: httpx.BaseTransport | None = None


class DeliveryError(Exception):
    """The mail service refused or couldn't take the message."""

NAVY, CREAM, NEON, WINE, SKY = "#0A1B33", "#F3EAD8", "#39FF14", "#7A1E3A", "#8EC9F0"


def _layout(title: str, body_html: str, cta: tuple[str, str] | None = None) -> str:
    button = ""
    if cta:
        label, url = cta
        button = (
            f'<p style="margin:28px 0 8px"><a href="{escape(url)}" '
            f'style="background:{NEON};color:{NAVY};padding:14px 22px;border-radius:999px;'
            f'font-weight:700;text-decoration:none;display:inline-block">{escape(label)}</a></p>'
        )
    return f"""<!doctype html><html><body style="margin:0;background:{NAVY};font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{NAVY};padding:32px 12px">
<tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%">
<tr><td style="padding:0 4px 18px;color:{CREAM};font-size:22px;font-weight:800;letter-spacing:.5px">
<span style="display:inline-block;width:14px;height:14px;background:{NEON};border-radius:3px;transform:rotate(45deg);margin-right:10px"></span>Bangladesh Hikes</td></tr>
<tr><td style="background:{CREAM};border-radius:18px;padding:32px 30px;color:{NAVY};font-size:16px;line-height:1.6">
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:{WINE}">{escape(title)}</h1>
{body_html}{button}
</td></tr>
<tr><td style="padding:18px 6px;color:{SKY};font-size:12px;line-height:1.5">
Bangladesh Hikes · small-group treks across Bandarban, Sylhet, Bhola and the Sundarbans.<br>
You received this because of activity on your account.</td></tr>
</table></td></tr></table></body></html>"""


def _p(text: str) -> str:
    return f'<p style="margin:0 0 12px">{escape(text)}</p>'


def _rows(rows: list[tuple[str, str]]) -> str:
    cells = "".join(
        f'<tr><td style="padding:6px 0;color:#5b6478;width:42%">{escape(k)}</td>'
        f'<td style="padding:6px 0;font-weight:700">{escape(v)}</td></tr>'
        for k, v in rows
    )
    return f'<table role="presentation" width="100%" style="border-top:1px solid #d9ccb4;margin:12px 0">{cells}</table>'


def render(template: str, ctx: dict) -> tuple[str, str, str]:
    """Return (subject, html, text) for a named template."""
    name = ctx.get("name") or "there"
    if template == "verify":
        subject = "Confirm your email for Bangladesh Hikes"
        lines = [f"Hi {name},", "Confirm this address so we can send your booking tickets and trip updates here.",
                 "The link works for 48 hours."]
        cta = ("Confirm email", ctx["link"])
    elif template == "reset":
        subject = "Reset your Bangladesh Hikes password"
        lines = [f"Hi {name},", "Someone asked to reset the password for this account. If it was you, choose a new one below.",
                 "The link works for 1 hour. If you didn't ask, you can ignore this email."]
        cta = ("Choose a new password", ctx["link"])
    elif template == "booking_received":
        subject = f"Booking {ctx['ref']} received: {ctx['trail']}"
        lines = [f"Hi {name},", "Your seats are held. Our team will confirm within 24 hours and share the packing brief."]
        cta = ("View your ticket", ctx["link"])
    elif template == "booking_status":
        verb = "confirmed" if ctx["status"] == "confirmed" else "cancelled"
        subject = f"Booking {ctx['ref']} {verb}"
        lines = [f"Hi {name},", f"Your booking for {ctx['trail']} is {verb}."]
        if verb == "confirmed":
            lines.append("Pack light, bring a headlamp, and meet us at the meeting point 30 minutes early.")
        cta = ("Open your booking", ctx["link"])
    elif template == "team_booking":
        subject = f"New booking {ctx['ref']} · {ctx['trail']} · {ctx['seats']} seat(s)"
        lines = [f"{ctx['contact']} booked {ctx['seats']} seat(s)."]
        cta = None
    elif template == "waitlist":
        subject = f"You're on the {ctx['destination']} list"
        lines = [f"We'll email you first when {ctx['destination']} departures open, before they go on the website."]
        cta = None
    elif template == "contact":
        subject = f"Website message: {ctx['topic']}"
        lines = [f"From {ctx['name']} <{ctx['email']}>", ctx["body"]]
        cta = None
    else:
        raise ValueError(f"unknown email template: {template}")

    body = "".join(_p(line) for line in lines)
    if ctx.get("rows"):
        body += _rows(ctx["rows"])
    title = subject.split(":")[0] if template.startswith("booking") else subject
    html = _layout(title, body, cta)
    text_rows = "\n".join(f"{k}: {v}" for k, v in ctx.get("rows", []))
    text = "\n\n".join(lines) + (f"\n\n{text_rows}" if text_rows else "") + (f"\n\n{cta[0]}: {cta[1]}" if cta else "")
    return subject, html, text


def queue(db: Session, to: str, template: str, ctx: dict) -> int:
    subject, html, text = render(template, ctx)
    row = EmailOutbox(to=to, subject=subject, html=html, text=text)
    db.add(row)
    db.flush()
    return row.id


def _send_smtp(row: EmailOutbox) -> None:
    settings = get_settings()
    msg = EmailMessage()
    msg["Subject"] = row.subject
    msg["From"] = formataddr((settings.mail_from_name, settings.sender_address))
    msg["To"] = row.to
    msg.set_content(row.text)
    msg.add_alternative(row.html, subtype="html")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            smtp.starttls()
            smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
    except (smtplib.SMTPException, OSError) as exc:
        raise DeliveryError(str(exc)) from exc


def _send_brevo(row: EmailOutbox) -> None:
    """Send through Brevo's transactional API (HTTPS, port 443)."""
    settings = get_settings()
    if not settings.sender_address:
        raise DeliveryError("Set MAIL_FROM to a sender address verified in Brevo.")
    payload = {
        "sender": {"name": settings.mail_from_name, "email": settings.sender_address},
        "to": [{"email": row.to}],
        "subject": row.subject,
        "htmlContent": row.html,
        "textContent": row.text,
    }
    headers = {"api-key": settings.brevo_api_key, "accept": "application/json"}
    try:
        with httpx.Client(timeout=BREVO_TIMEOUT_SECONDS, transport=http_transport) as client:
            resp = client.post(BREVO_URL, json=payload, headers=headers)
    except httpx.HTTPError as exc:
        raise DeliveryError(f"Brevo unreachable: {exc}") from exc
    if resp.status_code >= 400:
        raise DeliveryError(f"Brevo {resp.status_code}: {resp.text}")


SENDERS: dict[str, Callable[[EmailOutbox], None]] = {"brevo": _send_brevo, "smtp": _send_smtp}


def deliver(outbox_id: int) -> None:
    db = session_factory()
    try:
        row = db.get(EmailOutbox, outbox_id)
        if row is None or row.status in ("sent", "logged"):
            return
        row.attempts += 1
        provider = get_settings().email_provider
        if provider == "log":
            log.info("email (not sent, no mail service configured) to=%s subject=%s\n%s", row.to, row.subject, row.text)
            row.status = "logged"
            row.sent_at = datetime.now(timezone.utc)
        else:
            try:
                SENDERS[provider](row)
                row.status = "sent"
                row.sent_at = datetime.now(timezone.utc)
                row.last_error = ""
            except DeliveryError as exc:
                row.status = "failed"
                row.last_error = str(exc)[:ERROR_TEXT_LIMIT]
                log.warning("email delivery via %s failed id=%s attempt=%s: %s", provider, row.id, row.attempts, exc)
        db.commit()
    finally:
        db.close()


def retry_failed() -> int:
    """Re-attempt queued or failed emails. Called at startup."""
    db = session_factory()
    try:
        ids = db.scalars(
            select(EmailOutbox.id).where(EmailOutbox.status.in_(["queued", "failed"]), EmailOutbox.attempts < MAX_ATTEMPTS)
        ).all()
    finally:
        db.close()
    for outbox_id in ids:
        deliver(outbox_id)
    return len(ids)
