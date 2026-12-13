import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router";

import { PageHero } from "../components/PageHero";
import { Ticket } from "../components/Ticket";
import { Empty, ErrorState, Loading } from "../components/ui";
import { parseDate } from "../lib/format";
import { useDepartures, useRegions } from "../lib/queries";
import type { Departure } from "../lib/types";

function groupByMonth(deps: Departure[]): [string, Departure[]][] {
  const groups = new Map<string, Departure[]>();
  for (const d of deps) {
    const label = parseDate(d.start_date).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    groups.set(label, [...(groups.get(label) ?? []), d]);
  }
  return [...groups.entries()];
}

export default function Departures() {
  const [params, setParams] = useSearchParams();
  const region = params.get("region") ?? "";
  const { data: regions = [] } = useRegions();
  const { data: deps, isLoading, error, refetch } = useDepartures({ region: region || undefined });
  const groups = useMemo(() => groupByMonth(deps ?? []), [deps]);

  useEffect(() => {
    document.title = "Departures | Bangladesh Hikes";
  }, []);

  return (
    <>
      <PageHero
        mediaId="night-train-2"
        brushWord="Leaving"
        title="Every trip starts on a platform"
        lede="All upcoming group departures from Dhaka. Book a seat now and pay once our team confirms."
      />
      <section className="paper section-tight">
        <div className="wrap">
          <div className="filter-regions" role="group" aria-label="Filter by region">
            <button type="button" className="pill" aria-pressed={!region} onClick={() => setParams({}, { replace: true })}>
              Everywhere
            </button>
            {regions
              .filter((r) => r.status === "open")
              .map((r) => (
                <button
                  key={r.slug}
                  type="button"
                  className="pill"
                  aria-pressed={region === r.slug}
                  onClick={() => setParams(region === r.slug ? {} : { region: r.slug }, { replace: true })}
                >
                  {r.name}
                </button>
              ))}
          </div>

          {isLoading && <Loading label="Loading departures" />}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {deps && deps.length === 0 && <Empty title="No departures here yet">New dates go up every month. Check back soon.</Empty>}

          {groups.map(([month, list]) => (
            <section key={month} className="month" aria-labelledby={`m-${month}`}>
              <h2 id={`m-${month}`} className="month-title">
                {month}
              </h2>
              <div className="ticket-list">
                {list.map((d) => (
                  <Ticket key={d.id} dep={d} compact />
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>
    </>
  );
}
