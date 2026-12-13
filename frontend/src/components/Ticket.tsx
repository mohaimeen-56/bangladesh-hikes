import { Link } from "react-router";

import { bdt, dateRange, leavesIn, parseDate, plural, shortDate } from "../lib/format";
import type { Departure } from "../lib/types";
import { DifficultyMark, SeatsBar } from "./Marks";

/** A departure drawn as a perforated ticket: trip on the left, date stub in wine on the right. */
export function Ticket({ dep, compact = false }: { dep: Departure; compact?: boolean }) {
  const start = parseDate(dep.start_date);
  const discounted = dep.current_price_bdt < dep.price_bdt;
  const full = dep.seats_left === 0;

  return (
    <article className={`ticket ${compact ? "ticket-compact" : ""}`}>
      <div className="ticket-main">
        <p className="ticket-region">{dep.region_name}</p>
        <h3 className="ticket-title">
          <Link to={`/trails/${dep.trail_slug}`}>{dep.trail_name}</Link>
        </h3>
        <p className="ticket-dates">
          {dateRange(dep.start_date, dep.end_date)}, {plural(dep.days, "day")}
        </p>
        <div className="ticket-meta">
          <DifficultyMark level={dep.difficulty} />
          <SeatsBar left={dep.seats_left} total={dep.seats_total} />
        </div>
        <p className="ticket-price">
          {discounted && <s aria-label={`Was ${bdt(dep.price_bdt)}`}>{bdt(dep.price_bdt)}</s>}
          <strong>{bdt(dep.current_price_bdt)}</strong>
          <span className="muted"> per person</span>
        </p>
        {discounted && dep.early_bird_until && (
          <p className="ticket-early">
            Early bird, {dep.early_bird_pct}% off until {shortDate(dep.early_bird_until)}
          </p>
        )}
      </div>
      <div className="ticket-stub">
        <p className="ticket-day wide" aria-hidden="true">
          {start.getDate()}
        </p>
        <p className="ticket-month">{start.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</p>
        <p className="ticket-leaves">{leavesIn(dep.start_date)}</p>
        {full ? (
          <span className="btn btn-sm ticket-cta" aria-disabled="true">
            Full
          </span>
        ) : (
          <Link to={`/book/${dep.id}`} className="btn btn-sm ticket-cta">
            Book seats
          </Link>
        )}
      </div>
    </article>
  );
}
