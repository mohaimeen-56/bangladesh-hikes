import { useEffect, useMemo, useState } from "react";

import { Lightbox } from "../components/Lightbox";
import { Topo } from "../components/Topo";
import { ErrorState, Loading } from "../components/ui";
import { useMedia, useRegions } from "../lib/queries";
import type { MediaItem } from "../lib/types";

const THEMES: { value: MediaItem["theme"] | ""; label: string }[] = [
  { value: "", label: "Everything" },
  { value: "landscape", label: "Hills and fields" },
  { value: "water", label: "Rivers and sea" },
  { value: "people", label: "People we meet" },
  { value: "night", label: "After dark" },
];

export default function Gallery() {
  const { data: media, isLoading, error, refetch } = useMedia();
  const { data: regions = [] } = useRegions();
  const [theme, setTheme] = useState<string>("");
  const [region, setRegion] = useState<string>("");
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    document.title = "Gallery | Bangladesh Hikes";
  }, []);

  const shown = useMemo(
    () => (media ?? []).filter((m) => (!theme || m.theme === theme) && (!region || m.region_slug === region)),
    [media, theme, region],
  );

  return (
    <div className="gallery-page">
      <header className="gallery-head">
        <Topo seed={23} peaks={3} className="gallery-topo" />
        <div className="wrap">
          <h1 className="gallery-title">
            <span className="brush">Gallery</span>
          </h1>
          <p className="lede muted">
            Photos and clips from our walks: the hills, the chars, the boats and the people who put us up for the night.
          </p>
          <div className="gallery-filters">
            <div className="filter-regions" role="group" aria-label="Show">
              {THEMES.map((t) => (
                <button key={t.label} type="button" className="pill pill-dark" aria-pressed={theme === t.value} onClick={() => setTheme(t.value)}>
                  {t.label}
                </button>
              ))}
            </div>
            <label className="filter-control filter-dark">
              <span>Region</span>
              <select value={region} onChange={(e) => setRegion(e.target.value)}>
                <option value="">All regions</option>
                {regions
                  .filter((r) => r.status === "open")
                  .map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <p className="result-count" aria-live="polite">
            {media ? `${shown.length} of ${media.length}` : ""}
          </p>
        </div>
      </header>

      <div className="wrap">
        {isLoading && <Loading label="Loading photos" />}
        {error && <ErrorState error={error} onRetry={() => refetch()} />}
        <div className="masonry">
          {shown.map((m, i) => (
            <button key={m.key} type="button" className="masonry-item" onClick={() => setOpen(i)}>
              <img
                src={m.src_small}
                alt={m.caption || m.title}
                width={m.width}
                height={m.height}
                loading={i < 6 ? "eager" : "lazy"}
                decoding="async"
              />
              {m.kind === "video" && (
                <span className="masonry-play" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path d="M8 5v14l11-7z" fill="currentColor" />
                  </svg>
                </span>
              )}
              <span className="masonry-caption">
                <strong>{m.title}</strong>
                {m.kind === "video" && <span> Video</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <Lightbox items={shown} index={open} onChange={setOpen} />
    </div>
  );
}
