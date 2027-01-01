import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@build-control/ui";
import { access, AuthInterruption } from "../login/auth-request";
import { labels } from "./labels";
import s from "./catalog.module.css";

type Page = Extract<
  Awaited<ReturnType<typeof access.queryLibrary>>,
  { ok: true }
>["data"];
type Group = Page["categories"][number]["kind"];
type Filter = {
  group: Group | "all";
  category: string;
  query: string;
  cursors: string[];
};
const initial: Filter = { group: "all", category: "", query: "", cursors: [] };
const groups = ["all", "MATERIAL", "SUPPLY", "EQUIPMENT"] as const;

export function Library({
  tenant,
  language,
  panel,
  onDenied,
  onAdd,
  onUnit,
}: {
  tenant: string;
  language: keyof typeof labels;
  panel: RefObject<HTMLElement | null>;
  onDenied: () => void;
  onAdd: (code: string, edition: string) => void;
  onUnit: (unit: Page["units"][number]) => void;
}) {
  const l = labels[language];
  const [filter, setFilter] = useState(initial);
  const [query, setQuery] = useState("");
  const [unitList, showUnits] = useState(false);
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const results = useRef<HTMLHeadingElement>(null);
  const scroll = useRef(false);
  const { group, category, cursors } = filter;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      try {
        const after = cursors.at(-1);
        const result = await access.queryLibrary(
          {
            tenantId: tenant,
            language,
            ...(group !== "all" ? { kind: group } : {}),
            ...(category ? { category } : {}),
            query: filter.query,
            ...(after ? { after } : {}),
          },
          signal,
        );
        if (signal.aborted) return;
        if (!result.ok) {
          if (result.status === 401 || result.status === 403) return onDenied();
          throw new Error();
        }
        setPage(result.data);
      } catch (error) {
        if (signal.aborted) return;
        if (
          error instanceof AuthInterruption &&
          (error.state === "denied" || error.state === "expired")
        )
          return onDenied();
        setPage(null);
        setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [tenant, language, filter, group, category, cursors, onDenied]);
  useEffect(() => {
    if (!loading && scroll.current) {
      results.current?.focus({ preventScroll: true });
      results.current?.scrollIntoView({ block: "start" });
      scroll.current = false;
    }
  }, [loading]);
  function apply(next: Filter, move = false) {
    scroll.current = move;
    setFailed(false);
    setLoading(true);
    setFilter({ ...next });
  }
  function clear() {
    setQuery("");
    apply(initial);
  }
  const categories = new Map(
    page?.categories.map((row) => [row.code, row.name]),
  );
  const next = page?.next;
  return (
    <section className={s.library} ref={panel} tabIndex={-1}>
      <div className={s.card}>
        <div className={s.groups}>
          {groups.map((key) => (
            <button
              key={key}
              aria-pressed={!unitList && key === group}
              onClick={() => {
                showUnits(false);
                apply({ ...initial, group: key, query: query.trim() });
              }}
            >
              {l[key]}
              {page && (
                <span>
                  {key === "all"
                    ? page.size
                    : page.categories.reduce(
                        (n, row) => (row.kind === key ? n + row.count : n),
                        0,
                      )}
                </span>
              )}
            </button>
          ))}
          <button aria-pressed={unitList} onClick={() => showUnits(true)}>
            {l.units}
            {page && <span>{page.units.length}</span>}
          </button>
        </div>
        {!unitList && (
          <form
            className={s.lookup}
            onSubmit={(event) => {
              event.preventDefault();
              apply({ ...filter, query: query.trim(), cursors: [] });
            }}
          >
            <label>
              {l.librarySearch}
              <input
                type="search"
                maxLength={100}
                placeholder={l.example}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label>
              {l.category}
              <select
                value={category}
                onChange={(e) =>
                  apply({
                    ...filter,
                    category: e.target.value,
                    query: query.trim(),
                    cursors: [],
                  })
                }
              >
                <option value="">{l.all}</option>
                {page?.categories
                  .filter((row) => group === "all" || group === row.kind)
                  .map((row) => (
                    <option value={row.code} key={row.code}>
                      {row.name} · {row.count}
                    </option>
                  ))}
              </select>
            </label>
            <Button type="submit">{l.find}</Button>
          </form>
        )}
      </div>
      {loading ? (
        <p role="status">{l.busy}</p>
      ) : failed || !page ? (
        <div role="alert">
          {l.error} <button onClick={() => apply(filter)}>{l.retry}</button>{" "}
          <button onClick={clear}>{l.clear}</button>
        </div>
      ) : (
        <div className={s.card}>
          <div className={s.top}>
            <h2 tabIndex={-1} ref={results} aria-live="polite">
              {unitList ? l.units : l.found} ·{" "}
              {unitList ? page.units.length : page.total}
            </h2>
            {!unitList &&
              (category || query || filter.query || group !== "all") && (
                <button onClick={clear}>{l.clear}</button>
              )}
          </div>
          {!unitList && !page.items.length ? (
            <p className={s.empty}>{l.none}</p>
          ) : (
            <ul className={s.entries}>
              {unitList
                ? page.units.map((unit) => (
                    <li key={unit.symbol}>
                      <div>
                        <strong>
                          {unit.name} · {unit.symbol}
                        </strong>
                        <small>
                          {l.scale} · {unit.scale}
                        </small>
                      </div>
                      {unit.present ? (
                        <span>{l.present}</span>
                      ) : (
                        <button
                          aria-label={l.add + " · " + unit.name}
                          onClick={() => onUnit(unit)}
                        >
                          {l.add}
                        </button>
                      )}
                    </li>
                  ))
                : page.items.map((row) => (
                    <li key={row.code}>
                      <div>
                        <strong>{row.name}</strong>
                        <small>
                          {categories.get(row.category)} · {l[row.usageType]} ·{" "}
                          {l[row.trackingMode]}
                        </small>
                      </div>
                      <b title={row.unit.name}>{row.unit.symbol}</b>
                      {row.present ? (
                        <span>{l.present}</span>
                      ) : (
                        <button
                          aria-label={l.add + " · " + row.name}
                          onClick={() => onAdd(row.code, page.edition)}
                        >
                          {l.add}
                        </button>
                      )}
                    </li>
                  ))}
            </ul>
          )}
          {!unitList && (cursors.length > 0 || next) && (
            <div className={s.actions}>
              <button
                disabled={!cursors.length}
                onClick={() =>
                  apply({ ...filter, cursors: cursors.slice(0, -1) }, true)
                }
              >
                {l.previous}
              </button>
              <strong>{cursors.length + 1}</strong>
              <button
                disabled={!next}
                onClick={() => {
                  if (next)
                    apply({ ...filter, cursors: [...cursors, next] }, true);
                }}
              >
                {l.next}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
