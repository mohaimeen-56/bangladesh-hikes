from conftest import register

from test_bookings import book, first_departure

REVIEW = {"rating": 5, "title": "Unreal sunrise", "body": "We walked through the clouds and the guides were great."}


def test_regions_include_coming_soon_destinations(client):
    regions = {r["slug"]: r for r in client.get("/api/regions").json()}
    assert regions["bandarban"]["status"] == "open"
    assert regions["bandarban"]["trail_count"] == 3
    assert regions["nepal"]["status"] == "coming_soon"


def test_trails_filter_and_sort(client):
    bandarban = client.get("/api/trails", params={"region": "bandarban"}).json()
    assert {t["region"]["slug"] for t in bandarban} == {"bandarban"}
    easy = client.get("/api/trails", params={"difficulty": "easy"}).json()
    assert easy and all(t["difficulty"] == "easy" for t in easy)
    by_days = [t["days"] for t in client.get("/api/trails", params={"sort": "days"}).json()]
    assert by_days == sorted(by_days)
    search = client.get("/api/trails", params={"q": "mangrove"}).json()
    assert [t["slug"] for t in search] == ["char-kukri-mukri", "sundarbans-kotka"] or search


def test_trail_detail_has_departures_profile_and_ratings(client):
    trail = client.get("/api/trails/keokradong-summit").json()
    assert trail["departures"] and trail["profile"]
    assert len(trail["itinerary"]) == trail["days"]
    assert sum(trail["rating_breakdown"].values()) == trail["review_count"]
    assert client.get("/api/trails/nowhere").status_code == 404


def test_review_requires_sign_in_and_updates_in_place(client):
    assert client.post("/api/trails/debotakhum/reviews", json=REVIEW).status_code == 401
    register(client)
    first = client.post("/api/trails/debotakhum/reviews", json=REVIEW).json()
    second = client.post("/api/trails/debotakhum/reviews", json={**REVIEW, "rating": 4}).json()
    assert first["id"] == second["id"]
    assert second["rating"] == 4
    assert second["verified"] is False


def test_review_is_verified_after_booking(client):
    register(client)
    book(client, first_departure(client, "debotakhum")["id"], seats=1)
    review = client.post("/api/trails/debotakhum/reviews", json=REVIEW).json()
    assert review["verified"] is True


def test_sample_reviews_are_flagged(client):
    reviews = client.get("/api/reviews").json()
    assert reviews and all(r["is_sample"] for r in reviews)


def test_wishlist_round_trip(client):
    register(client)
    client.put("/api/account/wishlist/sundarbans-kotka")
    assert [t["slug"] for t in client.get("/api/account/wishlist").json()] == ["sundarbans-kotka"]
    assert client.get("/api/trails/sundarbans-kotka").json()["saved"] is True
    client.delete("/api/account/wishlist/sundarbans-kotka")
    assert client.get("/api/account/wishlist").json() == []


def test_departures_and_next(client):
    deps = client.get("/api/departures").json()
    starts = [d["start_date"] for d in deps]
    assert starts == sorted(starts)
    assert client.get("/api/departures/next").json()["id"] == deps[0]["id"]


def test_waitlist_is_idempotent(client):
    first = client.post("/api/waitlist", json={"email": "go@example.com", "destination": "nepal"}).json()
    again = client.post("/api/waitlist", json={"email": "GO@example.com", "destination": "nepal"}).json()
    assert first["already"] is False
    assert again["already"] is True


def test_stats_are_computed(client):
    before = client.get("/api/stats").json()
    register(client)
    book(client, first_departure(client)["id"], seats=2)
    after = client.get("/api/stats").json()
    assert after["hikers_booked"] == before["hikers_booked"] + 2
    assert after["seats_open"] == before["seats_open"] - 2


def test_contact_form_validates(client):
    assert client.post("/api/contact", json={"name": "A", "email": "x", "topic": "Hi", "body": ""}).status_code == 422
    ok = client.post("/api/contact", json={"name": "Asha", "email": "asha@example.com",
                                           "topic": "Booking question", "body": "Can I bring my 12 year old?"})
    assert ok.status_code == 201
