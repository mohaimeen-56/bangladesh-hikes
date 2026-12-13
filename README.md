# Bangladesh Hikes

A trekking-company website: people browse trails across Bangladesh, book seats on upcoming group departures, keep tickets in their account, read reviews and look through the photos and videos from past trips.

- **Frontend:** React 19 + TypeScript + Vite, React Router, TanStack Query, GSAP ScrollTrigger
- **Backend:** FastAPI + SQLAlchemy 2 (SQLite by default, PostgreSQL via `DATABASE_URL`)
- **Sign-in:** email and password, Google, Facebook, Instagram and TikTok (OAuth 2.0)
- **Email:** Gmail SMTP through an outbox table with retries (logged to the console until SMTP is set)

## What's on the site

| Page | What it does |
| --- | --- |
| Home | Video hero, then a scroll "descent" through Bandarban, Sylhet, Bhola and the Sundarbans with a live altimeter and a trail line that draws itself. Departures as tickets, a promotions band, a night-hike video, reviews, a photo mosaic and the "Beyond the border" waitlist. |
| Trails | Filter by region, effort and length, search and sort. |
| Trail page | Stats, elevation profile, day-by-day plan, a packing checklist saved on the device, dates with seats left and early-bird prices, gallery, reviews with a rating breakdown and a review form. |
| Departures | Every upcoming group trip, grouped by month and filterable by region. |
| Book | Seat stepper, contact and emergency details, live price with early-bird saving. Seats are held immediately and a confirmation email is sent. |
| Ticket | Boarding-pass ticket with QR code, add to calendar (.ics), print, cancel up to 3 days before. |
| Gallery | Masonry collection of every photo and clip with filters and a keyboard-friendly lightbox. |
| Stories | Timeline of past trips. |
| Account | Trips, saved trails, your reviews, profile, email confirmation, password, linked sign-in methods, sign out everywhere. |
| Team dashboard | `/admin`: booking queue with status changes (emails the hiker), publish departures, contact messages. |
| Beyond | Nepal, Tibet, Mongolia and Europe posters with a per-destination waitlist. |

## Run it locally

You need Python 3.11+ and Node 20+.

Backend (from the project root):

