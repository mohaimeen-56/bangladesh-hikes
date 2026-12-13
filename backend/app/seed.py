"""Seed regions, trails, departures, media and (optionally) sample reviews and stories.

Run on startup when the database is empty. Content marked `is_sample` is demo
material: replace it with real reviews and trip notes before launch, or set
SEED_DEMO_CONTENT=false.

CLI:
    python -m app.seed --make-admin you@example.com   # promote an existing account
"""
from __future__ import annotations

import argparse
import json
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Departure, MediaItem, Region, Review, Story, Trail, User

MANIFEST = Path(__file__).resolve().parents[2] / "frontend" / "src" / "data" / "media-manifest.json"

REGIONS = [
    dict(slug="bandarban", name="Bandarban", tagline="Where the hills keep their clouds", elevation_m=986,
         elevation_note="Keokradong summit", hero_media="cloud-sea", sort_order=1,
         description="Ridges of the Chittagong Hill Tracts, river canyons, Bawm and Marma paras, and mornings that "
                     "start above a sea of cloud. Our hardest and most rewarding trails live here."),
    dict(slug="sylhet", name="Sylhet", tagline="Tea ridges, rain forest and swamp", elevation_m=150,
         elevation_note="Tea-garden ridges", hero_media="canopy-window", sort_order=2,
         description="Monsoon country. Paddle through a flooded forest, follow streams to hidden falls and walk "
                     "tea estates that roll to the Indian border."),
    dict(slug="bhola", name="Bhola", tagline="Chars, buffalo and the open sky", elevation_m=3,
         elevation_note="Island chars above the tide", hero_media="char-buffalo", sort_order=3,
         description="Bangladesh's largest island and the chars around it: mangrove edges, buffalo herds, "
                     "fishing villages and the flattest, widest sunsets you'll ever walk into."),
    dict(slug="sundarbans", name="Sundarbans", tagline="Mangroves at the edge of the tide", elevation_m=0,
         elevation_note="Sea level", hero_media="boats-1", sort_order=4,
         description="The world's largest mangrove forest. We travel by boat and walk the forest trails at Kotka "
                     "and Kochikhali with armed forest guards, listening for the tiger we'll probably never see."),
    dict(slug="nepal", name="Nepal", country="Nepal", tagline="Teahouse trails under the Himalaya", elevation_m=0,
         elevation_note="", hero_media="beyond-nepal", status="coming_soon", sort_order=10,
         description="Our first trips beyond Bangladesh. Join the list to hear first."),
    dict(slug="tibet", name="Tibet", country="China", tagline="Lakes on the roof of the world", elevation_m=0,
         elevation_note="", hero_media="beyond-tibet", status="coming_soon", sort_order=11,
         description="High-plateau journeys, planned for a later season."),
    dict(slug="mongolia", name="Mongolia", country="Mongolia", tagline="Steppe, gers and horses", elevation_m=0,
         elevation_note="", hero_media="beyond-mongolia", status="coming_soon", sort_order=12,
         description="Ride and walk the open steppe, sleeping in gers."),
    dict(slug="europe", name="Europe", country="Various", tagline="Alpine huts and long-distance paths",
         elevation_m=0, elevation_note="", hero_media="beyond-europe", status="coming_soon", sort_order=13,
         description="Hut-to-hut routes in the Alps and beyond."),
]

COMMON_GEAR = ["Broken-in trekking shoes with grip", "Headlamp and spare batteries", "Rain shell or poncho",
               "2 L water capacity", "Quick-dry clothes, no jeans", "Personal medicines and ORS", "Mosquito repellent"]

