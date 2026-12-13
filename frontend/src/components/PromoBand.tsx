import { Link } from "react-router";

import { shortDate } from "../lib/format";
import { useDepartures } from "../lib/queries";

/** Wine promotion band: the one-line wordmark scrolls past current early-bird offers. */
export function PromoBand() {
  const { data: deps = [] } = useDepartures();
  const offers = deps.filter((d) => d.current_price_bdt < d.price_bdt).slice(0, 4);
  const lines = offers.length
    ? offers.map((d) => `${d.early_bird_pct}% off ${d.trail_name}, book by ${shortDate(d.early_bird_until!)}`)
    : ["Groups of up to 16", "Permits and transport sorted", "Departures every week from Dhaka"];

  const run = (hidden: boolean) => (
    <div className="promo-run" aria-hidden={hidden || undefined}>
      {lines.map((text) => (
        <span key={text} className="promo-item">
          <img src="/brand/logo-line-cream.svg" alt="" width="260" height="23" />
          <span>{text}</span>
        </span>
      ))}
    </div>
  );

  return (
    <section className="promo" aria-label="Current offers">
      <div className="promo-track">
        {run(false)}
        {run(true)}
      </div>
      {offers.length > 0 && (
        <div className="wrap promo-cta">
          <Link to="/departures" className="btn btn-go btn-sm">
            See early-bird dates
          </Link>
        </div>
      )}
    </section>
  );
}
