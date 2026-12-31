import { supplyHref } from "../../widgets/shell/supply-routes";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_bell,
  icon_chevron_right,
  icon_wrench,
  icon_boxes,
  icon_truck,
  icon_clipboard_check,
  icon_triangle_alert,
} from "@build-control/ui/icons";
import type { copy, InboxPage } from "./inbox";
import { warehouseLabels, type Feedback } from "./warehouse-copy";
import {
  badge,
  isTab,
  matchesStamp,
  noticeId,
  onTab,
  searchNotices,
  stamp,
  tabs,
  type Notice,
  type Receipt,
  type Tab,
} from "./warehouse-events";
import { dateText } from "../requests/queue-model";
import s from "./warehouse-feed.module.css";
import shared from "../work/work.module.css";

type Props = {
  page: InboxPage;
  tenant: string;
  language: keyof typeof warehouseLabels;
  labels: (typeof copy)["ru"];
  busy: boolean;
  feedback: Feedback | undefined;
  refresh: () => void;
  mark: (items: Notice[]) => void;
};
const defaults = {
  warehouse: "",
  project: "",
  kind: "",
  search: "",
  risks: false,
};
const partial = (n: Notice) =>
  n.kind === "RESERVE" &&
  !!n.context?.reserved &&
  n.context.reserved !== "0" &&
  !!n.context.shortage &&
  n.context.shortage !== "0";
const glyph = (n: Notice) =>
  n.urgent
    ? icon_triangle_alert
    : n.kind === "RESERVE"
      ? icon_boxes
      : n.kind === "LATE_RETURN"
        ? icon_wrench
        : n.kind.startsWith("COUNT")
          ? icon_clipboard_check
          : n.context?.total
            ? icon_truck
            : icon_bell;
const quantity = (value: string, unit?: string) =>
  [value.replace(".", ","), unit].filter(Boolean).join(" ");
const place = (n: Notice) =>
  [n.warehouse, n.project].filter(Boolean).join(" · ");
const bishkek = "Asia/Bishkek";
function local(value: string, lang: Props["language"], date = false) {
  return new Intl.DateTimeFormat(lang + "-KG", {
    timeZone: bishkek,
    ...(date ? { dateStyle: "short" } : {}),
    timeStyle: "short",
    hourCycle: "h23",
  }).format(new Date(value));
}
function overdueDays(now: string, due: string) {
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: bishkek,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
  return (Date.parse(day) - Date.parse(due)) / 86400000;
}

function warehouseTarget(n: Notice, tenant: string) {
  const href = (view: Parameters<typeof supplyHref>[1], hash: string) =>
    supplyHref(tenant, view) +
    "&document=" +
    encodeURIComponent(n.caseId) +
    hash;
  switch (n.kind) {
    case "CLOSURE":
      return "#closing-" + n.caseId;
    case "COUNT":
    case "COUNT_ACTIVE":
      return href("inventory", "");
    case "CASE":
    case "ESCALATED":
      return href("quarantine", "#control");
    case "RESERVE":
      return href("reserve", "#requests");
    case "INCOMING":
    case "OUTGOING":
      return href("transfers", "#moves");
    case "DISPATCH":
      return href("issue", "#transit");
    case "SAFETY":
    case "INSPECTION":
      return href("equipment", "#inspections");
    case "LATE_RETURN":
      return href("equipment", "#loans");
    default:
      return;
  }
}