TRAILS = [
    dict(slug="keokradong-summit", region="bandarban", name="Keokradong summit trek", difficulty="moderate",
         distance_km=32, elevation_gain_m=1450, days=3, best_season="Oct to Mar", start_point="Ruma Bazar, Bandarban",
         cover_media="ridge-walker", featured=True,
         gallery=["cloud-sea", "hill-para", "straw-hat", "hill-elder", "para-girl"],
         summary="Boga Lake, Bawm villages and a sunrise above the clouds from one of Bangladesh's highest peaks.",
         description="A classic first big trek. We climb from Ruma to the crater lake at Boga, sleep in a Bawm "
                     "village, and push for Keokradong in the afternoon light. Day three starts at 5 a.m. for the "
                     "cloud sea, then a long descent back to the road.",
         highlights=["Night at Boga Lake", "Darjeeling Para homestay", "Cloud-sea sunrise", "Army checkpoints handled for you"],
         itinerary=[
             {"title": "Dhaka to Boga Lake", "detail": "Overnight bus to Bandarban, jeep to Ruma, permits, then a steep 3-hour walk to Boga Lake."},
             {"title": "Up to Keokradong", "detail": "Ridge walk through Chingri falls and Darjeeling Para, summit by late afternoon."},
             {"title": "Sunrise and home", "detail": "Cloud sea at dawn, descend to Ruma, night bus back to Dhaka."},
         ],
         gear=COMMON_GEAR + ["Light sleeping sheet"],
         profile=[160, 240, 380, 520, 610, 560, 690, 800, 760, 870, 930, 986, 960, 840, 700, 540, 360, 190]),
    dict(slug="nafakhum-amiakhum", region="bandarban", name="Nafakhum and Amiakhum falls", difficulty="hard",
         distance_km=38, elevation_gain_m=1600, days=4, best_season="Nov to Feb", start_point="Thanchi, Bandarban",
         cover_media="bandarban-falls", featured=True,
         gallery=["canopy-window", "cloud-sea", "para-boy", "kids-2"],
         summary="Boat up the Sangu, wade river gorges and climb the Devil's Staircase to two of the country's wildest waterfalls.",
         description="This is a river trek. Expect to be wet to the waist for hours, to scramble over boulders and to "
                     "climb a near-vertical jungle staircase on day three. The reward is Amiakhum, a wide curtain "
                     "of water in a bowl of forest that few people ever reach.",
         highlights=["Sangu river boat ride", "Remakri falls", "Nafakhum swim", "Devil's Staircase to Amiakhum"],
         itinerary=[
             {"title": "Dhaka to Thanchi", "detail": "Night bus, jeep over the Nilgiri road, permits at Thanchi."},
             {"title": "Up the Sangu", "detail": "Engine boat to Remakri, walk the river to Nafakhum and camp in a para."},
             {"title": "Amiakhum", "detail": "Early start, Devil's Staircase, Amiakhum and Satbhaikhum, back to camp."},
             {"title": "Out to the road", "detail": "River walk and boat back to Thanchi, night bus to Dhaka."},
         ],
         gear=COMMON_GEAR + ["River sandals with straps", "Dry bag (20 L)"],
         profile=[120, 140, 160, 210, 190, 260, 340, 300, 420, 560, 610, 470, 380, 290, 220, 170, 140, 120]),
    dict(slug="debotakhum", region="bandarban", name="Debotakhum canyon", difficulty="moderate",
         distance_km=14, elevation_gain_m=450, days=2, best_season="Oct to Mar", start_point="Rowangchhari, Bandarban",
         cover_media="hill-para", featured=False,
         gallery=["canopy-window", "para-girl", "kids-3"],
         summary="A short, cool canyon float on bamboo rafts into a deep green pool the locals call the gods' water.",
         description="Good for a long weekend. We walk through jhum fields and paras to the canyon mouth, then float "
                     "on bamboo rafts between walls of rock and fern. Swimmers welcome, life jackets provided.",
         highlights=["Bamboo raft float", "Shilbandha falls", "Jhum-field ridge walk"],
         itinerary=[
             {"title": "To the canyon", "detail": "Bus to Bandarban, jeep to Rowangchhari, walk to Kochchopotoli."},
             {"title": "Float and return", "detail": "Raft into Debotakhum at first light, walk out and head home."},
         ],
         gear=COMMON_GEAR + ["River sandals with straps"],
         profile=[90, 140, 210, 260, 230, 280, 320, 260, 200, 160, 130, 110]),
    dict(slug="ratargul-swamp", region="sylhet", name="Ratargul swamp forest", difficulty="easy",
         distance_km=6, elevation_gain_m=20, days=1, best_season="Jun to Oct", start_point="Gowainghat, Sylhet",
         cover_media="canopy-window", featured=False, gallery=["boats-2", "kids-1"],
         summary="Paddle a wooden boat between flooded trees, then walk the watchtower trail. Good first trip.",
         description="In the monsoon the forest floor disappears under clear water and the only way through is by "
                     "small boat. We go early, before the crowds, and finish with a tea-garden walk.",
         highlights=["Wooden boat through the trees", "Watchtower view", "Tea-garden walk"],
         itinerary=[{"title": "Swamp and tea", "detail": "Morning boat through Ratargul, lunch in Gowainghat, tea estate walk, evening train to Dhaka."}],
         gear=["Comfortable sandals", "Rain shell", "Dry bag for phone", "Sun hat"],
         profile=[12, 14, 15, 18, 22, 30, 26, 18, 14, 12]),
    dict(slug="hamham-falls", region="sylhet", name="Ham Ham falls jungle trail", difficulty="moderate",
         distance_km=12, elevation_gain_m=300, days=1, best_season="Jun to Oct", start_point="Kamalganj, Moulvibazar",
         cover_media="straw-hat", featured=False, gallery=["canopy-window", "hill-elder"],
         summary="Follow a stream bed through the Rajkandi forest to a tall, two-step waterfall. Bring leech socks.",
         description="A full day in thick forest: bamboo bridges, stream crossings and muddy climbs. We hire local "
                     "guides from the village at the trailhead and walk at a steady, chatty pace.",
         highlights=["Rajkandi reserve forest", "Bamboo bridges", "Swim below the falls"],
         itinerary=[{"title": "Into the Rajkandi", "detail": "Train to Srimangal, jeep to Kalenji village, 3-hour walk in, swim, walk out."}],
         gear=COMMON_GEAR + ["Leech socks", "Bamboo walking stick (we provide)"],
         profile=[40, 60, 90, 120, 160, 140, 190, 230, 260, 210, 150, 90, 50]),
    dict(slug="char-kukri-mukri", region="bhola", name="Char Kukri-Mukri island walk", difficulty="easy",
         distance_km=18, elevation_gain_m=10, days=2, best_season="Nov to Feb", start_point="Charfasson, Bhola",
         cover_media="char-buffalo", featured=True,
         gallery=["char-herder", "char-machang", "char-golden-edge", "mudflat-2", "dusk-1"],
         summary="Mangrove edges, buffalo herds and a night under huge skies on a char at the mouth of the Meghna.",
         description="A slow trip for big skies. We take the launch from Dhaka, cross to the char by trawler and walk "
                     "its mangrove fringe and grazing grounds. Evenings are for the beach, the stars and fresh fish.",
         highlights=["Overnight launch from Sadarghat", "Buffalo herders at dusk", "Beach camp under stars"],
         itinerary=[
             {"title": "Launch and trawler", "detail": "Overnight launch to Bhola, road to Charfasson, trawler to Kukri-Mukri, sunset walk."},
             {"title": "Mangroves and home", "detail": "Dawn walk to the herding grounds, trawler back, launch to Dhaka."},
         ],
         gear=["Sandals and light shoes", "Sun hat", "Headlamp", "Light jacket for the launch deck", "Mosquito repellent"],
         profile=[2, 3, 3, 4, 3, 2, 3, 5, 4, 3, 2, 2]),
    dict(slug="sundarbans-kotka", region="sundarbans", name="Sundarbans: Kotka and Kochikhali", difficulty="moderate",
         distance_km=22, elevation_gain_m=15, days=3, best_season="Nov to Feb", start_point="Mongla, Bagerhat",
         cover_media="boats-1", featured=True,
         gallery=["boats-2", "boats-3", "boatmen-1", "mudflat-1", "dusk-2", "dusk-3"],
         summary="Three days on a boat in the world's largest mangrove forest, with guarded walks at Kotka and Kochikhali.",
         description="We live aboard a wooden boat, sleeping on the deck and eating what the cook buys at Mongla. "
                     "Each day we land for walks with forest guards: spotted deer, monkeys, kingfishers and, "
                     "if the tide is kind, tiger tracks in the mud.",
         highlights=["Live-aboard boat", "Kotka beach and watchtower", "Kochikhali grassland walk", "Dawn canal paddles"],
         itinerary=[
             {"title": "Into the forest", "detail": "Train to Khulna, boat from Mongla, Harbaria walkway in the afternoon."},
             {"title": "Kotka", "detail": "Dawn canal ride, Kotka watchtower and beach walk, Jamtola grassland."},
             {"title": "Kochikhali and back", "detail": "Kochikhali walk, return through Karamjal, night train to Dhaka."},
         ],
         gear=["Closed shoes for mud", "Rain shell", "Headlamp", "Binoculars if you have them", "Long sleeves for mosquitoes"],
         profile=[0, 1, 2, 1, 0, 2, 3, 2, 1, 0, 1, 0]),
]

