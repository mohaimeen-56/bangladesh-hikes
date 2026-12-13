import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

import { PageHero } from "../components/PageHero";
import { TrailCard } from "../components/TrailCard";
import { Empty, ErrorState, Loading } from "../components/ui";
import { DIFFICULTY } from "../lib/format";
import { useRegions, useTrails, type TrailFilters } from "../lib/queries";
import type { Difficulty } from "../lib/types";

const LENGTHS = [
  { value: "", label: "Any length" },
  { value: "1", label: "Day trips" },
  { value: "2", label: "Up to 2 days" },
  { value: "3", label: "Up to 3 days" },
  { value: "5", label: "Up to 5 days" },
];

const SORTS = [
  { value: "featured", label: "Our picks first" },
  { value: "price", label: "Price, low to high" },
  { value: "days", label: "Shortest first" },
  { value: "difficulty", label: "Easiest first" },
  { value: "rating", label: "Best rated" },
];

export default function Trails() {
  const [params, setParams] = useSearchParams();
  const { data: regions = [] } = useRegions();
  const [query, setQuery] = useState(params.get("q") ?? "");

  const filters: TrailFilters = {
    region: params.get("region") ?? undefined,
    difficulty: params.get("difficulty") ?? undefined,
    q: params.get("q") ?? undefined,
    max_days: params.get("max_days") ? Number(params.get("max_days")) : undefined,
    sort: params.get("sort") ?? "featured",
  };
  const { data: trails, isLoading, error, refetch, isFetching } = useTrails(filters);

  const set = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  useEffect(() => {
    document.title = "Trails | Bangladesh Hikes";
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if ((params.get("q") ?? "") !== query.trim()) set("q", query.trim());
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const open = regions.filter((r) => r.status === "open");
  const hasFilters = Boolean(filters.region || filters.difficulty || filters.q || filters.max_days);

  return (
    <>
      <PageHero
        mediaId="ridge-walker"
        brushWord="Trails"
        title="Trails across Bangladesh"
        lede="Hill-tract ridges, river canyons, swamp forest, island chars and mangroves. Filter by region, effort and time."
        position="center 35%"
      />

      <section className="section-tight paper trails-page">
        <div className="wrap">
          <div className="filters" role="search">
            <div className="filter-regions" role="group" aria-label="Region">
              <button type="button" className="pill" aria-pressed={!filters.region} onClick={() => set("region", "")}>
                All regions
              </button>
              {open.map((r) => (
                <button
                  key={r.slug}
                  type="button"
                  className="pill"
                  aria-pressed={filters.region === r.slug}
                  onClick={() => set("region", filters.region === r.slug ? "" : r.slug)}
                >
                  {r.name}
                </button>
              ))}
            </div>
            <div className="filter-row">
              <label className="filter-control">
                <span>Effort</span>
                <select value={filters.difficulty ?? ""} onChange={(e) => set("difficulty", e.target.value)}>
                  <option value="">Any effort</option>
                  {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                    <option key={d} value={d}>
                      {DIFFICULTY[d].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="filter-control">
                <span>Length</span>
                <select value={params.get("max_days") ?? ""} onChange={(e) => set("max_days", e.target.value)}>
                  {LENGTHS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="filter-control">
                <span>Sort</span>
                <select value={filters.sort} onChange={(e) => set("sort", e.target.value)}>
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="filter-control filter-search">
                <span>Search</span>
                <input type="search" value={query} placeholder="Waterfall, lake, mangrove" onChange={(e) => setQuery(e.target.value)} />
              </label>
            </div>
          </div>

          <p className="result-count" aria-live="polite">
            {trails ? `${trails.length} ${trails.length === 1 ? "trail" : "trails"}` : ""}
            {isFetching && !isLoading ? ", updating" : ""}
          </p>

          {isLoading && <Loading label="Loading trails" />}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {trails && trails.length === 0 && (
            <Empty title="No trails match those filters">
              {hasFilters && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setQuery("");
                    setParams({}, { replace: true });
                  }}
                >
                  Clear filters
                </button>
              )}
            </Empty>
          )}
          {trails && trails.length > 0 && (
            <div className="trail-grid">
              {trails.map((t) => (
                <TrailCard key={t.slug} trail={t} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
