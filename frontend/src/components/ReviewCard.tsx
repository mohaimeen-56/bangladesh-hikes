import { Link } from "react-router";

import type { Review } from "../lib/types";
import { Stars } from "./Marks";

export function ReviewCard({ review, showTrail = true }: { review: Review; showTrail?: boolean }) {
  const date = new Date(review.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  return (
    <article className="review">
      <header className="review-head">
        <Stars value={review.rating} />
        {review.verified && <span className="chip chip-neon">Booked with us</span>}
        {review.is_sample && (
          <span className="chip chip-sample" title="Demo content. Replace with real reviews before launch.">
            Sample review
          </span>
        )}
      </header>
      <h3 className="review-title">{review.title}</h3>
      <p className="review-body">{review.body}</p>
      <footer className="review-foot">
        <span className="review-author">{review.author}</span>
        <span className="muted">
          {showTrail && (
            <>
              <Link to={`/trails/${review.trail_slug}`} className="link">
                {review.trail_name}
              </Link>
              ,{" "}
            </>
          )}
          {date}
        </span>
      </footer>
    </article>
  );
}
