"""Application settings, loaded from environment variables or backend/.env."""
from __future__ import annotations

import logging
import secrets
from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-only-secret-change-me-in-production"
MIN_SECRET_LEN = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Bangladesh Hikes"
    environment: str = "development"
    database_url: str = "sqlite:///./bdhikes.db"
    secret_key: str = ""
    frontend_url: str = "http://localhost:5173"
    # Public origin that OAuth providers redirect back to. In dev the Vite proxy
    # forwards /api to FastAPI, so the frontend origin works for both.
    oauth_redirect_base: str = ""
    session_days: int = 14
    cookie_secure: bool = False
    seed_demo_content: bool = True
    admin_emails: str = ""

    # Email. Brevo (HTTPS API) is used when its key is set, else Gmail SMTP, else emails are only logged.
    # Use Brevo on hosts that block SMTP ports, such as Render's free plan.
    brevo_api_key: str = ""
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    mail_from: str = ""
    mail_from_name: str = "Bangladesh Hikes"
    team_inbox: str = ""

    # Social sign-in
    google_client_id: str = ""
    google_client_secret: str = ""
    facebook_client_id: str = ""
    facebook_client_secret: str = ""
    instagram_client_id: str = ""
    instagram_client_secret: str = ""
    tiktok_client_key: str = ""
    tiktok_client_secret: str = ""

    @model_validator(mode="after")
    def _check_secrets(self) -> "Settings":
        weak = not self.secret_key or self.secret_key == DEV_SECRET or len(self.secret_key) < MIN_SECRET_LEN
        if self.environment == "development":
            if weak:
                # Never fall back to a publicly known key: use a random one for this process.
                # Sessions then reset on restart; set SECRET_KEY in .env to keep them.
                logging.getLogger("bdhikes.config").warning("SECRET_KEY not set; using a random key for this run.")
                self.secret_key = secrets.token_urlsafe(48)
            return self
        # Anything that isn't explicitly development must be locked down.
        if weak:
            raise ValueError(f"SECRET_KEY must be a random value of {MIN_SECRET_LEN}+ characters")
        if not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true outside development")
        if not self.frontend_url.startswith("https://"):
            raise ValueError("FRONTEND_URL must use https outside development")
        return self

    @property
    def redirect_base(self) -> str:
        return (self.oauth_redirect_base or self.frontend_url).rstrip("/")

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def smtp_enabled(self) -> bool:
        return bool(self.smtp_user and self.smtp_password)

    @property
    def email_provider(self) -> str:
        """Which sender delivers email: "brevo", "smtp" or "log" (print only)."""
        if self.brevo_api_key:
            return "brevo"
        if self.smtp_enabled:
            return "smtp"
        return "log"

    @property
    def sender_address(self) -> str:
        return self.mail_from or self.smtp_user


@lru_cache
def get_settings() -> Settings:
    return Settings()
