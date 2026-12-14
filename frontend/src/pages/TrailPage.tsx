import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";

import { ElevationProfile } from "../components/ElevationProfile";
import { FormError, TextArea, Field } from "../components/Field";
import { Img } from "../components/Img";
import { Lightbox } from "../components/Lightbox";
import { DifficultyMark, PeakMark, Stars } from "../components/Marks";
import { ReviewCard } from "../components/ReviewCard";
import { Ticket } from "../components/Ticket";
import { useToast } from "../components/Toast";
import { Empty, ErrorState, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { DIFFICULTY, km, metres, plural } from "../lib/format";
import { useMe, useMedia, useMyReviews, useToggleSave, useTrail, useTrailReviews } from "../lib/queries";
import type { Review, TrailDetail } from "../lib/types";

function PackingList({ slug, items }: { slug: string; items: string[] }) {
  const storageKey = `bh-pack-${slug}`;
  const [packed, setPacked] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const toggle = (item: string) => {
    const next = packed.includes(item) ? packed.filter((p) => p !== item) : [...packed, item];
    setPacked(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const done = items.filter((i) => packed.includes(i)).length;
  return (
    <div className="pack">
      <div className="pack-head">
        <h2 className="block-title">Packing list</h2>
        <p className="muted" aria-live="polite">
          {done} of {items.length} packed
        </p>
      </div>
      <div className="pack-bar" aria-hidden="true">
        <span style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
      </div>
      <ul className="pack-list">
        {items.map((item) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={packed.includes(item)} onChange={() => toggle(item)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="field-hint">Ticks are saved on this device.</p>
    </div>
  );
}

function ReviewForm({ trail, existing }: { trail: TrailDetail; existing?: Review }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState(existing?.rating ?? 5);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/trails/${trail.slug}/reviews`, { method: "POST", body: { rating, title, body } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["reviews"] }),
        qc.invalidateQueries({ queryKey: ["my-reviews"] }),
        qc.invalidateQueries({ queryKey: ["trail", trail.slug] }),
      ]);
      toast(existing ? "Review updated" : "Review posted");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't post your review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="review-form" onSubmit={submit}>
      <h3>{existing ? "Update your review" : "Walked this trail? Review it"}</h3>
      <fieldset className="rating-input">
        <legend>Your rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? "on" : ""}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span className="sr-only">{plural(n, "star")}</span>
            <PeakMark size={26} />
          </label>
        ))}
      </fieldset>
      <Field label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120} />
      <TextArea
        label="Your review"
        hint="What was it like? What should the next group know?"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        required
        minLength={20}
        maxLength={2000}
        rows={5}
      />
      <FormError message={error} />
      <button type="submit" className="btn btn-go" disabled={busy}>
        {busy ? "Posting" : existing ? "Update review" : "Post review"}
      </button>
    </form>
  );
}

export default function TrailPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { data: trail, isLoading, error, refetch } = useTrail(slug);
  const { data: reviews = [] } = useTrailReviews(slug);
  const { data: me } = useMe();
  const { data: myReviews = [] } = useMyReviews(Boolean(me));
  const { data: allMedia = [] } = useMedia();
  const save = useToggleSave(slug);
  const [lightbox, setLightbox] = useState<number | null>(null);

  const gallery = useMemo(
    () => (trail?.gallery ?? []).map((key) => allMedia.find((m) => m.key === key)).filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [trail, allMedia],
  );

  useEffect(() => {
    if (trail) document.title = `${trail.name} | Bangladesh Hikes`;
  }, [trail]);

  if (isLoading) return <div className="page-pad"><Loading label="Loading trail" /></div>;
  if (error || !trail) {
    return (
      <div className="page-pad wrap">
        {error && (error as ApiError).status === 404 ? (
          <Empty title="We couldn't find that trail">
            <Link to="/trails" className="btn btn-ghost">
              Browse all trails
            </Link>
          </Empty>
        ) : (
          <ErrorState error={error} onRetry={() => refetch()} />
        )}
      </div>
    );
  }

  const mine = me ? myReviews.find((r) => r.trail_slug === trail.slug) : undefined;
  const breakdownTotal = Object.values(trail.rating_breakdown).reduce((a, b) => a + b, 0);

  function toggleSave() {
    if (!me) {
      navigate(`/signin?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    save.mutate(!trail!.saved, {
      onSuccess: ({ saved }) => toast(saved ? "Saved to your trails" : "Removed from saved trails"),
      onError: (err) => toast(err.message, "error"),
    });
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: trail!.name, text: trail!.summary, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  return (
    <article className="trail-page">
      <header className="trail-hero">
        <Img id={trail.cover_media} alt="" priority className="trail-hero-img" />
        <div className="trail-hero-shade" aria-hidden="true" />
        <p className="trail-hero-brush brush" aria-hidden="true">
          {trail.region.name}
        </p>
        <div className="wrap trail-hero-content">
          <Link to={`/trails?region=${trail.region.slug}`} className="trail-hero-region">
            {trail.region.name}
          </Link>
          <h1>{trail.name}</h1>
          <p className="lede">{trail.summary}</p>
          <dl className="trail-hero-stats">
            <div>
              <dt>Distance</dt>
              <dd className="wide">{km(trail.distance_km)}</dd>
            </div>
            <div>
              <dt>Total climb</dt>
              <dd className="wide">{metres(trail.elevation_gain_m)}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd className="wide">{plural(trail.days, "day")}</dd>
            </div>
            <div>
              <dt>Best season</dt>
              <dd>{trail.best_season}</dd>
            </div>
            <div>
              <dt>Effort</dt>
              <dd>
                <DifficultyMark level={trail.difficulty} />
              </dd>
            </div>
          </dl>
          <div className="trail-hero-actions">
            <a href="#dates" className="btn btn-go">
              Pick a date
            </a>
            <button type="button" className="btn btn-ghost" aria-pressed={trail.saved} onClick={toggleSave} disabled={save.isPending}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.1 4.5 6.9 4.5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.8 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21z"
                  fill={trail.saved ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
              </svg>
              {trail.saved ? "Saved" : "Save trail"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={share}>
              Share
            </button>
          </div>
        </div>
      </header>

      <section className="paper section-tight">
        <div className="wrap trail-overview">
          <div className="prose">
            <h2 className="block-title">About this trek</h2>
            <p>{trail.description}</p>
            <p className="muted">
              Starts from {trail.start_point}. {DIFFICULTY[trail.difficulty].note}
            </p>
            <ul className="highlights">
              {trail.highlights.map((h) => (
                <li key={h}>
                  <PeakMark size={16} />
                  {h}
                </li>
              ))}
            </ul>
          </div>
          <div className="trail-profile-panel">
            <h2 className="block-title">Up and down</h2>
            <ElevationProfile profile={trail.profile} days={trail.days} title={trail.name} />
          </div>
        </div>
      </section>

      <section className="section-tight navy">
        <div className="wrap trail-plan">
          <div>
            <h2 className="block-title">Day by day</h2>
            <ol className="itinerary">
              {trail.itinerary.map((day, i) => (
                <li key={day.title}>
                  <span className="itinerary-day wide">Day {i + 1}</span>
                  <h3>{day.title}</h3>
                  <p className="muted">{day.detail}</p>
                </li>
              ))}
            </ol>
          </div>
          <PackingList slug={trail.slug} items={trail.gear} />
        </div>
      </section>

      <section id="dates" className="paper section-tight">
        <div className="wrap">
          <h2 className="block-title">Dates and seats</h2>
          {trail.departures.length ? (
            <div className="ticket-list">
              {trail.departures.map((d) => (
                <Ticket key={d.id} dep={d} compact />
              ))}
            </div>
          ) : (
            <Empty title="No dates on the calendar yet">
              <p className="muted">Save this trail and we'll show it in your account when new dates open.</p>
            </Empty>
          )}
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="navy section-tight">
          <div className="wrap">
            <h2 className="block-title">From this trail</h2>
            <div className="strip">
              {gallery.map((m, i) => (
                <button key={m.key} type="button" className="strip-item" onClick={() => setLightbox(i)}>
                  <img src={m.src_small} alt={m.caption || m.title} width={m.width} height={m.height} loading="lazy" />
                </button>
              ))}
            </div>
          </div>
          <Lightbox items={gallery} index={lightbox} onChange={setLightbox} />
        </section>
      )}

      <section className="paper section-tight" aria-labelledby="reviews-title">
        <div className="wrap trail-reviews">
          <div className="trail-reviews-summary">
            <h2 id="reviews-title" className="block-title">
              Reviews
            </h2>
            {trail.rating ? (
              <>
                <p className="big-score">
                  <span className="wide">{trail.rating.toFixed(1)}</span>
                  <Stars value={trail.rating} size={20} />
                </p>
                <p className="muted">{plural(trail.review_count, "review")}</p>
                <ul className="breakdown">
                  {Object.entries(trail.rating_breakdown)
                    .sort(([a], [b]) => Number(b) - Number(a))
                    .map(([star, count]) => (
                      <li key={star}>
                        <span>{star}</span>
                        <span className="breakdown-bar" aria-hidden="true">
                          <span style={{ width: `${breakdownTotal ? (count / breakdownTotal) * 100 : 0}%` }} />
                        </span>
                        <span className="sr-only">
                          {plural(count, "review")} with {star} stars
                        </span>
                        <span aria-hidden="true">{count}</span>
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p className="muted">No reviews yet. Be the first.</p>
            )}
            {me ? (
              <ReviewForm key={mine?.id ?? "new"} trail={trail} existing={mine} />
            ) : (
              <p>
                <Link to={`/signin?next=${encodeURIComponent(location.pathname)}`} className="link">
                  Sign in to write a review
                </Link>
              </p>
            )}
          </div>
          <div className="trail-reviews-list">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} showTrail={false} />
            ))}
          </div>
        </div>
      </section>
    </article>
  );
}