```powershell
cd backend
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

Frontend (second terminal):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The database is created and seeded with trails, departures (dated from today), media, and sample reviews and stories on first start. API docs are at http://localhost:8000/api/docs.

Until SMTP is configured, every email (verification links, reset links, tickets) is printed in the backend terminal, so you can click the links from there.

### Make yourself an admin

Sign up on the site, then:

```powershell
cd backend
python -m app.seed --make-admin you@example.com
```

Or put your address in `ADMIN_EMAILS` in `backend/.env`: it becomes admin once the email is confirmed.

## Email with Gmail

1. Turn on 2-Step Verification for the Google account that will send mail.
2. Create an App Password at https://myaccount.google.com/apppasswords.
3. In `backend/.env` set `SMTP_USER` (the Gmail address), `SMTP_PASSWORD` (the app password), `MAIL_FROM` and `TEAM_INBOX` (where new bookings and contact messages are copied).

A free Gmail account can send roughly 500 emails a day.

### Email with Brevo (use this on Render's free plan)

Render's free plan blocks SMTP ports, so Gmail SMTP can't send from there. Brevo sends over HTTPS instead and its free plan allows 300 emails a day.

1. Create a free account at brevo.com.
2. Under **Senders, Domains & Dedicated IPs**, add and verify the address that should appear as the sender (your Gmail address works).
3. Under **SMTP & API**, open **API keys** and create a key.
4. Set `BREVO_API_KEY` and `MAIL_FROM` (the verified address). Locally they go in `backend/.env`; on Render they go under **Environment**.

When `BREVO_API_KEY` is set, it's used instead of SMTP. Failed sends stay in `email_outbox` with the error and are retried when the backend restarts.

## Social sign-in

Each provider turns on as soon as its keys are in `backend/.env`. Buttons for providers without keys still show and explain that the option isn't switched on yet.

Register this redirect URI with every provider (replace the origin in production):

```
http://localhost:5173/api/auth/oauth/<provider>/callback
```

| Provider | Where | Notes |
| --- | --- | --- |
| Google | Google Cloud Console, APIs and Services, Credentials, OAuth client (Web) | Gives a verified email, so it links to an existing account with the same email. While the consent screen is in Testing mode, add testers by email. |
| Facebook | developers.facebook.com, app with Facebook Login | Email only if the person shares it. It never auto-links to an existing account, which prevents takeover. |
| Instagram | Meta app with "Instagram API with Instagram Login" | Works for professional (business/creator) accounts only, and returns no email. The old Basic Display API was shut down in December 2024. |
| TikTok | developers.tiktok.com, Login Kit for Web | Returns a display name and avatar, no email. |

People who sign in without an email are asked to add one in their account so tickets can reach them.

## Tests

```powershell
cd backend
python -m pytest -q
```

```powershell
cd frontend
npm test
```

The backend suite covers registration, login, verification and reset tokens, sessions, CSRF header, rate limits, every social sign-in path (new account, linking, email collisions, open redirects), bookings (seat limits, early-bird pricing, cancellation, privacy, admin confirmation) and the catalogue. The frontend suite covers formatting, error messages, calendar export, password rules and the chart components.

## Media and brand

- `tools/prepare_media.py` turns the files in `Shots/` into web-ready WebP photos (two sizes), splits the three-frame stills into separate photos, re-encodes the videos without audio and writes `frontend/src/data/media-manifest.json`. Add new shots to `Shots/`, add them to the script, run it, and add captions in `backend/app/seed.py`.
- `tools/brand_assets.py` recolours the supplied logos for dark and light backgrounds and converts the Shizenko font for the web.
- The four "Beyond" posters in `frontend/public/media/beyond/` are hand-drawn SVGs in the brand palette.

## Before you launch

- **Sample content:** reviews and stories marked "Sample" are demo material. Replace them with real ones, or set `SEED_DEMO_CONTENT=false` before the first start of the production database.
- **Font licence:** ShizenkoJapanDemo is a demo font ("All Rights Reserved"). Buy a commercial licence from the designer before using it on a public business site. It also has no digits or punctuation, so the site uses it only for words.
- **Facts to check:** trail distances, prices, meeting points and the "How every trip runs" copy are starting points written from public knowledge of these routes. Adjust them to your real operations.
- **Production settings:** `ENVIRONMENT=production`, a random `SECRET_KEY` of 32+ characters, `COOKIE_SECURE=true`, PostgreSQL in `DATABASE_URL`, and `FRONTEND_URL`/`OAUTH_REDIRECT_BASE` set to the real domain. Serve `frontend/dist` and proxy `/api` to FastAPI on the same origin so the session cookie stays first-party.

## Free deployment (Supabase + Render + Vercel)

The browser only ever talks to the Vercel address: `frontend/vercel.json` forwards `/api/*` to the Render backend, so the sign-in cookie stays first-party.

1. **Supabase (database).** Create a free project. Open **Connect**, copy the **Session pooler** URI (Render can't reach Supabase's IPv6-only direct address), and put your database password into it.
2. **Render (API).** Choose **New**, then **Blueprint**, then this repository. Render reads `render.yaml`. When asked:
   - Paste the Supabase URI into `DATABASE_URL`.
   - Set `FRONTEND_URL` to your Vercel address (step 3), for example `https://bangladesh-hikes.vercel.app`.
   - Leave the other values blank for now.

   Render generates `SECRET_KEY` itself. Tables and seed data are created on first start.
3. **Vercel (website).** Choose **Add New**, then **Project**, then import this repository. Set **Root Directory** to `frontend`; the framework is detected as Vite. Deploy.
4. If Render gave the service a different address than `bangladesh-hikes-api.onrender.com`, change the `destination` in `frontend/vercel.json` and push again.
5. If the Vercel address differs from what you put in `FRONTEND_URL`, update it in Render (**Environment**) and redeploy.
6. **Social sign-in in production.** Register `https://<your-vercel-address>/api/auth/oauth/<provider>/callback` with each provider, then add the keys in Render's **Environment** tab. Instagram and TikTok work here because the address is HTTPS.

Free-tier limits:
- The Render service sleeps after about 15 minutes without visitors, so the first request afterwards can take close to a minute.
- Supabase pauses a free project after a week without activity.
- Render's free instances block outbound SMTP ports. Set `BREVO_API_KEY` and `MAIL_FROM` in Render (see "Email with Brevo") so emails actually send.

## Project layout

```
backend/
  app/            FastAPI app: config, models, auth, OAuth, email, routers, seed
  tests/          pytest suite
frontend/
  public/         brand SVGs, fonts, processed media, Beyond posters
  src/            pages, components, styles, data hooks
tools/            media and brand asset scripts
Shots/, Font/, Bangladesh Hikes Logo items/   original assets
```

### Local test account

Created during development on the local SQLite database only: `demo.hiker@example.com` / `local-test-99`. Delete `backend/bdhikes.db` to start fresh.
