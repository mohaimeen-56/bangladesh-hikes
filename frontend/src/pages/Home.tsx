import { useEffect } from "react";

import { PromoBand } from "../components/PromoBand";
import { BeyondGrid } from "./home/BeyondGrid";
import { Descent } from "./home/Descent";
import { Hero } from "./home/Hero";
import { CollectionTeaser, LeavingSoon, NightShift, Voices } from "./home/Sections";

export default function Home() {
  useEffect(() => {
    document.title = "Bangladesh Hikes: small-group treks across Bangladesh";
  }, []);

  return (
    <>
      <Hero />
      <Descent />
      <LeavingSoon />
      <PromoBand />
      <NightShift />
      <Voices />
      <CollectionTeaser />
      <section className="section beyond-section" aria-labelledby="beyond-title">
        <div className="wrap">
          <h2 id="beyond-title" className="section-title">
            Beyond the border
          </h2>
          <p className="lede muted beyond-lede">
            Nepal, Tibet, Mongolia and Europe are next on our map. No dates yet, but the list goes first.
          </p>
          <BeyondGrid headingLevel={3} />
        </div>
      </section>
    </>
  );
}
