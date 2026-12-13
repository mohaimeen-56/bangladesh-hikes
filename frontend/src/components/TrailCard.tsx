import { Link } from "react-router";

import { bdt, km, metres, plural, shortDate } from "../lib/format";
import type { TrailCard as Trail } from "../lib/types";
import { Img } from "./Img";
import { DifficultyMark, Stars } from "./Marks";

export function TrailCard({ trail }: { trail: Trail }) {
  const next = trail.next_departure;
  return (
    <article className="trail-card">
      <div className="trail-card-media">
        <Img id={trail.cover_media} alt="" sizes="(min-width: 1100px) 30vw, (min-width: 700px) 45vw, 92vw" />
        <DifficultyMark level={trail.difficulty} />
      </div>
      <div className="trail-card-body">
        <p className="trail-card-region">{trail.region.name}</p>
        <h3 className="trail-card-title">
          <Link to={`/trails/${trail.slug}`} className="stretched">
            {trail.name}
          </Link>
        </h3>
        <p className="trail-card-summary">{trail.summary}</p>
        <dl className="trail-stats">
          <div>
            <dt>Distance</dt>
            <dd>{km(trail.distance_km)}</dd>
          </div>
          <div>
            <dt>Climb</dt>
            <dd>{metres(trail.elevation_gain_m)}</dd>
          </div>
          <div>
            <dt>Length</dt>
            <dd>{plural(trail.days, "day")}</dd>
          </div>
        </dl>
        <div className="trail-card-foot">
          {trail.rating ? (
            <span className="trail-card-rating">
              <Stars value={trail.rating} size={14} />
              <span>{trail.review_count}</span>
            </span>
          ) : (
            <span className="muted">No reviews yet</span>
          )}
          <span className="trail-card-next">
            {next ? (
              <>
                From <strong>{bdt(trail.from_price_bdt ?? next.current_price_bdt)}</strong>, next {shortDate(next.start_date)}
              </>
            ) : (
              "No dates yet"
            )}
          </span>
        </div>
      </div>
    </article>
  );
}
