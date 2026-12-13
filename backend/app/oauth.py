"""Social sign-in providers (OAuth 2.0 authorization-code flow).

Each provider knows how to build its authorize URL and how to turn a callback
`code` into a normalized Profile. Providers without credentials in the
environment are reported as disabled and refuse to start.

Notes on what each provider returns:
- Google: verified email via the signed ID token.
- Facebook: email if the person granted it (not treated as verified).
- Instagram (Instagram API with Instagram Login): professional accounts only, no email.
- TikTok (Login Kit for Web): display name and avatar, no email.
"""
from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from .config import Settings, get_settings

HTTP_TIMEOUT = 15.0


class OAuthError(Exception):
    """Raised when a provider exchange fails; message is safe to show."""


@dataclass(frozen=True)
class Profile:
    provider: str
    provider_user_id: str
    name: str
    email: str | None = None
    email_verified: bool = False
    avatar_url: str | None = None
    username: str | None = None


@dataclass(frozen=True)
class Provider:
    name: str
    label: str
    authorize_url: str
    scope: str
    id_setting: str
    secret_setting: str
    client_param: str = "client_id"

    def credentials(self, settings: Settings) -> tuple[str, str]:
        return getattr(settings, self.id_setting), getattr(settings, self.secret_setting)

    def enabled(self, settings: Settings) -> bool:
        client_id, secret = self.credentials(settings)
        return bool(client_id and secret)

    def redirect_uri(self, settings: Settings) -> str:
        return f"{settings.redirect_base}/api/auth/oauth/{self.name}/callback"

    def authorize(self, settings: Settings, state: str) -> str:
        client_id, _ = self.credentials(settings)
        params = {
            self.client_param: client_id,
            "redirect_uri": self.redirect_uri(settings),
            "response_type": "code",
            "scope": self.scope,
            "state": state,
        }
        if self.name == "google":
            params["prompt"] = "select_account"
        return f"{self.authorize_url}?{urlencode(params)}"

    def exchange(self, code: str) -> Profile:
        settings = get_settings()
        handler = _EXCHANGERS[self.name]
        try:
            with httpx.Client(timeout=HTTP_TIMEOUT) as client:
                return handler(self, settings, client, code)
        except httpx.HTTPError as exc:
            raise OAuthError(f"{self.label} did not respond. Try again in a moment.") from exc


def _json(resp: httpx.Response, label: str) -> dict:
    if resp.status_code >= 400:
        raise OAuthError(f"{label} rejected the sign-in. Try again.")
    return resp.json()


def _google(p: Provider, s: Settings, client: httpx.Client, code: str) -> Profile:
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    client_id, secret = p.credentials(s)
    token = _json(client.post("https://oauth2.googleapis.com/token", data={
        "code": code, "client_id": client_id, "client_secret": secret,
        "redirect_uri": p.redirect_uri(s), "grant_type": "authorization_code",
    }), p.label)
    try:
        claims = id_token.verify_oauth2_token(token["id_token"], google_requests.Request(), client_id)
    except (KeyError, ValueError) as exc:
        raise OAuthError("Google sign-in could not be verified.") from exc
    return Profile(
        provider="google",
        provider_user_id=claims["sub"],
        name=claims.get("name") or claims.get("email", "Hiker").split("@")[0],
        email=claims.get("email"),
        email_verified=bool(claims.get("email_verified")),
        avatar_url=claims.get("picture"),
    )


def _facebook(p: Provider, s: Settings, client: httpx.Client, code: str) -> Profile:
    client_id, secret = p.credentials(s)
    token = _json(client.get("https://graph.facebook.com/v21.0/oauth/access_token", params={
        "client_id": client_id, "client_secret": secret, "redirect_uri": p.redirect_uri(s), "code": code,
    }), p.label)
    me = _json(client.get("https://graph.facebook.com/v21.0/me", params={
        "fields": "id,name,email,picture.type(large)", "access_token": token["access_token"],
    }), p.label)
    return Profile(
        provider="facebook",
        provider_user_id=me["id"],
        name=me.get("name") or "Hiker",
        email=me.get("email"),
        avatar_url=(me.get("picture") or {}).get("data", {}).get("url"),
    )


def _instagram(p: Provider, s: Settings, client: httpx.Client, code: str) -> Profile:
    client_id, secret = p.credentials(s)
    token = _json(client.post("https://api.instagram.com/oauth/access_token", data={
        "client_id": client_id, "client_secret": secret, "grant_type": "authorization_code",
        "redirect_uri": p.redirect_uri(s), "code": code,
    }), p.label)
    me = _json(client.get("https://graph.instagram.com/v21.0/me", params={
        "fields": "user_id,username,name,profile_picture_url", "access_token": token["access_token"],
    }), p.label)
    username = me.get("username")
    return Profile(
        provider="instagram",
        provider_user_id=str(me.get("user_id") or token.get("user_id")),
        name=me.get("name") or username or "Hiker",
        avatar_url=me.get("profile_picture_url"),
        username=username,
    )


def _tiktok(p: Provider, s: Settings, client: httpx.Client, code: str) -> Profile:
    client_key, secret = p.credentials(s)
    token = _json(client.post("https://open.tiktokapis.com/v2/oauth/token/", data={
        "client_key": client_key, "client_secret": secret, "code": code,
        "grant_type": "authorization_code", "redirect_uri": p.redirect_uri(s),
    }, headers={"Content-Type": "application/x-www-form-urlencoded"}), p.label)
    if "access_token" not in token:
        raise OAuthError("TikTok rejected the sign-in. Try again.")
    info = _json(client.get(
        "https://open.tiktokapis.com/v2/user/info/",
        params={"fields": "open_id,display_name,avatar_url"},
        headers={"Authorization": f"Bearer {token['access_token']}"},
    ), p.label)
    user = info.get("data", {}).get("user", {})
    return Profile(
        provider="tiktok",
        provider_user_id=user.get("open_id") or token["open_id"],
        name=user.get("display_name") or "Hiker",
        avatar_url=user.get("avatar_url"),
    )


_EXCHANGERS = {"google": _google, "facebook": _facebook, "instagram": _instagram, "tiktok": _tiktok}

PROVIDERS: dict[str, Provider] = {
    "google": Provider("google", "Google", "https://accounts.google.com/o/oauth2/v2/auth",
                       "openid email profile", "google_client_id", "google_client_secret"),
    "facebook": Provider("facebook", "Facebook", "https://www.facebook.com/v21.0/dialog/oauth",
                         "email,public_profile", "facebook_client_id", "facebook_client_secret"),
    "instagram": Provider("instagram", "Instagram", "https://www.instagram.com/oauth/authorize",
                          "instagram_business_basic", "instagram_client_id", "instagram_client_secret"),
    "tiktok": Provider("tiktok", "TikTok", "https://www.tiktok.com/v2/auth/authorize/",
                       "user.info.basic", "tiktok_client_key", "tiktok_client_secret", client_param="client_key"),
}
