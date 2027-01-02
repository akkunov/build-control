import { useEffect, useRef, useState } from "react";
import { access, AuthInterruption } from "../login/auth-request";
import { Invoices } from "../storage/supply/invoices";
import { fulfillmentLabels } from "./fulfillment-labels";
import { needsLabels } from "./needs-labels";
import { consolidatedLabels } from "./consolidated-labels";
import { fmt, materialName } from "./needs-editor";
import project from "./projects.module.css";
import s from "./needs.module.css";
import shortage from "./shortages.module.css";
import css from "./fulfillment.module.css";

type Language = "ru" | "ky";
type Query = Parameters<typeof access.queryFulfillment>[0];
type Result = Extract<
  Awaited<ReturnType<typeof access.queryFulfillment>>,
  { ok: true }
>["data"];
type Command = Parameters<typeof access.startTracking>[0];
type Request = { query: Query; command?: Command };
type Message = "startedOk" | "conflict" | "invalid" | "offline" | "failed";
type Props = {
  tenantId: string;
  language: Language;
  lock: (value: boolean) => void;
  onBack: () => void;
  onDenied: () => void;
};

export function FulfillmentJournal({
  tenantId,
  language,
  lock,
  onBack,
  onDenied,
}: Props) {
  const l = fulfillmentLabels[language],
    n = needsLabels[language];
  const title = useRef<HTMLHeadingElement>(null);
  const [action, request] = useState<Request>({
    query: { tenantId, filter: "ALL", page: 0 },
  });
  const [results, display] = useState<Result>();
  const [busy, wait] = useState(true);
  const [error, tell] = useState<Message>();
  const [retry, repeat] = useState<Request>();
  const { query } = action;
  function go(next: Request) {
    if (busy) return;
    wait(true);
    tell(undefined);
    repeat(undefined);
    request({ ...next });
  }
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    let pending = action;
    async function load() {
      let message: Message | undefined;
      try {
        if (action.command) {
          const saved = await access.startTracking(action.command, signal);
          if (signal.aborted) return;
          if (!saved.ok) {
            if ([401, 403, 404].includes(saved.status)) return onDenied();
            if (saved.status >= 500) throw Error();
            message = saved.status === 409 ? "conflict" : "invalid";
          } else message = "startedOk";
          pending = { query };
        }
        const result = await access.queryFulfillment(query, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          if ([401, 403, 404].includes(result.status)) return onDenied();
          throw Error();
        }
        display(result.data);
        tell(message);
      } catch (e) {
        if (signal.aborted) return;
        if (
          e instanceof AuthInterruption &&
          ["denied", "expired"].includes(e.state)
        )
          return onDenied();
        tell(navigator.onLine ? "failed" : "offline");
        repeat(pending);
      } finally {
        if (!signal.aborted) {
          wait(false);
          if (action.command) lock(false);
          requestAnimationFrame(() => {
            if (!signal.aborted) title.current?.focus();
          });
        }
      }
    }
    if (action.command) lock(true);
    void load();
    return () => {
      controller.abort();
      if (action.command) lock(false);
    };
  }, [action, query, lock, onDenied]);
  const filters = {
    ALL: l.ALL,
    DRAFT: l.drafts,
    PENDING: l.PENDING,
    CLOSED: l.closed,
  };
  return (
    <section
      aria-labelledby="fulfillment-title"
      className={project.card + " " + s.panel}
    >
      <div className={s.buttons}>
        <button type="button" disabled={busy} onClick={onBack}>
          {consolidatedLabels[language].back}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => go(retry ?? { query })}
        >
          {retry ? n.retry : n.reload}
        </button>
      </div>
      <h2 id="fulfillment-title" ref={title} tabIndex={-1}>
        {l.title}
      </h2>
      <p className={s.secondary}>{l.intro}</p>
      <Invoices tenantId={tenantId} language={language} role="DIR" />
      {busy && <p role="status">{n.loading}</p>}
      {error && (
        <p role={error === "startedOk" ? "status" : "alert"}>
          {error === "failed" ? n.failed : l[error]}
        </p>
      )}
      <fieldset disabled={busy || !!retry}>
        <div className={s.tabs} role="group" aria-label={l.filters}>
          {(["ALL", "DRAFT", "PENDING", "CLOSED"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={query.filter === filter}
              className={query.filter === filter ? s.primary : undefined}
              onClick={() => go({ query: { tenantId, filter, page: 0 } })}
            >
              {filters[filter]}
            </button>
          ))}
        </div>
        {results && !busy && !retry && (
          <>
            {!results.orders.length && (
              <p>
                {query.filter === "ALL" && !query.page ? l.empty : l.noMatch}
              </p>
            )}
            {results.orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                warehouses={results.warehouses}
                language={language}
                start={(warehouseId) =>
                  go({
                    query: { tenantId, filter: "PENDING", page: 0 },
                    command: {
                      tenantId,
                      warehouseId,
                      revisionId: order.id,
                      version: order.version,
                      commandKey: crypto.randomUUID(),
                    },
                  })
                }
              />
            ))}
            {(query.page > 0 || results.more) && (
              <div className={s.buttons}>
                <button
                  type="button"
                  disabled={!query.page}
                  onClick={() =>
                    go({ query: { ...query, page: query.page - 1 } })
                  }
                >
                  {l.prev}
                </button>
                <span>
                  {l.page} {query.page + 1}
                </span>
                <button
                  type="button"
                  disabled={!results.more}
                  onClick={() =>
                    go({ query: { ...query, page: query.page + 1 } })
                  }
                >
                  {l.next}
                </button>
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}

type CardProps = {
  order: Result["orders"][number];
  warehouses: Result["warehouses"];
  language: Language;
  start: (warehouse: string) => void;
};
function OrderCard({ order, warehouses, language, start }: CardProps) {
  const l = fulfillmentLabels[language],
    [missing, filter] = useState(false);
  const options = warehouses.filter(
    (w) => !order.projectId || !w.projectId || w.projectId === order.projectId,
  );
  const [place, choose] = useState("");
  const draft = order.state === "DRAFT",
    tracked = order.startedAt !== null;
  const date = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const completed = order.items.filter((i) => i.remaining === "0").length;
  return (
    <details className={css.order} data-fulfillment={order.state}>
      <summary>
        <span className={css.header}>
          <strong>
            {order.project ?? l.allSites} · {l.version} {order.version}
          </strong>
          <span className={css.state}>{l[order.state]}</span>
        </span>
        <span className={s.secondary}>
          {l.saved} · {date.format(new Date(order.savedAt))}
          {order.warehouse && " · " + order.warehouse}
        </span>
        {tracked && (
          <span className={css.progress}>
            {l.completed} · {completed} / {order.items.length}
          </span>
        )}
      </summary>
      {order.startedAt && (
        <p className={s.secondary}>
          {l.started} · {date.format(new Date(order.startedAt))}
        </p>
      )}
      {order.state === "PARTIAL" && completed > 0 && (
        <label className={s.check}>
          <input
            type="checkbox"
            checked={missing}
            onChange={(e) => filter(e.target.checked)}
          />
          {l.outstanding}
        </label>
      )}
      {order.items
        .filter((i) => !missing || i.remaining !== "0")
        .map((item) => {
          const quantity = (v: string) => fmt(v) + " " + item.symbol;
          return (
            <div
              key={item.materialId}
              data-fulfillment-item=""
              className={shortage.material}
            >
              <div className={tracked ? shortage.head : s.save}>
                <strong>{materialName(item, language === "ky")}</strong>
                <div>
                  <span>{l.ordered}</span>{" "}
                  <strong>{quantity(item.ordered)}</strong>
                </div>
                {tracked && (
                  <>
                    <div>
                      <span>{l.received}</span>
                      <strong>{quantity(item.delivered)}</strong>
                    </div>
                    <div className={shortage.need}>
                      <span>{l.remaining}</span>
                      <strong>{quantity(item.remaining)}</strong>
                    </div>
                  </>
                )}
              </div>
              {!!item.receipts.length && (
                <details>
                  <summary>
                    {l.documents} · {item.receipts.length}
                  </summary>
                  {item.receipts.map((r) => (
                    <div key={r.id} className={s.total}>
                      <div className={s.info}>
                        <strong>
                          {r.supplier} · {r.document}
                        </strong>
                        <span>{date.format(new Date(r.postedAt))}</span>
                      </div>
                      <strong>{quantity(r.received)}</strong>
                      {r.corrected !== "0" && (
                        <span>
                          {l.corrected} · {quantity(r.corrected)}
                        </span>
                      )}
                    </div>
                  ))}
                </details>
              )}
            </div>
          );
        })}
      {draft &&
        (order.items.some((i) => !i.precise) ? (
          <p role="status">{l.precision}</p>
        ) : !options.length ? (
          <p role="status">{l.noPlace}</p>
        ) : (
          <div className={s.hint}>
            <label>
              {l.warehouse}
              <select value={place} onChange={(e) => choose(e.target.value)}>
                <option value="">{l.choose}</option>
                {options.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            <span className={s.secondary}>{l.warning}</span>
            <div className={s.buttons}>
              <button
                type="button"
                className={s.primary}
                disabled={!place}
                onClick={() => start(place)}
              >
                {l.start}
              </button>
            </div>
          </div>
        ))}
    </details>
  );
}