# (trail slug, days from today, price BDT, seats, early-bird %)
DEPARTURES = [
    ("char-kukri-mukri", 9, 6900, 14, 0), ("keokradong-summit", 12, 8500, 14, 10),
    ("sundarbans-kotka", 16, 14500, 12, 0), ("debotakhum", 19, 7500, 12, 0),
    ("nafakhum-amiakhum", 26, 12500, 10, 15), ("char-kukri-mukri", 33, 6900, 14, 10),
    ("keokradong-summit", 40, 8500, 14, 15), ("debotakhum", 47, 7500, 12, 10),
    ("sundarbans-kotka", 54, 14500, 12, 15), ("nafakhum-amiakhum", 61, 12500, 10, 15),
    ("keokradong-summit", 75, 8900, 16, 15), ("ratargul-swamp", 185, 4500, 16, 10),
    ("hamham-falls", 192, 4900, 14, 10),
]

MEETING = {
    "bandarban": "Arambagh bus counter, Dhaka (9:30 p.m.)",
    "sylhet": "Kamalapur railway station, Dhaka (6:00 a.m.)",
    "bhola": "Sadarghat launch terminal, Dhaka (7:00 p.m.)",
    "sundarbans": "Kamalapur railway station, Dhaka (7:00 a.m.)",
}
LEADERS = {"bandarban": "Hill team", "sylhet": "Forest team", "bhola": "River team", "sundarbans": "River team"}

