import { useState } from "react";

import { WaitlistForm, type Destination } from "../../components/WaitlistForm";
import { media } from "../../lib/media";
import { useRegions } from "../../lib/queries";

export function BeyondGrid({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const { data: regions = [] } = useRegions();
  const places = regions.filter((r) => r.status === "coming_soon");
  const [chosen, setChosen] = useState<Destination>("nepal");
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <div className="beyond">
      <ul className="beyond-grid">
        {places.map((p) => (
          <li key={p.slug}>
            <button
              type="button"
              className={`poster ${chosen === p.slug ? "is-chosen" : ""}`}
              aria-pressed={chosen === p.slug}
              onClick={() => setChosen(p.slug as Destination)}
            >
              <img src={media(p.hero_media).src} alt="" width="900" height="1200" loading="lazy" />
              <span className="poster-text">
                <Heading className="poster-name brush">{p.name}</Heading>
                <span className="poster-tagline">{p.tagline}</span>
                <span className="poster-when">Planned for a later season</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="beyond-form">
        <p>
          Get the first email when <strong>{places.find((p) => p.slug === chosen)?.name ?? "these trips"}</strong> opens. Pick a
          poster to switch.
        </p>
        <WaitlistForm
          key={chosen}
          destination={chosen}
          label={`Email for ${chosen} updates`}
          button="Tell me first"
          done="You're on the list. We'll email you before anyone else hears."
        />
      </div>
    </div>
  );
}
