"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DirectorConfig } from "../../widgets/shell/director";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { access, AuthInterruption, readSession } from "../login/auth-request";
import { queueLabels, type QueueCopy } from "./queue-labels";
import {
  blank,
  dateText,
  entryKey,
  makeBoard,
  matches,
  tabs,
  timing,
  todayAt,
  type Board,
  type Entry,
  type Tab,
} from "./queue-model";
import s from "./queue.module.css";

type Snapshot = Board & { orgs: string[] };
function useBoard() {
  const [data, set] = useState<Snapshot>();
  const [error, fail] = useState<"denied" | "failed" | "offline">();
  const [tenant, change] = useState("");
  const [refresh, rerun] = useState(0);
  const actor = useRef("");
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    let busy = false;
    async function load() {
      if (busy || signal.aborted) return;
      busy = true;
      try {
        const session = await readSession(signal);
        signal.throwIfAborted();
        if (session.kind === "unavailable") throw Error();
        if (
          session.kind !== "authenticated" ||
          !session.actor ||
          (actor.current && actor.current !== session.actor)
        ) {
          set(undefined);
          fail("denied");
          return;
        }
        actor.current = session.actor;
        const orgs = session.directorTenants ?? [];
        const tenantId =
          tenant ||
          new URLSearchParams(location.search).get("tenant") ||
          orgs[0];
        if (!tenantId || !orgs.includes(tenantId)) {
          set(undefined);
          fail("denied");
          return;
        }
        const [inbox, orders, transfers] = await Promise.all([
          access.delivery({ action: "INBOX", tenantId, home: "DIR" }, signal),
          access.queryRequests({ tenantId, viewRole: "DIR" }, signal),
          access.queryTransfers({ tenantId, viewRole: "DIR" }, signal),
        ]);
        signal.throwIfAborted();
        if (!orders.ok || !transfers.ok || !inbox.ok) {
          if (
            [orders, transfers, inbox].some(
              (x) => !x.ok && (x.status === 403 || x.status === 401),
            )
          ) {
            set(undefined);
            fail("denied");
            return;
          }
          throw Error();
        }
        if (
          inbox.data.action !== "INBOX" ||
          !inbox.data.director ||
          inbox.data.home?.role !== "DIR"
        )
          throw Error();
        set({
          tenant: tenantId,
          orgs,
          orders: orders.data.requests,
          transfers: transfers.data,
          notices: inbox.data.items,
          closures: inbox.data.closures,
          home: inbox.data.home,
        });
        fail(undefined);
      } catch (error) {
        if (!signal.aborted) {
          set(undefined);
          fail(
            error instanceof AuthInterruption && error.state === "denied"
              ? "denied"
              : navigator.onLine
                ? "failed"
                : "offline",
          );
        }
      } finally {
        busy = false;
      }
    }
    const poll = () => {
      if (!document.hidden) void load();
    };
    void load();
    const timer = setInterval(poll, 15000);
    window.addEventListener("focus", poll);
    window.addEventListener("online", poll);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", poll);
      window.removeEventListener("online", poll);
    };
  }, [tenant, refresh]);
  return {
    data,
    error,
    refresh: () => {
      fail(undefined);
      rerun((x) => x + 1);
    },
    switchOrg: (id: string) => {
      set(undefined);
      history.replaceState(history.state, "", "/requests?tenant=" + id);
      change(id);
    },
  };
}
export function Approvals({
  language,
  nav,
  shell,
}: DirectorConfig & { shell: ShellLabels }) {
  const { data, error, refresh, switchOrg } = useBoard();
  const l = queueLabels[language];
  const board = useMemo(() => data && makeBoard(data, l), [data, l]);
  return (
    <ApplicationShell
      labels={shell}
      pending={!data && !error}
      active="exceptions"
      roleLabel={l.title}
      preferences={nav.DIR}
      director={
        data && board
          ? {
              language,
              nav,
              tenant: data.tenant,
              decisions: board.pending.length,
            }
          : undefined
      }
      entries={[
        { key: "exceptions", label: l.title, href: "/requests" },
        { key: "profile", href: "/login", label: nav.account },
      ]}
    >
      <article className={s.frame} data-approvals="" data-ready={!!data}>
        {data && board ? (
          <Workspace
            key={data.tenant}
            data={data}
            board={board}
            l={l}
            refresh={refresh}
            switchOrg={switchOrg}
          />
        ) : (
          <>
            <h1>{l.title}</h1>
            <p role="status">{error ? l[error] : l.loading}</p>
            {error && <button onClick={refresh}>{l.refresh}</button>}
          </>
        )}
      </article>
    </ApplicationShell>
  );
}
const amount = 12;
const columns = {
  pending: "why",
  watching: "next",
  waiting: "responsible",
  history: "result",
  local: "result",
} as const;
const notes = {
  waiting: "waitingNote",
  watching: "watchNote",
  local: "localNote",
  history: "historyNote",
} as const;
const icon = (name: string) => <i aria-hidden="true" data-icon={name} />;
const icons = {
  CASE: "case",
  EXTRA: "extra",
  TRANSFER: "transfer",
  DEMAND: "demand",
  EXPENSE: "expense",
  SAFETY: "risk",
  CLOSURE: "project",
} as const;
function currentTab(): Tab {
  const hash = location.hash.slice(1);
  return hash === "history"
    ? "history"
    : (tabs.find((x) => x === hash) ?? "pending");
}
function Workspace({
  l,
  data,
  board,
  refresh,
  switchOrg,
}: {
  l: QueueCopy;
  data: Snapshot;
  board: ReturnType<typeof makeBoard>;
  refresh: () => void;
  switchOrg: (v: string) => void;
}) {
  const [tab, setTab] = useState(currentTab);
  const [asset, show] = useState(() =>
    location.hash.startsWith("#asset-") ? location.hash.slice(7) : "",
  );
  const [page, go] = useState(0);
  const [expanded, expand] = useState(false);
  const [f, filter] = useState(blank);
  const title = useRef<HTMLHeadingElement>(null);
  const reset = () => {
    filter(blank);
    go(0);
  };
  useEffect(() => {
    function read() {
      show(location.hash.startsWith("#asset-") ? location.hash.slice(7) : "");
      setTab(currentTab());
      reset();
      expand(false);
    }
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  function move(t: Tab, id = "") {
    if (!id && tab !== t) {
      reset();
      expand(false);
    }
    setTab(t);
    show(id);
    history.pushState(history.state, "", id ? "#asset-" + id : "#" + t);
    requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: "start" });
    });
  }
  const rows = board[tab];
  const today = todayAt(data.home.asOf);
  const filtered = rows.filter((r) => matches(r, f, today));
  const pages = Math.ceil(filtered.length / amount);
  const index = Math.max(0, Math.min(page, pages - 1));
  const alert = board.watching.find((e) => e.kind === "SAFETY");
  const active = tab === "history",
    past = active || tab === "local";
  const header = (titleText: string, button: string, click: () => void) => (
    <header className={s.head}>
      <h1 ref={title} tabIndex={-1}>
        {titleText}
      </h1>
      <button onClick={click}>
        {icon("history")}
        {button}
      </button>
    </header>
  );
  const choose = (
    key: "site" | "kind" | "crew" | "when",
    caption: string,
    values: string[],
    labels: Record<string, string> = {},
  ) => (
    <label className={s.choice}>
      <select
        aria-label={caption}
        value={f[key]}
        onChange={(e) => {
          filter({ ...f, [key]: e.currentTarget.value });
          go(0);
        }}
      >
        <option value="">{caption}</option>
        {Array.from(new Set([...values, f[key]]))
          .filter(Boolean)
          .map((v) => (
            <option key={v} value={v}>
              {Object.hasOwn(labels, v) ? labels[v] : v}
            </option>
          ))}
      </select>
      {icon("down")}
    </label>
  );
  const footer = (
    <footer className={s.footer}>
      <Link
        prefetch={false}
        href={"/requests?tenant=" + data.tenant + "&view=register"}
      >
        {l.register}
      </Link>
      {data.orgs.length > 1 && (
        <select
          aria-label={l.tenant}
          value={data.tenant}
          onChange={(e) => switchOrg(e.target.value)}
        >
          {data.orgs.map((o, i) => (
            <option key={o} value={o}>
              {l.tenant} {i + 1}
            </option>
          ))}
        </select>
      )}
      <button onClick={refresh}>{l.refresh}</button>
    </footer>
  );
  if (asset) {
    const r = data.transfers.equipment.find((e) => e.assetId === asset);
    const item = board.watching.find(
      (n) => n.kind === "SAFETY" && n.id === asset,
    );
    const last = r?.serviceHistory.at(-1);
    return (
      <>
        {header(l.device, l.list, () => move(tab))}
        {r && item ? (
          <>
            <section className={s.banner} role="alert">
              {icon("risk")}
              <div>
                <strong>{l.risk}</strong>
                <p>{l.safety}</p>
              </div>
            </section>
            <section className={s.detail} data-safety-detail="">
              <h2>{joinAsset(r.name, r.number)}</h2>
              <dl>
                {[
                  [l.site, r.project],
                  [l.place, r.location],
                  [l.assetNo, r.number],
                  [l.inspector, r.inspector],
                  [l.until, r.inspectionDue ? dateText(r.inspectionDue) : null],
                  [l.document, last?.document],
                  [l.faultReason, last?.reason],
                ].map(
                  ([key, value]) =>
                    value && (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>{value}</dd>
                      </div>
                    ),
                )}
              </dl>
              <Link
                prefetch={false}
                href={"/catalog?tenant=" + data.tenant + "#asset-" + asset}
              >
                {l.openAsset}
              </Link>
              <Link
                prefetch={false}
                href={"/reports?tenant=" + data.tenant + "&report=R06"}
              >
                {l.report}
              </Link>
            </section>
          </>
        ) : (
          <p role="status">{l.requestGone}</p>
        )}
        {footer}
      </>
    );
  }
  return (
    <>
      {header(active ? l.history : l.title, active ? l.back : l.history, () =>
        move(active ? "pending" : "history"),
      )}
      {alert && tab === "pending" && (
        <section className={s.banner} data-risk="">
          {icon("risk")}
          <div>
            <strong>{l.blocked}</strong>
            <p>
              {alert.title} · {l.inspection}
            </p>
          </div>
          <button onClick={() => move(tab, alert.id)}>{l.check}</button>
        </section>
      )}
      {!active && (
        <div className={s.tabs} data-queue-tabs="">
          {tabs.map((t) => (
            <button
              data-queue-tab={t}
              key={t}
              aria-pressed={tab === t}
              onClick={() => move(t)}
            >
              {l[t]}
              <span>{board[t].length}</span>
            </button>
          ))}
        </div>
      )}
      {tab !== "pending" && <p className={s.note}>{l[notes[tab]]}</p>}
      <div className={s.filters} data-queue-filters="">
        <label className={s.find}>
          {icon("search")}
          <input
            aria-label={l.search}
            placeholder={l.search}
            type="search"
            value={f.search}
            onChange={(e) => {
              filter({ ...f, search: e.target.value });
              go(0);
            }}
          />
        </label>
        {choose(
          "site",
          l.sites,
          rows.map((r) => r.site),
        )}
        {choose(
          "kind",
          l.kinds,
          rows.map((r) => r.kind),
          l,
        )}
        <button
          aria-expanded={expanded}
          aria-controls="queue-extra"
          onClick={() => expand(!expanded)}
        >
          {icon("filters")}
          {l.filters}
          {(f.crew || f.when) &&
            " · " + [f.crew, f.when].filter(Boolean).length}
        </button>
      </div>
      <div className={s.extra} hidden={!expanded} id="queue-extra">
        {choose(
          "crew",
          l.crews,
          rows.map((r) => r.crew ?? ""),
        )}
        {choose(
          "when",
          l.dates,
          [
            ...(!past ? ["late"] : []),
            "today",
            ...(!past ? ["tomorrow", "scheduled"] : []),
            "without",
          ],
          l,
        )}
        <button onClick={reset}>{l.reset}</button>
      </div>
      {filtered.length ? (
        <section className={s.queue} aria-label={l.request} data-queue-list="">
          <div className={s.columns}>
            <span>
              {l.request} · {filtered.length}
            </span>
            <span>{l[columns[tab]]}</span>
            <span>{past ? l.date : l.until}</span>
          </div>
          {filtered.slice(index * amount, index * amount + amount).map((r) => (
            <QueueRow
              key={entryKey(r)}
              {...{ r, l, today, past }}
              pending={tab === "pending"}
              asset={() => move(tab, r.id)}
            />
          ))}
        </section>
      ) : (
        <section className={s.empty} role="status">
          <h2>
            {rows.length ? l.missing : tab === "pending" ? l.ready : l.empty}
          </h2>
          {!!rows.length && (
            <>
              <p>{l.hint}</p>
              <button onClick={reset}>{l.clear}</button>
            </>
          )}
        </section>
      )}
      {pages > 1 && (
        <div className={s.paging}>
          <button disabled={!index} onClick={() => go(index - 1)}>
            {l.prev}
          </button>
          <span aria-live="polite">
            {l.page} {index + 1} / {pages}
          </span>
          <button disabled={index + 1 >= pages} onClick={() => go(index + 1)}>
            {l.more}
          </button>
        </div>
      )}
      {footer}
    </>
  );
}
function joinAsset(name: string, no: string | null) {
  return no ? name + " · " + no : name;
}
function QueueRow({
  r,
  l,
  today,
  past,
  pending,
  asset,
}: {
  r: Entry;
  l: QueueCopy;
  today: string;
  past: boolean;
  pending: boolean;
  asset: () => void;
}) {
  const period = timing(r.date, today);
  const day = r.date ? dateText(r.date) : past ? l.noDate : l.without;
  const short = !past && period !== "scheduled" && period !== "without";
  const content = (
    <>
      <span className={s.main}>
        <span>{icon(icons[r.kind])}</span>
        <span>
          <strong>{r.title}</strong>
          <small>{r.context}</small>
        </span>
      </span>
      <span className={s.reason}>
        {r.reason}
        <small>{l[r.kind]}</small>
      </span>
      <span className={s.due} data-late={short && period === "late"}>
        <strong>{short ? l[period] : day}</strong>
        {short && <small>{day}</small>}
      </span>
      <span className={s.action}>
        {pending ? l.review : l.detail}
        {icon("next")}
      </span>
    </>
  );
  return r.kind === "SAFETY" ? (
    <button className={s.entry} data-queue-row={r.kind} onClick={asset}>
      {content}
    </button>
  ) : (
    <Link
      prefetch={false}
      className={s.entry}
      data-queue-row={r.kind}
      href={r.href}
    >
      {content}
    </Link>
  );
}
