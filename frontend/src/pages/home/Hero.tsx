import { useRef } from "react";
import { Link } from "react-router";

import { VideoBackdrop } from "../../components/VideoBackdrop";
import { leavesIn, seatsLabel } from "../../lib/format";
import { gsap, prefersReducedMotion, useGSAP } from "../../lib/motion";
import { useNextDeparture } from "../../lib/queries";

export function Hero() {
  const root = useRef<HTMLElement>(null);
  const { data: next } = useNextDeparture();

  // The page's one orchestrated moment: the brush lines wipe in like a stroke, then the rest settles.
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .from(".hero-line", { clipPath: "inset(0 100% 0 0)", duration: 1.15, stagger: 0.22 })
        .from(".hero-reveal", { autoAlpha: 0, y: 18, duration: 0.7, stagger: 0.1 }, "-=0.55")
        .from(".hero-cue", { autoAlpha: 0, duration: 0.6 }, "-=0.2");
    },
    { scope: root },
  );

  return (
    <section ref={root} className="hero">
      <VideoBackdrop id="bandarban-falls" label="A waterfall in the Bandarban forest" className="hero-video" />
      <div className="hero-shade" aria-hidden="true" />

      <div className="wrap hero-content">
        <h1 className="hero-title">
          <span className="sr-only">Bangladesh Hikes. From the cloud line to the tide line.</span>
          <span className="hero-line brush" aria-hidden="true">
            From the cloud line
          </span>
          <span className="hero-line brush" aria-hidden="true">
            to the tide line
          </span>
        </h1>
        <p className="hero-sub lede hero-reveal">
          Small-group treks across Bandarban, Sylhet, Bhola and the Sundarbans. Pick a trail, take a seat, and we handle
          the buses, boats, permits and paras.
        </p>
        <div className="hero-actions hero-reveal">
          <Link to="/departures" className="btn btn-go">
            See upcoming departures
          </Link>
          <Link to="/trails" className="btn btn-ghost">
            Browse all trails
          </Link>
        </div>
        {next && (
          <Link to={`/book/${next.id}`} className="hero-next hero-reveal">
            <span className="hero-next-pulse" aria-hidden="true" />
            <span>
              <strong>{leavesIn(next.start_date)}</strong> {next.trail_name}
            </span>
            <span className="hero-next-seats">{seatsLabel(next.seats_left)}</span>
          </Link>
        )}
      </div>

      <a href="#descent" className="hero-cue">
        <span>Scroll down the country</span>
        <svg viewBox="0 0 24 40" width="18" height="30" aria-hidden="true">
          <path d="M12 2v34M4 28l8 8 8-8" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </a>
    </section>
  );
}
