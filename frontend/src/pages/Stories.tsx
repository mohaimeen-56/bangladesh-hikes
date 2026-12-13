import { useEffect } from "react";
import { Link, useParams } from "react-router";

import { Img } from "../components/Img";
import { PageHero } from "../components/PageHero";
import { Empty, ErrorState, Loading } from "../components/ui";
import { km, longDate, plural } from "../lib/format";
import { useRegions, useStories, useStory } from "../lib/queries";
import type { StoryCard } from "../lib/types";

function StoryStats({ story }: { story: StoryCard }) {
  return (
    <dl className="story-stats">
      <div>
        <dt>Hikers</dt>
        <dd className="wide">{story.hikers}</dd>
      </div>
      <div>
        <dt>Walked</dt>
        <dd className="wide">{km(story.distance_km)}</dd>
      </div>
      <div>
        <dt>Length</dt>
        <dd className="wide">{plural(story.days, "day")}</dd>
      </div>
    </dl>
  );
}

export default function Stories() {
  const { data: stories, isLoading, error, refetch } = useStories();
  useEffect(() => {
    document.title = "Trip stories | Bangladesh Hikes";
  }, []);

  return (
    <>
      <PageHero
        mediaId="dusk-1"
        brushWord="Stories"
        title="Trips we've walked"
        lede="Notes and photos from past groups. The newest trip is at the top."
      />
      <section className="paper section-tight">
        <div className="wrap">
          {isLoading && <Loading label="Loading stories" />}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {stories?.length === 0 && <Empty title="No stories yet" />}
          <ol className="timeline">
            {stories?.map((s) => (
              <li key={s.slug} className="timeline-item">
                <time dateTime={s.happened_on} className="timeline-date">
                  {longDate(s.happened_on)}
                </time>
                <article className="story-card">
                  <Link to={`/stories/${s.slug}`} className="story-card-media" tabIndex={-1} aria-hidden="true">
                    <Img id={s.cover_media} alt="" sizes="(min-width: 900px) 45vw, 92vw" />
                  </Link>
                  <div className="story-card-body">
                    <h2>
                      <Link to={`/stories/${s.slug}`}>{s.title}</Link>
                    </h2>
                    <p>{s.summary}</p>
                    <StoryStats story={s} />
                    {s.is_sample && <span className="chip chip-sample">Sample story</span>}
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

export function StoryPage() {
  const { slug = "" } = useParams();
  const { data: story, isLoading, error } = useStory(slug);
  const { data: regions = [] } = useRegions();

  useEffect(() => {
    if (story) document.title = `${story.title} | Bangladesh Hikes`;
  }, [story]);

  if (isLoading) return <div className="page-pad"><Loading label="Loading story" /></div>;
  if (error || !story) {
    return (
      <div className="page-pad wrap">
        <Empty title="We couldn't find that story">
          <Link to="/stories" className="btn btn-ghost">
            All stories
          </Link>
        </Empty>
      </div>
    );
  }
  const region = regions.find((r) => r.slug === story.region_slug);

  return (
    <article>
      <PageHero mediaId={story.cover_media} title={story.title} lede={story.summary}>
        <p className="story-date">
          <time dateTime={story.happened_on}>{longDate(story.happened_on)}</time>
          {region && <> in {region.name}</>}
        </p>
      </PageHero>
      <section className="paper section-tight">
        <div className="wrap story-layout">
          <div className="prose story-body">
            {story.is_sample && <p className="chip chip-sample">Sample story: replace with your own trip notes</p>}
            {story.body.map((para) => (
              <p key={para}>{para}</p>
            ))}
          </div>
          <aside>
            <StoryStats story={story} />
            {region && (
              <Link to={`/trails?region=${region.slug}`} className="btn btn-go">
                Walk in {region.name}
              </Link>
            )}
          </aside>
        </div>
        <div className="wrap story-gallery">
          {story.gallery.map((key) => (
            <Img key={key} id={key} alt="" sizes="(min-width: 900px) 30vw, 46vw" />
          ))}
        </div>
      </section>
    </article>
  );
}