MEDIA_INFO = {
    "bandarban-falls": ("Falls in the hills", "A monsoon waterfall in the Bandarban forest.", "bandarban", "water"),
    "night-trail": ("Before dawn", "Headlamps on for an early start.", "bandarban", "night"),
    "ridge-walker": ("On the ridge", "Walking the ridge as the mist comes in.", "bandarban", "landscape"),
    "hill-para": ("A hill village", "Tin roofs and banana groves in a hill para.", "bandarban", "landscape"),
    "canopy-window": ("Window in the canopy", "A break in the forest opens onto the next valley.", "sylhet", "landscape"),
    "cloud-sea": ("Above the clouds", "Morning cloud filling the valleys below.", "bandarban", "landscape"),
    "char-machang": ("Watch hut at dusk", "A raised machang on the open char.", "bhola", "landscape"),
    "char-buffalo": ("The herd", "Buffalo coming home across the char.", "bhola", "landscape"),
    "char-herder": ("Herder at dusk", "Bringing the buffalo in under a pink sky.", "bhola", "people"),
    "char-golden-edge": ("Golden edge", "Late light on the forest edge.", "bhola", "landscape"),
    "straw-hat": ("Straw hat", "A friend from the hills.", "bandarban", "people"),
    "hill-elder": ("Neighbour", "A neighbour on the trail to the para.", "bandarban", "people"),
    "para-girl": ("At home", "A girl and her cat, bamboo walls behind.", "bandarban", "people"),
    "para-boy": ("Grin", "Kids always find the hikers first.", "bandarban", "people"),
    "night-train-1": ("Night train", "Every trip starts on a platform.", "", "night"),
    "night-train-2": ("Platform", "Waiting for the night train out of Dhaka.", "", "night"),
    "night-train-3": ("Departure", "Lights on, bags up.", "", "night"),
}
TRIPTYCH_INFO = {
    "dusk": ("Dusk silhouettes", "bhola", "people"),
    "mudflat": ("Low tide", "bhola", "water"),
    "boats": ("Fishing boats", "sundarbans", "water"),
    "boatmen": ("Boatmen", "sundarbans", "people"),
    "launch": ("Pushing off", "sundarbans", "people"),
    "kids": ("Village kids", "bandarban", "people"),
}

SAMPLE_REVIEWS = [
    ("Nusrat J.", "keokradong-summit", 5, "The cloud sea was real",
     "I didn't believe the photos until I stood on the summit at 5:30 a.m. The guides kept a slow pace for the group and nobody got left behind."),
    ("Tanvir A.", "keokradong-summit", 4, "Hard day two, worth it",
     "Day two is longer than it sounds. Bring proper shoes. The Boga Lake night and the homestay food were the best part for me."),
    ("Farhan R.", "nafakhum-amiakhum", 5, "Wettest, best trip of my life",
     "Waist-deep river walking for hours, then the Devil's Staircase. Amiakhum is unreal. Pack everything in dry bags, seriously."),
    ("Mim K.", "char-kukri-mukri", 5, "Sky like nowhere else",
     "Slow, quiet and beautiful. Sleeping on the launch deck and walking with the buffalo herders at sunset was something special."),
    ("Rafi H.", "sundarbans-kotka", 4, "Deer, monkeys, no tiger",
     "Living on the boat for three days was great fun. We saw tiger tracks at Kotka. The cook deserves his own review."),
    ("Sadia I.", "debotakhum", 5, "Perfect weekend trip",
     "Short and easy to fit into a weekend. Floating into the canyon on a bamboo raft at sunrise is something I'll remember."),
]

