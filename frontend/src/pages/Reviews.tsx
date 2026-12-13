import { useEffect, useState } from "react";

import { Stars } from "../components/Marks";
import { PageHero } from "../components/PageHero";
import { ReviewCard } from "../components/ReviewCard";
import { Empty, ErrorState, Loading } from "../components/ui";
import { useReviews, useStats } from "../lib/queries";

export default function Reviews() {
  const [min, setMin] = useState(1);
  const { data: reviews, isLoading, error, refetch } = useReviews({ limit: 100, min_rating: min });
  const { data: stats } = useStats();

  useEffect(() => {
    document.title = "Reviews | Bangladesh Hikes";
  }, []);

  return (
    <>
      <PageHero mediaId="kids-2" title="What hikers say" lede="Reviews from people who walked with us. Booked reviewers are marked." />
      <section className="paper section-tight">
        <div className="wrap">
          <div className="reviews-top">
            {stats?.average_rating && (
              <p className="big-score">
                <span className="wide">{stats.average_rating.toFixed(1)}</span>
                <Stars value={stats.average_rating} size={22} />
              </p>
            )}
            <div className="filter-regions" role="group" aria-label="Minimum rating">
              {[1, 4, 5].map((n) => (
                <button key={n} type="button" className="pill" aria-pressed={min === n} onClick={() => setMin(n)}>
                  {n === 1 ? "All ratings" : n === 5 ? "5 stars only" : "4 stars and up"}
                </button>
              ))}
            </div>
          </div>
          {isLoading && <Loading label="Loading reviews" />}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {reviews?.length === 0 && <Empty title="No reviews match" />}
          <div className="review-columns">
            {reviews?.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
