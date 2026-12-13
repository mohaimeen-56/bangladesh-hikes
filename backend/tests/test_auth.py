from conftest import PASSWORD, last_email, register, token_from


def test_register_signs_in_and_sends_verification(client, db_factory):
    user = register(client)
    assert user["email"] == "hiker@example.com"
    assert user["email_verified"] is False
    assert client.get("/api/auth/me").json()["user"]["id"] == user["id"]
    email = last_email(db_factory, "hiker@example.com")
    assert "Confirm" in email.subject
    assert email.status == "logged"  # delivered by the background task, SMTP off


def test_register_rejects_duplicate_email(client):
    register(client)
    resp = client.post("/api/auth/register", json={"name": "Again", "email": "HIKER@example.com", "password": PASSWORD})
    assert resp.status_code == 409


def test_register_rejects_letters_only_password(client):
    resp = client.post("/api/auth/register", json={"name": "Weak", "email": "w@example.com", "password": "abcdefgh"})
    assert resp.status_code == 422


def test_login_wrong_password_is_generic(client, other_client):
    register(client)
    resp = other_client.post("/api/auth/login", json={"email": "hiker@example.com", "password": "nope-nope-1"})
    assert resp.status_code == 401
    assert resp.json()["detail"] == "Email or password is incorrect."
    unknown = other_client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert unknown.json()["detail"] == resp.json()["detail"]


def test_login_and_logout(client, other_client):
    register(client)
    assert other_client.post("/api/auth/login", json={"email": "hiker@example.com", "password": PASSWORD}).status_code == 200
    assert other_client.get("/api/auth/me").json()["user"] is not None
    other_client.post("/api/auth/logout")
    assert other_client.get("/api/auth/me").json()["user"] is None


def test_verify_email_token_is_single_use(client, db_factory):
    register(client)
    token = token_from(last_email(db_factory, "hiker@example.com"))
    first = client.post("/api/auth/verify-email", json={"token": token})
    assert first.status_code == 200
    assert first.json()["user"]["email_verified"] is True
    assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 400


def test_password_reset_signs_out_other_sessions(client, other_client, db_factory):
    register(client)
    other_client.post("/api/auth/login", json={"email": "hiker@example.com", "password": PASSWORD})
    assert client.post("/api/auth/forgot-password", json={"email": "hiker@example.com"}).status_code == 200
    token = token_from(last_email(db_factory, "hiker@example.com"))
    resp = client.post("/api/auth/reset-password", json={"token": token, "password": "new-trail-77"})
    assert resp.status_code == 200
    assert other_client.get("/api/auth/me").json()["user"] is None  # old session revoked
    assert client.get("/api/auth/me").json()["user"] is not None  # this device stays in
    login = other_client.post("/api/auth/login", json={"email": "hiker@example.com", "password": "new-trail-77"})
    assert login.status_code == 200


def test_forgot_password_unknown_email_reveals_nothing(client, db_factory):
    resp = client.post("/api/auth/forgot-password", json={"email": "ghost@example.com"})
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


def test_post_without_client_header_is_blocked(client):
    resp = client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"}, headers={"x-bh-client": ""})
    assert resp.status_code == 403


def test_login_is_rate_limited_per_ip(client):
    statuses = [client.post("/api/auth/login", json={"email": f"a{i}@example.com", "password": "wrong-1"}).status_code
                for i in range(11)]
    assert statuses[-1] == 429
    assert 429 not in statuses[:10]


def test_login_is_rate_limited_per_account(client):
    from app import ratelimit

    register(client)
    # Clear the per-IP window each time to simulate guesses from many IPs: only the per-account limit applies.
    codes = []
    for i in range(9):
        ratelimit._hits.pop("login:testclient", None)
        codes.append(client.post("/api/auth/login", json={"email": "hiker@example.com", "password": f"guess-{i}"}).status_code)
    assert codes[:8] == [401] * 8
    assert codes[8] == 429


def test_verify_email_needs_the_same_signed_in_account(client, other_client, db_factory):
    register(client)
    token = token_from(last_email(db_factory, "hiker@example.com"))
    assert other_client.post("/api/auth/verify-email", json={"token": token}).status_code == 401
    register(other_client, "someone@example.com")
    assert other_client.post("/api/auth/verify-email", json={"token": token}).status_code == 403
    assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 200


def test_logout_all_revokes_every_session(client, other_client):
    register(client)
    other_client.post("/api/auth/login", json={"email": "hiker@example.com", "password": PASSWORD})
    client.post("/api/auth/logout-all")
    assert other_client.get("/api/auth/me").json()["user"] is None


def test_change_password_requires_current(client):
    register(client)
    bad = client.post("/api/account/password", json={"current_password": "wrong", "new_password": "fresh-path-9"})
    assert bad.status_code == 400
    ok = client.post("/api/account/password", json={"current_password": PASSWORD, "new_password": "fresh-path-9"})
    assert ok.status_code == 200
    assert client.get("/api/auth/me").json()["user"] is not None