SAMPLE_STORIES = [
    dict(slug="first-light-on-keokradong", title="First light on Keokradong", happened_on=date(2026, 11, 22),
         region_slug="bandarban", cover_media="cloud-sea", hikers=14, distance_km=32, days=3,
         gallery=["ridge-walker", "hill-para", "straw-hat", "hill-elder"],
         summary="Fourteen of us, three days, and a cloud sea that filled every valley at dawn.",
         body=["We left Arambagh on the night bus and were in Ruma by mid-morning.",
               "The climb to Boga Lake is short and steep. We swam, ate, and slept early.",
               "At 5:20 a.m. on the summit the valleys were full of cloud. Nobody talked for a while."]),
    dict(slug="buffalo-hour-on-the-char", title="Buffalo hour on the char", happened_on=date(2026, 2, 8),
         region_slug="bhola", cover_media="char-herder", hikers=11, distance_km=18, days=2,
         gallery=["char-buffalo", "char-machang", "char-golden-edge", "dusk-1", "dusk-2"],
         summary="A slow weekend on Char Kukri-Mukri, walking home with the herders at sunset.",
         body=["The launch from Sadarghat is half the trip: tea on the deck and the river lights going by.",
               "On the char the herders brought the buffalo in just as the sky turned pink.",
               "We camped near the beach and counted shooting stars until the fire went out."]),
    dict(slug="three-days-in-the-mangroves", title="Three days in the mangroves", happened_on=date(2025, 12, 14),
         region_slug="sundarbans", cover_media="boats-2", hikers=12, distance_km=22, days=3,
         gallery=["boats-1", "boats-3", "boatmen-1", "boatmen-2", "mudflat-1"],
         summary="Living aboard in the Sundarbans: dawn paddles, guarded walks and tiger tracks at Kotka.",
         body=["Our boat left Mongla after lunch and the forest closed in within an hour.",
               "At Kotka the forest guard pointed out fresh tiger pugmarks in the mud by the jetty.",
               "On the last morning we paddled a side canal in total silence and watched kingfishers fish."]),
]


def _media_rows() -> list[MediaItem]:
    if not MANIFEST.exists():
        return []
    rows = []
    for order, item in enumerate(json.loads(MANIFEST.read_text(encoding="utf-8"))):
        key = item["id"]
        if key in MEDIA_INFO:
            title, caption, region, theme = MEDIA_INFO[key]
        else:
            group, _, idx = key.rpartition("-")
            title, region, theme = TRIPTYCH_INFO.get(group, (key.replace("-", " ").title(), "", "landscape"))
            title, caption = f"{title} {idx}", ""
        rows.append(MediaItem(key=key, kind=item["kind"], src=item["src"], src_small=item["srcSmall"],
                              width=item["w"], height=item["h"], title=title, caption=caption,
                              region_slug=region, theme=theme, sort_order=order))
    return rows


def seed(db: Session) -> bool:
    """Insert seed data if the database is empty. Returns True when it seeded."""
    if db.scalar(select(func.count(Region.id))):
        return False
    regions = {r["slug"]: Region(**r) for r in REGIONS}
    db.add_all(regions.values())

    trails: dict[str, Trail] = {}
    for spec in TRAILS:
        data = dict(spec)
        region = regions[data.pop("region")]
        trails[data["slug"]] = Trail(region=region, **data)
    db.add_all(trails.values())

    base = date.today()
    for slug, offset, price, seats, early in DEPARTURES:
        trail = trails[slug]
        start = base + timedelta(days=offset)
        region_slug = next(s for s, r in regions.items() if r is trail.region)
        db.add(Departure(
            trail=trail, start_date=start, end_date=start + timedelta(days=trail.days - 1), price_bdt=price,
            seats_total=seats, meeting_point=MEETING[region_slug], leader=LEADERS[region_slug],
            early_bird_until=start - timedelta(days=7) if early else None, early_bird_pct=early,
        ))

    db.add_all(_media_rows())

    if get_settings().seed_demo_content:
        authors: dict[str, User] = {}
        for name, slug, rating, title, body in SAMPLE_REVIEWS:
            author = authors.setdefault(name, User(name=name, email=None, role="hiker"))
            db.add(Review(user=author, trail=trails[slug], rating=rating, title=title, body=body, is_sample=True))
        db.add_all(Story(is_sample=True, **s) for s in SAMPLE_STORIES)

    db.commit()
    return True


def _make_admin(email: str) -> None:
    from .db import SessionLocal

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if user is None:
            raise SystemExit(f"No account with email {email}. Sign up first.")
        user.role = "admin"
        db.commit()
        print(f"{email} is now an admin.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--make-admin", metavar="EMAIL")
    args = parser.parse_args()
    if args.make_admin:
        _make_admin(args.make_admin)
    else:
        parser.print_help()
