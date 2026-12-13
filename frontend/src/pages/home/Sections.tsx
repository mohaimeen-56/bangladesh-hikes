import { useState } from "react";
import { Link } from "react-router";

import { Lightbox } from "../../components/Lightbox";
import { Stars } from "../../components/Marks";
import { ReviewCard } from "../../components/ReviewCard";
import { Ticket } from "../../components/Ticket";
import { Topo } from "../../components/Topo";
import { VideoBackdrop } from "../../components/VideoBackdrop";
import { useDepartures, useMedia, useReviews, useStats } from "../../lib/queries";

export function LeavingSoon() {
  const { data: deps = [], isLoading } = useDepartures();
  const upcoming = deps.slice(0, 6);
  return (
    <section className="section paper leaving" aria-labelledby="leaving-title">
      <Topo seed={11} className="paper-topo" />
      <div className="wrap leaving-head">
        <h2 id="leaving-title" className="section-title">
          Leaving soon
        </h2>
        <p className="muted">Seats are held the moment you book. Pay when our team confirms.</p>
        <Link to="/departures" className="btn btn-ghost btn-sm">
          Full calendar
        </Link>
      </div>
      <div className="leaving-track" tabIndex={0} aria-label="Upcoming departures, scroll sideways" aria-busy={isLoading}>
        {upcoming.map((d) => (
          <Ticket key={d.id} dep={d} />
        ))}
      </div>
    </section>
  );
}

const WAYS = [
  { title: "Small groups", text: "Ten to sixteen people, so the trail and the villages stay quiet." },
  { title: "Everything sorted", text: "Night buses, launches, jeeps, boats, army permits and homestays are booked before you arrive." },
  { title: "Local people lead", text: "Guides from the paras and chars walk with us, and their villages are paid fairly for food and beds." },
];

export function NightShift() {
  return (
    <section className="night" aria-labelledby="night-title">
      <VideoBackdrop id="night-trail" label="Hikers walking a forest trail before dawn with headlamps" className="night-video" />
      <div className="night-shade" aria-hidden="true" />
      <div className="wrap night-content">
        <h2 id="night-title" className="section-title">
          Some trails start at 3 a.m.
        </h2>
        <p className="lede">Early starts beat the heat, catch the cloud sea and keep river crossings safe. This is how every trip runs.</p>
        <dl className="night-ways">
          {WAYS.map((w) => (
            <div key={w.title}>
              <dt>{w.title}</dt>
              <dd>{w.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Voices() {
  const { data: reviews = [] } = useReviews({ limit: 4, min_rating: 4 });
  const { data: stats } = useStats();
  if (!reviews.length) return null;
  const [lead, ...rest] = reviews;
  return (
    <section className="section paper voices" aria-labelledby="voices-title">
      <div className="wrap voices-grid">
        <div className="voices-lead">
          <h2 id="voices-title" className="section-title">
            From the trail
          </h2>
          {stats?.average_rating && (
            <p className="voices-score">
              <span className="wide">{stats.average_rating.toFixed(1)}</span>
              <Stars value={stats.average_rating} size={20} />
            </p>
          )}
          <blockquote className="voices-quote">
            <p>{lead.body}</p>
            <footer>
              {lead.author}, {lead.trail_name}
              {lead.is_sample && <span className="chip chip-sample">Sample review</span>}
            </footer>
          </blockquote>
          <Link to="/reviews" className="link">
            Read every review
          </Link>
        </div>
        <div className="voices-list">
          {rest.slice(0, 3).map((r) => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function CollectionTeaser() {
  const { data: media = [] } = useMedia();
  const [open, setOpen] = useState<number | null>(null);
  const picks = ["cloud-sea", "char-herder", "para-boy", "boats-2", "ridge-walker", "dusk-2", "hill-elder", "night-train-2"]
    .map((key) => media.find((m) => m.key === key))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  if (!picks.length) return null;

  return (
    <section className="section collection" aria-labelledby="collection-title">
      <div className="wrap collection-head">
        <h2 id="collection-title" className="section-title">
          Shot on the trail
        </h2>
        <p className="muted">Every photo here was taken on one of our walks. Tap one to look closer.</p>
      </div>
      <div className="wrap mosaic">
        {picks.map((m, i) => (
          <button key={m.key} type="button" className={`mosaic-tile mosaic-${i}`} onClick={() => setOpen(i)}>
            <img src={m.src_small} alt={m.caption || m.title} width={m.width} height={m.height} loading="lazy" decoding="async" />
            <span className="mosaic-caption">{m.title}</span>
          </button>
        ))}
      </div>
      <div className="wrap collection-foot">
        <Link to="/gallery" className="btn btn-ghost">
          Open the full gallery
        </Link>
      </div>
      <Lightbox items={picks} index={open} onChange={setOpen} />
    </section>
  );
}