function EventInfo({
  n,
  tenant,
  language,
  asOf,
}: {
  n: Notice;
  tenant: string;
  language: Props["language"];
  asOf: string | undefined;
}) {
  const l = warehouseLabels[language],
    d = n.context,
    target = warehouseTarget(n, tenant);
  const stock = n.kind === "RESERVE",
    tool = n.urgent || n.kind === "LATE_RETURN",
    cases = n.kind === "CASE" || n.kind === "ESCALATED",
    count = n.kind.startsWith("COUNT");
  const caption = tool
    ? l.equipment
    : cases
      ? l.case
      : stock
        ? l.reserve
        : n.kind === "DISPATCH"
          ? l.dispatch
          : n.kind === "COUNT_ACTIVE"
            ? l.ongoing
            : count
              ? l.inventory
              : l.transfer;
  const due =
    n.kind === "LATE_RETURN" ? l.returnBy : n.urgent ? l.inspection : l.due;
  const rows = [
    [l.warehouse, n.warehouse],
    [l.project, n.project],
    [l.docs, d?.document],
    [l.total, d?.total && quantity(d.total, d.unit)],
    [l.left, d?.quantity && quantity(d.quantity, d.unit)],
    [l.reserved, d?.reserved && quantity(d.reserved, d.unit)],
    [l.need, d?.shortage && quantity(d.shortage, d.unit)],
    [l.expiry, d?.expiresAt && local(d.expiresAt, language, true)],
    [due, n.due && dateText(n.due)],
    [
      l.delay,
      n.due && n.overdue && asOf ? String(overdueDays(asOf, n.due)) : null,
    ],
  ] as const;
  return (
    <>
      <div className={s.box}>
        <h2>{l.details}</h2>
        {n.subject !== n.warehouse && <p>{n.subject}</p>}
        <dl>
          {rows.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>
      {n.urgent && <p className={s.warning}>{l.warning}</p>}
      {n.kind === "ESCALATED" && <p className={s.note}>{l.waitDirector}</p>}
      {target && (
        <Link
          data-target
          prefetch={false}
          className={shared.action}
          href={target}
        >
          {caption}
        </Link>
      )}
      {(tool || count || cases) && (
        <Link
          prefetch={false}
          className={shared.action}
          href={
            "/reports?tenant=" +
            tenant +
            "&role=WH&report=" +
            (tool ? "R06" : "R05")
          }
        >
          {l.toReport}
        </Link>
      )}
    </>
  );
}

export function WarehouseFeed({
  page,
  tenant,
  language,
  labels: c,
  busy,
  feedback,
  refresh,
  mark,
}: Props) {
  const { items, asOf } = page,
    l = warehouseLabels[language];
  const [query, set] = useState(defaults);
  const [tab, choose] = useState<Tab>(() =>
    location.hash === "#unread" ? "unread" : "all",
  );
  const [expanded, toggle] = useState(() => location.hash === "#unread");
  const [shown, show] = useState(12);
  const [hash, select] = useState(() => location.hash.slice(1));
  const [basis, remember] = useState<Receipt>();
  const [confirmation, confirm] = useState<Receipt[]>();
  const [help, explain] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const last = useRef<HTMLButtonElement | null>(null);
  const title = (n: Notice) =>
    n.urgent ? l.urgent : partial(n) ? l.partial : c[n.kind];
  const entries = (key: "warehouseId" | "projectId" | "kind") =>
    new Map(
      items.flatMap((n) => {
        const id = n[key],
          text =
            key === "warehouseId"
              ? n.warehouse
              : key === "projectId"
                ? n.project
                : c[n.kind];
        return id && text ? [[id, text] as const] : [];
      }),
    );
  const filtered = searchNotices(items, query, title);
  const visible = filtered.filter((n) => onTab(n, tab));
  const unread = visible.filter((n) => !n.read);
  const selected = items.find((n) => noticeId(n) === hash);
  const changed = !!(basis && selected && !matchesStamp(basis, selected));
  const quick = hash === "quick",
    detail = hash.startsWith("notice-");
  const active = Object.values(query).some(Boolean);
  const visibleTargets = confirmation?.map((row) =>
    items.find((n) => matchesStamp(n, row) && !n.read),
  );
  const stale = visibleTargets?.some((n) => !n);
  const titleText = confirmation
    ? l.confirmTitle
    : detail
      ? selected
        ? title(selected)
        : l.changed
      : quick
        ? l.quick
        : c.title;
  const scope = entries("warehouseId");
  const name =
    scope.get(query.warehouse) ??
    (scope.size === 1 ? [...scope.values()][0] : undefined) ??
    l.available;
  useEffect(() => {
    function onHash() {
      select(location.hash.slice(1));
      confirm(undefined);
      remember(undefined);
      if (location.hash === "#unread") {
        choose("unread");
        toggle(true);
        set(defaults);
      }
    }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  function go(id: string) {
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search + (id ? "#" + id : ""),
    );
    select(id);
  }
  function focusTitle() {
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }
  function back() {
    const fromDialog = !!confirmation;
    confirm(undefined);
    remember(undefined);
    if (!fromDialog) go(tab === "unread" ? "unread" : "");
    requestAnimationFrame(() => {
      if (last.current?.isConnected) last.current.focus();
      else heading.current?.focus();
    });
  }
  function open(n: Notice, button: HTMLButtonElement) {
    last.current = button;
    remember(stamp(n));
    go(noticeId(n));
    focusTitle();
    refresh();
  }
  function filter(next: Partial<typeof defaults>) {
    set({ ...query, ...next });
    show(12);
  }
  function change(t: Tab) {
    choose(t);
    show(12);
    go(t === "unread" ? "unread" : "");
  }
  function clear() {
    set(defaults);
    change("all");
  }
  const row = (n: Notice) => (
    <button
      type="button"
      key={noticeId(n)}
      className={s.event}
      data-event={n.kind}
      data-urgent={n.urgent}
      data-state={badge(n)}
      onClick={(e) => open(n, e.currentTarget)}
    >
      <span className={s.icon}>
        <Icon icon={glyph(n)} decorative size={20} />
      </span>
      <span className={s.lines}>
        <strong>{title(n)}</strong>
        {n.subject !== n.warehouse && <span>{n.subject}</span>}
        <small>
          {[place(n), n.due && dateText(n.due)].filter(Boolean).join(" · ")}
        </small>
      </span>
      <span className={s.tag}>
        {n.read ? l.read : l.new}
        {n.overdue ? " · " + c.due : ""}
      </span>
      <Icon icon={icon_chevron_right} decorative size={16} />
    </button>
  );
  const list = (rows: Notice[], label: string) =>
    rows.length > 0 && (
      <section className={s.group}>
        <h2>{label}</h2>
        <div className={s.list}>{rows.map(row)}</div>
      </section>
    );
  const note = (
    <div className={s.box}>
      <h2>{l.note}</h2>
      <p>{l.personal}</p>
    </div>
  );
  const updated = (
    <div className={s.note}>
      {asOf && (
        <strong>
          {l.updated} <time dateTime={asOf}>{local(asOf, language)}</time> ·{" "}
          {l.clock}
        </strong>
      )}
      <p>{l.refreshText}</p>
    </div>
  );
  const batchButton = (
    <button
      className={shared.primary}
      data-batch
      disabled={busy || !unread.length}
      onClick={(e) => {
        last.current = e.currentTarget;
        confirm(unread.map(stamp));
        focusTitle();
      }}
    >
      {!unread.length
        ? l.noNew
        : active || tab === "action"
          ? l.markSelection
          : l.markAll}
    </button>
  );
  const filterBar = (
    <button
      data-filter
      className={s.wide}
      aria-expanded={expanded}
      aria-controls="wh-criteria"
      onClick={() => toggle(!expanded)}
    >
      {expanded ? l.hide : l.filters}
      {active ? " · " + l.active : ""}
      <Icon icon={icon_chevron_right} decorative size={16} />
    </button>
  );
  const rows = visible.slice(0, shown);
  return (
    <div
      className={s.feed}
      data-feed={
        confirmation ? "confirm" : detail ? "detail" : quick ? "quick" : "list"
      }
      aria-busy={busy}
    >
      {(detail || confirmation) && (
        <button data-back className={shared.link} onClick={back}>
          {l.back}
        </button>
      )}
      <div className={s.heading}>
        <div>
          <h1 tabIndex={-1} ref={heading}>
            {titleText}
          </h1>
          <p>
            {detail && selected ? place(selected) : name} · {l.badge}{" "}
            {(detail || quick ? items : filtered).filter((n) => !n.read).length}
          </p>
        </div>
        {!confirmation && (
          <button data-reload disabled={busy} onClick={refresh}>
            {c.refresh}
          </button>
        )}
      </div>
      <div role="status" className={s.status}>
        {changed || stale
          ? l.changed
          : feedback && !(detail && feedback === "refreshed")
            ? l[feedback]
            : null}
      </div>
      {confirmation ? (
        <div className={s.grid}>
          <div className={s.stack}>
            <h2>
              {l.selected} · {confirmation.length}
            </h2>
            {!stale && (
              <div className={s.list}>
                {visibleTargets?.map(
                  (n) =>
                    n && (
                      <div key={noticeId(n)} className={s.preview}>
                        <strong>{title(n)}</strong>
                        {n.subject !== n.warehouse && <p>{n.subject}</p>}
                        <small>{place(n)}</small>
                      </div>
                    ),
                )}
              </div>
            )}
          </div>
          <aside className={s.stack}>
            {note}
            <button
              data-confirm
              className={shared.primary}
              disabled={busy || stale}
              onClick={() => {
                if (!stale && visibleTargets) {
                  mark(visibleTargets.filter((n): n is Notice => !!n));
                  confirm(undefined);
                  focusTitle();
                }
              }}
            >
              {l.confirm}
            </button>
            <button data-cancel onClick={back}>
              {l.cancel}
            </button>
          </aside>
        </div>
      ) : detail ? (
        <div className={s.grid}>
          <section id="notice-detail">
            {selected && (
              <div id={noticeId(selected)} className={s.stack}>
                <EventInfo
                  n={selected}
                  tenant={tenant}
                  language={language}
                  asOf={asOf}
                />
              </div>
            )}
          </section>
          <aside className={s.stack}>
            {selected &&
              (selected.read ? (
                <div className={s.note} data-read>
                  {l.read}
                </div>
              ) : (
                <button
                  data-mark
                  className={shared.primary}
                  disabled={busy}
                  onClick={() => mark([selected])}
                >
                  {c.mark}
                </button>
              ))}
            {note}
            <button onClick={back}>{l.back}</button>
          </aside>
        </div>
      ) : quick ? (
        <div className={s.stack}>
          {items.length ? (
            <div className={s.list}>{items.slice(0, 3).map(row)}</div>
          ) : (
            <p>{c.empty}</p>
          )}
          <button className={shared.primary} data-full onClick={back}>
            {l.allLink}
          </button>
        </div>
      ) : (
        <div className={s.grid}>
          <div className={s.stack}>
            <div className={s.tabs} data-tabs>
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  data-tab={t}
                  onClick={() => change(t)}
                >
                  {l[t]} {filtered.filter((n) => onTab(n, t)).length}
                </button>
              ))}
            </div>
            <div className={s.filters} id="wh-criteria" hidden={!expanded}>
              <label className={s.search}>
                {l.find}
                <input
                  type="search"
                  value={query.search}
                  onChange={(e) => filter({ search: e.target.value })}
                />
              </label>
              {(["warehouseId", "projectId", "kind"] as const).map((key) => {
                const field =
                  key === "warehouseId"
                    ? "warehouse"
                    : key === "projectId"
                      ? "project"
                      : "kind";
                return (
                  <label key={field}>
                    {l[field]}
                    <select
                      data-select={field}
                      value={query[field]}
                      onChange={(e) => filter({ [field]: e.target.value })}
                    >
                      <option value="">{l.any}</option>
                      {[...entries(key)].map(([id, text]) => (
                        <option key={id} value={id}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
              <label>
                {c.events}
                <select
                  value={tab}
                  onChange={(e) => {
                    if (isTab(e.target.value)) change(e.target.value);
                  }}
                >
                  {tabs.map((t) => (
                    <option value={t} key={t}>
                      {l[t]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                data-count="risks"
                aria-pressed={query.risks}
                onClick={() => filter({ risks: !query.risks })}
              >
                {l.risk}
              </button>
              <button onClick={clear} data-clear>
                {l.reset}
              </button>
            </div>
            {!visible.length && (
              <div className={s.box} data-empty>
                <h2>
                  {!items.length
                    ? c.empty
                    : tab === "unread" && !active
                      ? l.noNew
                      : l.searching}
                </h2>
                {items.length > 0 && <button onClick={clear}>{l.reset}</button>}
              </div>
            )}
            {list(
              rows.filter((n) => n.urgent),
              c.urgent,
            )}
            {list(
              rows.filter((n) => !n.urgent && n.overdue),
              c.due,
            )}
            {list(
              rows.filter((n) => !n.urgent && !n.overdue),
              c.events,
            )}
            {visible.length > shown && (
              <button onClick={() => show(shown + 12)}>{c.more}</button>
            )}
            {filterBar}
          </div>
          <aside className={s.stack}>
            {batchButton}
            {note}
            {!!visible.length && (
              <section className={s.group}>
                <h2>{l.related}</h2>
                <div className={s.list}>
                  {rows.slice(0, 3).map((n) => (
                    <button
                      key={noticeId(n)}
                      className={s.wide}
                      onClick={(e) => open(n, e.currentTarget)}
                    >
                      <span>
                        {title(n)}
                        <small>{n.context?.document ?? n.subject}</small>
                      </span>
                      <Icon icon={icon_chevron_right} decorative size={16} />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <button
              className={s.wide}
              aria-expanded={help}
              data-help
              onClick={() => explain(!help)}
            >
              {l.help}
              <Icon icon={icon_chevron_right} decorative size={16} />
            </button>
            {help && <p className={s.box}>{l.helpText}</p>}
            {updated}
          </aside>
        </div>
      )}
    </div>
  );
}
