import { useState, useRef, useEffect } from "react";
import { floorNumber } from "@build-control/contracts/access";
import { Button } from "@build-control/ui";
import { access, AuthInterruption } from "../login/auth-request";
import type { FormProps, Query } from "./projects";
import s from "./projects.module.css";
type Entries = NonNullable<Query["history"]>;
const date = new Intl.DateTimeFormat("ru-KG", {
  timeZone: "Asia/Bishkek",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export function History({
  l,
  director,
  tenantId,
  projectId,
  initial,
  onDenied,
}: Pick<FormProps, "l" | "director"> & {
  tenantId: string;
  projectId: string;
  initial: Entries;
  onDenied: () => void;
}) {
  const [entries, setEntries] = useState(initial),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const last = entries.at(-1)?.version;
  async function more() {
    if (!last || loading || active.current) return;
    const c = new AbortController();
    active.current = c;
    setLoading(true);
    setError(false);
    try {
      const result = await access.queryProjects(
        { tenantId, projectId, historyBefore: last },
        c.signal,
      );
      if (!result.ok && [401, 403, 404].includes(result.status)) {
        onDenied();
        return;
      }
      if (!result.ok || !result.data.history?.length) throw Error();
      setEntries([...entries, ...result.data.history]);
    } catch (e) {
      if (e instanceof AuthInterruption && e.state === "denied") onDenied();
      else if (!c.signal.aborted) setError(true);
    } finally {
      active.current = null;
      setLoading(false);
    }
  }
  const levels = { BLOCK: l.block, FLOOR: l.floor, ZONE: l.zone };
  return (
    <section className={s.card}>
      <h2>{l.history}</h2>
      <small>{l.date}</small>
      <ol className={s.events}>
        {entries.map((e) => {
          const titles = {
            CREATE: l.created,
            ACTIVATE: l.activated,
            ASSIGN_FOREMAN: e.priorId ? l.swapped : l.assigned,
            ADD_NODE: l.added,
            RENAME_NODE: l.renamed,
            REMOVE_NODE: l.deleted,
            RENUMBER: l.renumbered,
          };
          const layout = e.detail?.layout;
          const { start, skipZero } = layout?.numbering ?? {
            start: 1,
            skipZero: false,
          };
          return (
            <li key={e.version}>
              <small>
                <time dateTime={e.at}>{date.format(new Date(e.at))}</time> ·{" "}
                {l.version} {e.version} · {l.who} · {e.actor}
              </small>
              <h3>{titles[e.kind]}</h3>
              {e.detail?.name && (
                <p>
                  {[e.detail.name, e.detail.address]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {layout && (
                <p>
                  {l.cells} · {layout.blocks} × {layout.floors} · {l.numbers} ·{" "}
                  {floorNumber(start, 0, skipZero)} …{" "}
                  {floorNumber(start, layout.floors - 1, skipZero)}
                  {skipZero && start < 0 ? " · " + l.skip : ""}
                </p>
              )}
              {e.kind === "ASSIGN_FOREMAN" ? (
                <p>
                  {e.prior ?? director}
                  {e.prior === e.next ? " (" + e.priorId + ")" : ""} → {e.next}
                  {e.prior === e.next ? " (" + e.nextId + ")" : ""}
                </p>
              ) : (
                (e.kind === "CREATE" || e.kind === "ACTIVATE") && (
                  <p>
                    {l.responsible} · {e.next ?? director}
                  </p>
                )
              )}
              {e.detail?.parent && (
                <p>
                  {l.block} · {e.detail.parent}
                </p>
              )}
              {e.node && (
                <p>
                  {levels[e.node.level]} ·{" "}
                  {[e.node.before, e.node.after].filter(Boolean).join(" → ")}
                </p>
              )}
              {e.detail?.changes && (
                <div className={s.mapping}>
                  {e.detail.changes.map((change) => (
                    <p key={change.id}>
                      {l.floor} · {change.before} → {change.after}
                    </p>
                  ))}
                </div>
              )}
              {!e.detail && <small>{l.older}</small>}
            </li>
          );
        })}
      </ol>
      {error && <p role="alert">{l.error}</p>}
      {last && last > 1 ? (
        <Button disabled={loading} onClick={() => void more()}>
          {loading ? l.wait : l.more}
        </Button>
      ) : null}
    </section>
  );
}
