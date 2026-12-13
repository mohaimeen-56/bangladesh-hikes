import { useEffect } from "react";
import { Link } from "react-router";

import { Topo } from "../components/Topo";

export default function NotFound() {
  useEffect(() => {
    document.title = "Off the trail | Bangladesh Hikes";
  }, []);
  return (
    <div className="not-found">
      <Topo seed={5} peaks={2} className="not-found-topo" />
      <div className="wrap">
        <p className="brush not-found-word" aria-hidden="true">
          Off trail
        </p>
        <h1>This page isn't on our map</h1>
        <p className="lede muted">The link may be old, or the page moved. Head back to the trailhead.</p>
        <div className="not-found-actions">
          <Link to="/" className="btn btn-go">
            Back to the start
          </Link>
          <Link to="/trails" className="btn btn-ghost">
            Browse trails
          </Link>
        </div>
      </div>
    </div>
  );
}
