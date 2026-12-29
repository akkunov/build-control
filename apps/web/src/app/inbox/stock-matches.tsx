import Link from "next/link";
import { useEffect, useState } from "react";
import { access } from "../login/auth-request";
import type { Snapshot } from "./home-model";
import type { homeLabels } from "./overview";
import s from "./overview.module.css";

type Result = { location: string; title: string; detail: string };
export function StockMatches({
  tenant,
  term,
  scope,
  snapshot,
  empty,
  labels,
}: {
  tenant: string;
  term: string;
  scope: string;
  snapshot: Snapshot;
  empty: boolean;
  labels: (typeof homeLabels)["ru"];
}) {
  const [state, set] = useState<{
    source: Snapshot;
    query: string;
    scope: string;
    rows: Result[] | null;
  }>();
  useEffect(() => {
    const c = new AbortController();
    async function search() {
      const rows: Result[] = [];
      const allowed = new Set(
        snapshot.resources.filter((w) => w.hasLocations).map((w) => w.id),
      );
      for (const report of ["R01", "R06", "R03"] as const) {
        if (!allowed.size || rows.length >= 20) break;
        const result = await access.queryReports(
          { tenantId: tenant, report },
          c.signal,
        );
        c.signal.throwIfAborted();
        if (!result.ok) throw Error();
        const locations = new Map(
          result.data.locations
            .filter(
              (l) =>
                allowed.has(l.warehouseId) && (!scope || scope === l.projectId),
            )
            .map((l) => [l.id, l]),
        );
        for (const row of result.data.rows) {
          const place = locations.get(row.locationId);
          if (!place) continue;
          const doc = row.documents.find((d) =>
            d.ref.toLowerCase().includes(term),
          )?.ref;
          const title = [row.material, row.asset, doc]
            .filter(Boolean)
            .join(" · ");
          if (
            !title.toLowerCase().includes(term) ||
            rows.some((r) => r.location === place.id && r.title === title)
          )
            continue;
          rows.push({
            location: place.id,
            title,
            detail: [place.warehouse, place.name].join(" · "),
          });
          if (rows.length >= 20) break;
        }
      }
      return rows;
    }
    const timer = setTimeout(() => {
      void search().then(
        (rows) => {
          if (!c.signal.aborted)
            set({ source: snapshot, query: term, scope, rows });
        },
        () => {
          if (!c.signal.aborted)
            set({ source: snapshot, query: term, scope, rows: null });
        },
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [snapshot, scope, tenant, term]);
  if (
    !state ||
    state.source !== snapshot ||
    state.scope !== scope ||
    state.query !== term
  )
    return <p>{labels.loading}</p>;
  if (!state.rows) return <p role="alert">{labels.loadError}</p>;
  if (empty && !state.rows.length) return <p role="status">{labels.missing}</p>;
  return (
    <>
      {state.rows.map((r) => (
        <Link
          className={s.line}
          prefetch={false}
          key={r.location + r.title}
          href={
            "/storage?tenant=" +
            encodeURIComponent(tenant) +
            "&source=" +
            r.location
          }
        >
          <span className={s.text}>
            <strong>{r.title}</strong>
            <small>{r.detail}</small>
          </span>
        </Link>
      ))}
    </>
  );
}
