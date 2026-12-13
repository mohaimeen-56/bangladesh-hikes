import { useMemo, useRef } from "react";
import { Link } from "react-router";

import { Img } from "../../components/Img";
import { DifficultyMark } from "../../components/Marks";
import { metres, plural } from "../../lib/format";
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from "../../lib/motion";
import { useRegions, useTrails } from "../../lib/queries";

/**
 * The dive: one chapter per region, ordered from the highest ridge to sea level.
 * A sticky HUD carries an altimeter that counts down as you scroll and a neon
 * trail that draws itself between the stops.
 */
export function Descent() {
  const root = useRef<HTMLElement>(null);
  const altRef = useRef<HTMLSpanElement>(null);
  const { data: regions = [] } = useRegions();
  const { data: trails = [] } = useTrails();

  const stops = useMemo(
    () => regions.filter((r) => r.status === "open").sort((a, b) => b.elevation_m - a.elevation_m),
    [regions],
  );

  useGSAP(
    () => {
      if (!stops.length || prefersReducedMotion()) return;
      const chapters = gsap.utils.toArray<HTMLElement>(".chapter");
      const setAlt = (value: number) => {
        if (altRef.current) altRef.current.textContent = Math.round(value).toLocaleString("en-IN");
      };

      chapters.forEach((chapter, i) => {
        const from = stops[i].elevation_m;
        const to = stops[i + 1]?.elevation_m ?? from;
        ScrollTrigger.create({
          trigger: chapter,
          start: "top center",
          end: "bottom center",
          onUpdate: (self) => setAlt(from + (to - from) * self.progress),
          onEnter: () => chapter.classList.add("is-here"),
          onEnterBack: () => chapter.classList.add("is-here"),
          onLeave: () => chapter.classList.remove("is-here"),
          onLeaveBack: () => chapter.classList.remove("is-here"),
        });
        gsap.fromTo(
          chapter.querySelector(".chapter-bg"),
          { yPercent: -7, scale: 1.12 },
          { yPercent: 7, scale: 1.04, ease: "none", scrollTrigger: { trigger: chapter, start: "top bottom", end: "bottom top", scrub: true } },
        );
        gsap.fromTo(
          chapter.querySelector(".chapter-name"),
          { xPercent: i % 2 ? 6 : -6 },
          { xPercent: i % 2 ? -6 : 6, ease: "none", scrollTrigger: { trigger: chapter, start: "top bottom", end: "bottom top", scrub: true } },
        );
      });

      gsap.fromTo(
        ".descent-trail",
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: ".descent-chapters", start: "top center", end: "bottom center", scrub: 0.4 } },
      );
      ScrollTrigger.create({
        trigger: ".descent-chapters",
        start: "top 55%",
        end: "bottom 45%",
        onToggle: (self) => gsap.to(".descent-hud", { autoAlpha: self.isActive ? 1 : 0, duration: 0.35, overwrite: true }),
      });
    },
    { scope: root, dependencies: [stops.length] },
  );

  if (!stops.length) return <section className="descent descent-loading" aria-busy="true" />;

  return (
    <section ref={root} id="descent" className="descent" aria-labelledby="descent-title">
      <div className="wrap descent-intro">
        <h2 id="descent-title" className="descent-title">
          Bangladesh, top to bottom
        </h2>
        <p className="lede muted">
          Scroll from the {metres(stops[0].elevation_m)} ridge of Keokradong down to the mangroves at sea level. Every stop is
          a region we walk.
        </p>
      </div>

      <div className="descent-chapters">
        <div className="descent-hud" aria-hidden="true">
          <svg className="descent-rail" viewBox="0 0 40 1000" preserveAspectRatio="none">
            <path d="M20 0 C34 120 6 240 20 360 S34 620 20 760 S8 920 20 1000" className="descent-rail-bg" />
            <path d="M20 0 C34 120 6 240 20 360 S34 620 20 760 S8 920 20 1000" className="descent-trail" pathLength={1} />
          </svg>
          <div className="altimeter">
            <span className="altimeter-label">Altitude</span>
            <span className="altimeter-value wide">
              <span ref={altRef}>{stops[0].elevation_m.toLocaleString("en-IN")}</span>
              <small>m</small>
            </span>
          </div>
        </div>

        {stops.map((region, i) => {
          const regionTrails = trails.filter((t) => t.region.slug === region.slug);
          return (
            <article key={region.slug} className={`chapter chapter-${i % 2 ? "right" : "left"}`} aria-labelledby={`ch-${region.slug}`}>
              <div className="chapter-bg">
                <Img id={region.hero_media} alt="" sizes="100vw" />
              </div>
              <div className="chapter-shade" aria-hidden="true" />
              <p className="chapter-name brush" aria-hidden="true">
                {region.name}
              </p>
              <div className="wrap chapter-content">
                <div className="chapter-card">
                  <p className="chapter-elev">
                    <span className="wide">{metres(region.elevation_m)}</span> {region.elevation_note}
                  </p>
                  <h3 id={`ch-${region.slug}`}>
                    <span className="sr-only">{region.name}: </span>
                    {region.tagline}
                  </h3>
                  <p className="chapter-desc">{region.description}</p>
                  {regionTrails.length > 0 && (
                    <ul className="chapter-trails">
                      {regionTrails.map((t) => (
                        <li key={t.slug}>
                          <Link to={`/trails/${t.slug}`}>{t.name}</Link>
                          <span className="chapter-trail-meta">
                            <DifficultyMark level={t.difficulty} showLabel={false} /> {plural(t.days, "day")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link to={`/trails?region=${region.slug}`} className="link">
                    All {region.name} trails
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
