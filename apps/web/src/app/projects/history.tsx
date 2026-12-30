import { closureLabels } from "./closure-labels";
import { DateField } from "../date-field";
import { useState, useRef, useEffect } from "react";
import { floorNumber, eventKind } from "@build-control/contracts/access";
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
  language,
  l,
  director,
  tenantId,
  projectId,
  initial,
  hasMore,
  onDenied,
}: Pick<FormProps, "l" | "director"> & {
  tenantId: string;
  projectId: string;
  language: "ru" | "ky";
  initial: Entries;
  hasMore: boolean;
  onDenied: () => void;
}) {
  const [entries, setEntries] = useState(initial),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(false);
  type Filter = NonNullable<
    Parameters<typeof access.queryProjects>[0]["historyFilter"]
  >;
  const [filter, setFilter] = useState<Filter>({}),
    [next, setNext] = useState(hasMore),
    [bad, setBad] = useState(false);
  const kinds = {
    CREATE: l.created,
    ACTIVATE: l.activated,
    REQUEST_CLOSURE: language === "ru" ? "Запрошено закрытие" : "Жабуу суралды",
    ASK_CLOSURE:
      language === "ru" ? "Уточнение по закрытию" : "Жабуу боюнча тактоо",
    ANSWER_CLOSURE:
      language === "ru" ? "Ответ по закрытию" : "Жабуу боюнча жооп",
    REJECT_CLOSURE:
      language === "ru" ? "Закрытие отклонено" : "Жабуу четке кагылды",
    CLOSE_PROJECT: language === "ru" ? "Объект закрыт" : "Объект жабылды",
    ASSIGN_FOREMAN: l.assignChange,
    ADD_NODE: l.added,
    REMOVE_NODE: l.deleted,
    RENAME_NODE: l.renamed,
    RENUMBER: l.renumbered,
    EDIT_PROJECT: l.updated,
    ADD_BATCH: l.batchAdded,
    COPY_BLOCK: l.copied,
  };
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const last = entries.at(-1)?.version;
  async function load(params: Filter, append = false) {
    if (loading || active.current) return;
    if (params.from && params.to && params.from > params.to) {
      setBad(true);
      return;
    }
    setBad(false);
    const c = new AbortController();
    active.current = c;
    setLoading(true);
    setError(false);
    try {
      const result = await access.queryProjects(
        {
          tenantId,
          projectId,
          historyFilter: params,
          ...(append && last ? { historyBefore: last } : {}),
        },
        c.signal,
      );
      if (!result.ok && [401, 403, 404].includes(result.status)) {
        onDenied();
        return;
      }
      if (!result.ok || !result.data.history) throw Error();
      setEntries(
        append ? [...entries, ...result.data.history] : result.data.history,
      );
      setNext(!!result.data.historyMore);
      setFilter(params);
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const from = String(values.get("from") || ""),
            to = String(values.get("to") || ""),
            person = String(values.get("person") || "");
          const kind = eventKind.safeParse(values.get("kind"));
          void load({
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
            person,
            ...(kind.success ? { kind: kind.data } : {}),
          });
        }}
        onReset={() => void load({})}
      >
        <div className={s.filters}>
          <label>
            {l.staff}
            <input name="person" />
          </label>
          <label>
            {l.from}
            <DateField name="from" />
          </label>
          <label>
            {l.to}
            <DateField name="to" />
          </label>
        </div>
        <label>
          {l.action}
          <select name="kind">
            <option value="">{l.all}</option>
            {eventKind.options.map((k) => (
              <option key={k} value={k}>
                {kinds[k]}
              </option>
            ))}
          </select>
        </label>
        <div className={s.row}>
          <Button type="submit" disabled={loading}>
            {l.applyFilter}
          </Button>
          <button type="reset" disabled={loading}>
            {l.reset}
          </button>
        </div>
      </form>
      {bad && <p role="alert">{l.badRange}</p>}
      {!entries.length && !loading && <p>{l.none}</p>}
      <ol className={s.events}>
        {entries.map((e) => {
          const titles = {
            ...kinds,
            ASSIGN_FOREMAN: e.priorId ? l.swapped : l.assigned,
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
              {e.detail?.reason && (
                <p>
                  {l.reason} · {e.detail.reason}
                </p>
              )}
              {e.detail?.replyBy && (
                <small>
                  {closureLabels[language].by} ·{" "}
                  {e.detail.replyBy.split("-").reverse().join(".")}
                </small>
              )}
              {e.detail?.counts?.map((c) => (
                <p key={c.confirmation}>
                  {closureLabels[language].COUNT} · {c.document}
                </p>
              ))}
              {e.detail?.batch && (
                <>
                  <p>
                    {levels[e.detail.batch.level]} ·{" "}
                    {e.detail.batch.labels.join(", ")}
                  </p>
                  <small>
                    {l.block} · {e.detail.batch.blocks} / {l.floor} ·{" "}
                    {e.detail.batch.floors} / {l.zone} · {e.detail.batch.zones}
                  </small>
                </>
              )}
              {e.detail?.oldName && (
                <p>
                  {l.before} · {e.detail.oldName} · {e.detail.oldAddress || "—"}
                </p>
              )}
              {e.detail?.name && (
                <p>
                  {e.detail.oldName ? l.after + " · " : ""}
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
      {next ? (
        <Button disabled={loading} onClick={() => void load(filter, true)}>
          {loading ? l.wait : l.more}
        </Button>
      ) : null}
    </section>
  );
}
