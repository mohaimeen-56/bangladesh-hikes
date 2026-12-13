from datetime import date

from sqlalchemy import select

from app.models import Departure
from conftest import last_email, make_admin, register

CONTACT = {
    "contact_name": "Test Hiker", "contact_phone": "+880 1711-000000", "contact_email": "hiker@example.com",
    "emergency_name": "Parent", "emergency_phone": "01811000000", "notes": "", "accept_terms": True,
}


def first_departure(client, slug="keokradong-summit"):
    return client.get(f"/api/trails/{slug}").json()["departures"][0]


def book(client, departure_id: int, seats: int = 2):
    return client.post("/api/bookings", json={**CONTACT, "departure_id": departure_id, "seats": seats})


def test_booking_requires_sign_in(client):
    dep = first_departure(client)
    assert book(client, dep["id"]).status_code == 401


def test_booking_holds_seats_and_emails_ticket(client, db_factory):
    register(client)
    dep = first_departure(client)
    resp = book(client, dep["id"], seats=2)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["ref"].startswith("BH-")
    assert data["status"] == "pending"
    assert data["total_bdt"] == dep["current_price_bdt"] * 2
    assert data["departure"]["seats_left"] == dep["seats_left"] - 2
    email = last_email(db_factory, "hiker@example.com")
    assert data["ref"] in email.subject


def test_early_bird_price_applies_before_cutoff(client):
    dep = first_departure(client)  # keokradong first departure is seeded with a 10% early bird
    assert dep["early_bird_pct"] == 10
    assert date.fromisoformat(dep["early_bird_until"]) >= date.today()
    assert dep["current_price_bdt"] == round(dep["price_bdt"] * 0.9)


def test_cannot_overbook(client):
    register(client)
    dep = first_departure(client)
    assert book(client, dep["id"], seats=8).status_code == 201
    resp = book(client, dep["id"], seats=8)
    assert resp.status_code == 409
    assert "seats left" in resp.json()["detail"]


def test_terms_must_be_accepted(client):
    register(client)
    dep = first_departure(client)
    resp = client.post("/api/bookings", json={**CONTACT, "accept_terms": False, "departure_id": dep["id"], "seats": 1})
    assert resp.status_code == 422


def test_cancel_returns_seats(client):
    register(client)
    dep = first_departure(client)
    ref = book(client, dep["id"], seats=3).json()["ref"]
    resp = client.post(f"/api/bookings/{ref}/cancel")
    assert resp.status_code == 200
    assert resp.json()["status"] == "cancelled"
    assert first_departure(client)["seats_left"] == dep["seats_left"]


def test_bookings_are_private(client, other_client):
    register(client)
    ref = book(client, first_departure(client)["id"]).json()["ref"]
    register(other_client, "someone@example.com")
    assert other_client.get(f"/api/bookings/{ref}").status_code == 404
    assert client.get(f"/api/bookings/{ref}").status_code == 200


def test_my_bookings_lists_own(client):
    register(client)
    ref = book(client, first_departure(client)["id"]).json()["ref"]
    assert [b["ref"] for b in client.get("/api/account/bookings").json()] == [ref]


def test_admin_confirms_booking_and_hiker_is_emailed(client, other_client, db_factory):
    register(client)
    ref = book(client, first_departure(client)["id"]).json()["ref"]
    register(other_client, "team@example.com")
    assert other_client.get("/api/admin/bookings").status_code == 403
    make_admin(db_factory, "team@example.com")
    resp = other_client.post(f"/api/admin/bookings/{ref}/status", json={"status": "confirmed"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "confirmed"
    assert "confirmed" in last_email(db_factory, "hiker@example.com").subject


def test_pending_holds_are_capped_per_hiker(client):
    register(client)
    deps = client.get("/api/departures").json()
    for dep in deps[:3]:
        assert book(client, dep["id"], seats=1).status_code == 201
    resp = book(client, deps[3]["id"], seats=1)
    assert resp.status_code == 409
    assert "waiting for confirmation" in resp.json()["detail"]


def test_ticket_goes_to_confirmed_account_email(client, db_factory):
    from conftest import token_from

    register(client)
    client.post("/api/auth/verify-email", json={"token": token_from(last_email(db_factory, "hiker@example.com"))})
    resp = client.post("/api/bookings", json={**CONTACT, "contact_email": "stranger@example.com",
                                             "departure_id": first_departure(client)["id"], "seats": 1})
    assert resp.status_code == 201
    assert resp.json()["ref"] in last_email(db_factory, "hiker@example.com").subject


def test_admin_cannot_reactivate_into_a_full_departure(client, other_client, db_factory):
    register(client)
    dep = first_departure(client, "nafakhum-amiakhum")  # 10 seats
    ref = book(client, dep["id"], seats=8).json()["ref"]
    client.post(f"/api/bookings/{ref}/cancel")
    register(other_client, "team@example.com")
    make_admin(db_factory, "team@example.com")
    assert book(other_client, dep["id"], seats=8).status_code == 201
    resp = other_client.post(f"/api/admin/bookings/{ref}/status", json={"status": "confirmed"})
    assert resp.status_code == 409


def test_cancelled_departure_cannot_be_booked(client, db_factory):
    register(client)
    dep = first_departure(client)
    with db_factory() as db:
        row = db.scalar(select(Departure).where(Departure.id == dep["id"]))
        row.status = "cancelled"
        db.commit()
    assert book(client, dep["id"]).status_code == 404
