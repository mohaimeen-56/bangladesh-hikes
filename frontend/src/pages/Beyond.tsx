import { useEffect } from "react";

import { Topo } from "../components/Topo";
import { BeyondGrid } from "./home/BeyondGrid";

export default function Beyond() {
  useEffect(() => {
    document.title = "Beyond Bangladesh | Bangladesh Hikes";
  }, []);

  return (
    <div className="beyond-page">
      <Topo seed={41} peaks={4} className="beyond-topo" />
      <div className="wrap">
        <h1 className="beyond-title">
          <span className="brush">Beyond</span>
          <span className="beyond-title-sub">Bangladesh</span>
        </h1>
        <p className="lede muted beyond-lede">
          Once our home trails are running smoothly, we'll take groups further: teahouse treks in Nepal, high lakes in Tibet,
          the Mongolian steppe and hut-to-hut routes in Europe. Pick where you'd go first.
        </p>
        <BeyondGrid />
      </div>
    </div>
  );
}
