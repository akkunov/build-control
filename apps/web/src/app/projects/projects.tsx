"use client";
import { progressLabels } from "./progress-view";
import { useEffect, useState, useRef } from "react";
import { Button, Icon } from "@build-control/ui";
import { icon_building_2 } from "@build-control/ui/icons";
import type { ProjectLabels, AccessLabels } from "@build-control/i18n/messages";
import type { Directory } from "@build-control/contracts/access";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { Performers } from "./performers";
import { Plans, planLabels } from "./plans";
import { measure } from "./progress";
import { Matrix } from "./matrix";
import { Closure, closureLabels } from "./closure";
import { History } from "./history";
import { Create, Detail } from "./forms";
import s from "./projects.module.css";
export type Query = Extract<
  Awaited<ReturnType<typeof access.queryProjects>>,
  { ok: true }
>["data"];
export type Project = Query["projects"][number];
export type NodeRow = NonNullable<Query["nodes"]>[number];
type Command = Parameters<typeof access.writeProject>[0];
type WithoutKey<T> = T extends Command
  ? Omit<T, "tenantId" | "commandKey">
  : never;
export type FormProps = {
  l: ProjectLabels;
  people: Directory["members"];
  director: string;
  send: (
    data: WithoutKey<Command>,
    more?: Extract<WithoutKey<Command>, { kind: "ADD_BATCH" }>[],
  ) => void;
  back: () => void;
};
type Data = {
  tenant: string;
  tenants: string[];
  people: Directory["members"];
  rows: Project[];
  detail?: Query;
};
export function Projects({
  language,
  labels: l,
  shell,
  nav,
}: {
  language: keyof typeof planLabels;
  labels: ProjectLabels;
  shell: ShellLabels;
  nav: Pick<
    AccessLabels,
    "settings" | "account" | "projects" | "DIR" | "forbidden"
  >;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [target, setTarget] = useState(() => {
    const params = new URLSearchParams(
      typeof window === "undefined" ? "" : window.location.search,
    );
    return {
      tenant: params.get("tenant") ?? "",
      id: params.get("project") ?? "",
      saved: false,
    };
  });
  const [showHistory, toggleHistory] = useState<boolean | "plans" | "closure">(
    () =>
      target.id &&
      typeof window !== "undefined" &&
      window.location.hash === "#plans"
        ? "plans"
        : false,
  );
  const [created, setCreated] = useState("");
  const [matrix, setMatrix] = useState(false);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState<Command | null>(null);
  const [location, selectLocation] = useState({ block: "", floor: "" });
  const restoreZone = useRef(false);
  useEffect(() => {
    if (data?.detail && restoreZone.current && !busy) {
      restoreZone.current = false;
      document.querySelector<HTMLButtonElement>("[data-zone-add]")?.focus();
    }
  }, [data, busy]);
  const sequence = useRef<Extract<Command, { kind: "ADD_BATCH" }>[]>([]);
  const [progress, report] = useState("");
  const pending = useRef<AbortController | null>(null);
  function go(tenant = "", id = "", saved = false, board = false) {
    report("");
    sequence.current = [];
    setCreated("");
    setMatrix(board);
    setData(null);
    setMessage("");
    setCreating(false);
    toggleHistory(false);
    setBusy(true);
    setRetry(null);
    if (id !== target.id || tenant !== target.tenant)
      selectLocation({ block: "", floor: "" });
    setTarget({ tenant, id, saved });
  }
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal;
    async function load() {
      const session = await readSession(signal);
      if (signal.aborted) return;
      if (
        session.kind !== "authenticated" ||
        !session.directorTenants?.length
      ) {
        setMessage(session.kind === "unavailable" ? l.error : nav.forbidden);
        return;
      }
      const tenants = session.directorTenants;
      const tenant = target.tenant || tenants[0]!;
      if (!tenants.includes(tenant)) {
        setMessage(nav.forbidden);
        return;
      }
      const people: Directory["members"] = [];
      let page: number | null = 0;
      do {
        const r: Awaited<ReturnType<typeof access.directory>> =
          await access.directory(
            { tenantId: tenant, ...(page ? { page } : {}) },
            signal,
          );
        if (!r.ok) throw Error();
        people.push(
          ...r.data.members.filter((m) => m.role === "ENG" && m.active),
        );
        page = r.data.nextPage;
      } while (page !== null);
      const rows: Project[] = [];
      let after: string | null = null,
        detail: Query | undefined;
      do {
        const r: Awaited<ReturnType<typeof access.queryProjects>> =
          await access.queryProjects(
            {
              tenantId: tenant,
              ...(target.id ? { projectId: target.id } : {}),
              ...(after ? { after } : {}),
            },
            signal,
          );
        if (!r.ok) {
          setMessage(
            [401, 403, 404].includes(r.status) ? nav.forbidden : l.error,
          );
          return;
        }
        rows.push(...r.data.projects);
        if (target.id) detail = r.data;
        after = r.data.next;
      } while (after);
      if (!signal.aborted)
        setData({
          tenant,
          tenants,
          people,
          rows,
          ...(detail ? { detail } : {}),
        });
    }
    void load()
      .catch((error) => {
        if (!signal.aborted)
          setMessage(
            error instanceof AuthInterruption && error.state === "denied"
              ? nav.forbidden
              : l.error,
          );
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => {
      c.abort();
      pending.current?.abort();
      pending.current = null;
    };
  }, [target, l.error, nav.forbidden]);
  async function write(command: Command) {
    if (pending.current) return;
    const c = new AbortController();
    pending.current = c;
    setBusy(true);
    setMessage("");
    try {
      let result = await access.writeProject(command, c.signal);
      while (result.ok && !c.signal.aborted && sequence.current.length) {
        const next = sequence.current.shift()!;
        command = { ...next, expectedVersion: result.data.version };
        report(
          l.floor +
            " · " +
            (data?.detail?.nodes?.find((x) => x.id === next.parentId)?.label ??
              "") +
            " · " +
            l.saved +
            " " +
            (total.current - sequence.current.length - 1) +
            " / " +
            total.current,
        );
        result = await access.writeProject(command, c.signal);
      }
      if (c.signal.aborted) return;
      if (result.ok) {
        if (command.kind === "CREATE") {
          setCreated(result.data.projectId);
          setRetry(null);
          setBusy(false);
          return;
        }
        restoreZone.current =
          (command.kind === "ADD_NODE" ||
            command.kind === "RENAME_NODE" ||
            command.kind === "REMOVE_NODE") &&
          command.level === "ZONE";
        go(command.tenantId, result.data.projectId, true);
        return;
      }
      if ([401, 403].includes(result.status)) {
        setData(null);
        setRetry(null);
        setMessage(nav.forbidden);
      } else if (result.status >= 500) {
        setMessage(l.error);
        setRetry(command);
      } else {
        setRetry(null);
        setMessage(
          result.error.error === "NODE_IN_USE"
            ? l.used
            : result.status === 422
              ? l.invalid
              : l.conflict,
        );
      }
      setBusy(false);
    } catch (error) {
      if (!c.signal.aborted) {
        if (error instanceof AuthInterruption && error.state === "denied") {
          setData(null);
          setRetry(null);
          setMessage(nav.forbidden);
          setBusy(false);
          return;
        }
        setMessage(l.error);
        setRetry(command);
        setBusy(false);
      }
    } finally {
      if (pending.current === c) pending.current = null;
    }
  }
  const total = useRef(0);
  const props: FormProps = {
    l,
    people: data?.people ?? [],
    director: nav.DIR,
    back: () => go(data?.tenant),
    send: (input, more = []) => {
      if (data && !busy && !retry && !pending.current) {
        sequence.current = more.map((x) => ({
          ...x,
          tenantId: data.tenant,
          commandKey: crypto.randomUUID(),
        }));
        total.current = more.length + 1;
        if (more.length)
          report(l.floor + " · " + l.saved + " 0 / " + total.current);
        void write({
          ...input,
          tenantId: data.tenant,
          commandKey: crypto.randomUUID(),
        });
      }
    },
  };
  return (
    <ApplicationShell
      director={data ? { language, nav } : undefined}
      labels={shell}
      {...(data && {
        workspace: {
          search: language === "ru" ? "Поиск по меню" : "Менюдан издөө",
          empty: language === "ru" ? "Раздел не найден" : "Бөлүм табылган жок",
          account: nav.account,
        },
      })}
      active="projects"
      roleLabel={nav.projects}
      preferences={data && nav.DIR}
      entries={
        data
          ? [
              { key: "projects", label: nav.projects, href: "/projects" },
              {
                key: "teams",
                label: language === "ru" ? "Бригады" : "Бригадалар",
                href: "/brigades",
              },
              { key: "settings", label: nav.settings, href: "/access" },
              { key: "profile", label: nav.account, href: "/login" },
            ]
          : [{ key: "profile", label: nav.account, href: "/login" }]
      }
    >
      <article className={s.page} data-projects="">
        {!matrix && (
          <div className={s.heading}>
            <div>
              <h1>
                {creating
                  ? l.create
                  : (data?.detail?.projects[0]?.name ?? l.title)}
              </h1>
              <small>
                {creating
                  ? l.subtitle
                  : data?.detail
                    ? data.rows[0]?.address
                    : l.intro}
              </small>
            </div>
            {data && !data.detail && !creating && (
              <Button onClick={() => setCreating(true)}>+ {l.create}</Button>
            )}
          </div>
        )}
        {busy && <p role="status">{data ? l.saving : l.wait}</p>}
        {progress && <p role="status">{progress}</p>}
        {message && (
          <div role="alert">
            <span>{message}</span>{" "}
            {!busy && message !== nav.forbidden && message !== l.used && (
              <button
                onClick={() =>
                  retry ? void write(retry) : go(target.tenant, target.id)
                }
              >
                {retry ? l.retry : l.reload}
              </button>
            )}{" "}
            {message === nav.forbidden && <a href="/login">{nav.account}</a>}
          </div>
        )}
        {data && (
          <fieldset disabled={busy || !!retry || !!progress}>
            {data.tenants.length > 1 && !creating && !data.detail && (
              <label>
                {l.org}
                <select
                  value={data.tenant}
                  onChange={(e) => go(e.target.value)}
                >
                  {data.tenants.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            )}
            {creating ? (
              <Create
                {...props}
                language={language}
                created={!!created}
                open={(board) => go(data.tenant, created, false, board)}
              />
            ) : data.detail && matrix ? (
              <Matrix
                l={l}
                language={language}
                project={data.rows[0]!}
                tenantId={data.tenant}
                nodes={data.detail.nodes ?? []}
                initial={location.floor}
                back={() => setMatrix(false)}
                reveal={(x) => {
                  selectLocation({ block: x.parentId ?? "", floor: x.id });
                  setMatrix(false);
                  requestAnimationFrame(() => {
                    const el = document.getElementById("node-" + x.id);
                    el?.focus({ preventScroll: true });
                    el?.scrollIntoView({ block: "center" });
                  });
                }}
              />
            ) : data.detail ? (
              <>
                <p role="status">
                  {target.saved && !message && !busy ? l.saved : null}
                </p>
                <div className={s.row}>
                  <button
                    aria-pressed={!showHistory}
                    onClick={() => toggleHistory(false)}
                  >
                    {l.info}
                  </button>
                  <button
                    aria-pressed={showHistory === true}
                    onClick={() => toggleHistory(true)}
                  >
                    {l.history}
                  </button>
                  {data.rows[0]?.status !== "CLOSED" && (
                    <button
                      aria-pressed={showHistory === "plans"}
                      onClick={() => toggleHistory("plans")}
                    >
                      {planLabels[language].title}
                    </button>
                  )}
                  {data.detail.closure && (
                    <button
                      data-closure-tab=""
                      aria-pressed={showHistory === "closure"}
                      onClick={() => toggleHistory("closure")}
                    >
                      {closureLabels[language].title}
                    </button>
                  )}
                </div>
                {showHistory === "closure" && data.detail.closure ? (
                  <>
                    <button onClick={props.back}>{l.back}</button>
                    <Closure
                      tenant={data.tenant}
                      language={language}
                      project={data.rows[0]!}
                      closure={data.detail.closure}
                      send={props.send}
                      refresh={() => {
                        go(data.tenant, target.id);
                        toggleHistory("closure");
                      }}
                    />
                  </>
                ) : showHistory === "plans" ? (
                  <Plans
                    lock={setBusy}
                    key={data.tenant + target.id}
                    tenantId={data.tenant}
                    projectId={target.id}
                    nodes={data.detail.nodes ?? []}
                    l={planLabels[language]}
                  />
                ) : showHistory ? (
                  <History
                    language={language}
                    l={l}
                    director={nav.DIR}
                    tenantId={data.tenant}
                    projectId={target.id}
                    initial={data.detail.history ?? []}
                    hasMore={!!data.detail.historyMore}
                    onDenied={() => {
                      setData(null);
                      setMessage(nav.forbidden);
                    }}
                  />
                ) : data.rows[0]?.status === "CLOSED" ? (
                  <section className={s.card}>
                    <h2>{closureLabels[language].closed}</h2>
                    <p>{closureLabels[language].info}</p>
                    <button onClick={props.back}>{l.back}</button>
                    <button onClick={() => setMatrix(true)}>
                      {closureLabels[language].matrix}
                    </button>
                    {data.rows[0].progress?.map((r) => (
                      <p key={r.workTypeId}>
                        {language === "ky" ? r.labelKy : r.label} · {r.accepted}{" "}
                        / {r.quantity} {r.unit}
                      </p>
                    ))}
                  </section>
                ) : (
                  <>
                    <Detail
                      matrix={() => {
                        setMatrix(true);
                        document
                          .getElementById("shell-content")
                          ?.scrollTo(0, 0);
                      }}
                      busy={busy}
                      retryPending={!!retry}
                      message={message}
                      language={language}
                      location={location}
                      selectLocation={selectLocation}
                      {...props}
                      project={data.rows[0]!}
                      nodes={data.detail.nodes ?? []}
                    />
                    <Performers
                      language={language}
                      tenantId={data.tenant}
                      projectId={target.id}
                    />
                  </>
                )}
              </>
            ) : (
              <Registry
                {...props}
                rows={data.rows}
                language={language}
                open={(id, board = false) => go(data.tenant, id, false, board)}
              />
            )}
          </fieldset>
        )}
      </article>
    </ApplicationShell>
  );
}
function Registry({
  language,
  l,
  people,
  rows,
  open,
  director,
}: FormProps & {
  language: "ru" | "ky";
  rows: Project[];
  open: (id: string, board?: boolean) => void;
}) {
  const ru = language === "ru";
  const matrixLabel = ru ? "Открыть шахматку" : "Шахматканы ачуу";
  const approved = ru ? "Утверждённые работы" : "Бекитилген иштер";
  const unavailable = ru ? "Нет данных" : "Маалымат жок";
  const blockUnit = "бл.",
    floorUnit = ru ? "эт." : "каб.";
  const [search, q] = useState(
      () => new URLSearchParams(window.location.search).get("q")?.trim() ?? "",
    ),
    [status, filter] = useState(""),
    [reverse, sort] = useState(false),
    [table, view] = useState(false),
    [page, turn] = useState(0);
  const stats = [
    [l.total, rows.length],
    [l.active, rows.filter((p) => p.status === "ACTIVE").length],
    [l.draft, rows.filter((p) => p.status === "DRAFT").length],
    [l.free, rows.filter((p) => !p.foremanId).length],
  ] as const;
  const found = rows
    .filter(
      (p) =>
        (!status || p.status === status) &&
        [p.name, p.address].some((t) =>
          t?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => a.name.localeCompare(b.name) * (reverse ? -1 : 1));
  const shown = found.slice(page * 9, page * 9 + 9);
  const [picked, pick] = useState("");
  const current = shown.find((p) => p.id === picked) ?? shown[0];
  const owner = (p: Project) =>
    p.foremanId
      ? (people.find((m) => m.id === p.foremanId)?.label ?? l.unknown)
      : director;
  const badge = (p: Project) => (
    <span className={s.badge} data-state={p.status}>
      {p.status === "ACTIVE" && (
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12a9 9 0 0 1 15-6.7L21 8m0-5v5h-5M21 12a9 9 0 0 1-15 6.7L3 16m0 5v-5h5" />
        </svg>
      )}
      {p.status === "CLOSED"
        ? closureLabels[language].closed
        : p.status === "ACTIVE"
          ? l.active
          : l.single}
    </span>
  );
  return (
    <>
      <div className={s.stats}>
        {stats.map(([name, value]) => (
          <div className={s.card} key={name}>
            <small>{name}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className={s.card}>
        <div className={s.filters}>
          <label>
            {l.search}
            <input
              type="search"
              placeholder={l.placeholder}
              value={search}
              onChange={(e) => {
                q(e.target.value);
                turn(0);
              }}
            />
          </label>
          <label>
            {l.status}
            <select
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                turn(0);
              }}
            >
              <option value="">{l.all}</option>
              <option value="ACTIVE">{l.active}</option>
              <option value="CLOSED">{closureLabels[language].closed}</option>
              <option value="DRAFT">{l.single}</option>
            </select>
          </label>
          <label>
            {l.sort}
            <select
              value={Number(reverse)}
              onChange={(e) => {
                sort(e.target.value === "1");
                turn(0);
              }}
            >
              <option value="0">{l.nameSort}</option>
              <option value="1">{l.reverse}</option>
            </select>
          </label>
        </div>
        <div className={s.toggle}>
          <button aria-pressed={!table} onClick={() => view(false)}>
            {l.cards}
          </button>
          <button aria-pressed={table} onClick={() => view(true)}>
            {l.table}
          </button>
        </div>
      </div>
      <div className={s.results}>
        <strong role="status">
          {l.found} · {found.length}
        </strong>
        {(search || status || reverse) && (
          <button
            onClick={() => {
              q("");
              filter("");
              sort(false);
              turn(0);
            }}
          >
            {l.reset}
          </button>
        )}
      </div>
      {!found.length && (
        <div className={s.card}>{rows.length ? <>{l.none} </> : l.empty}</div>
      )}
      {table && !!found.length && (
        <div className={s.desktop}>
          <table>
            <thead>
              <tr>
                {[l.name, l.status, l.responsible, l.blocks].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button onClick={() => open(p.id)}>{p.name}</button>
                  </td>
                  <td>{badge(p)}</td>
                  <td>{owner(p)}</td>
                  <td>{p.blocks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div
        className={[table ? s.mobile : s.registry, s.registryLayout].join(" ")}
      >
        {current && (
          <section className={s.card}>
            <h2>
              {l.total} · {found.length}
            </h2>
            {shown.map((p) => {
              const progress =
                p.progress?.length === 1
                  ? measure(p.progress)?.percent
                  : undefined;
              return (
                <button
                  type="button"
                  className={s.projectChoice}
                  key={p.id}
                  aria-pressed={p.id === current.id}
                  onClick={() => {
                    pick(p.id);
                    if (matchMedia("(max-width:767px)").matches)
                      document.getElementById("selected-project")?.focus();
                  }}
                >
                  <strong>{p.name}</strong>
                  <small>
                    {[
                      p.address,
                      p.blocks + " " + blockUnit,
                      p.floors + " " + floorUnit,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  <span>
                    {progress ??
                      (p.status === "DRAFT"
                        ? l.single
                        : p.status === "CLOSED"
                          ? closureLabels[language].closed
                          : l.active)}
                  </span>
                </button>
              );
            })}
          </section>
        )}
        {(current ? [current] : []).map((p) => (
          <div
            id="selected-project"
            tabIndex={-1}
            key={p.id}
            className={s.projectTile}
          >
            <div className={s.card} data-project-card="">
              <div className={s.building}>
                <Icon icon={icon_building_2} size={24} decorative />
                <div>
                  <h2>
                    <button
                      className={s.titleLink}
                      onClick={() => open(p.id)}
                      title={l.open}
                    >
                      {p.name}
                    </button>
                  </h2>
                  <small>
                    {[
                      p.address,
                      p.blocks + " " + blockUnit,
                      p.floors + " " + floorUnit,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
              </div>
              {badge(p)}
              <CardProgress
                project={p}
                ru={ru}
                approved={approved}
                unavailable={unavailable}
              />
              <small className={s.owner}>
                {l.responsible}: {owner(p)}
              </small>
            </div>
            <button className={s.open} onClick={() => open(p.id, true)}>
              {matrixLabel}
            </button>
          </div>
        ))}
      </div>
      {found.length > 9 && (
        <div className={s.row}>
          <button disabled={!page} onClick={() => turn(page - 1)}>
            {l.prev}
          </button>
          {page + 1} / {Math.ceil(found.length / 9)}
          <button
            disabled={(page + 1) * 9 >= found.length}
            onClick={() => turn(page + 1)}
          >
            {l.next}
          </button>
        </div>
      )}
    </>
  );
}

function CardProgress({
  project,
  ru,
  approved,
  unavailable,
}: {
  project: Project;
  ru: boolean;
  approved: string;
  unavailable: string;
}) {
  const [selection, select] = useState("");
  const items = project.progress ?? [];
  const current = items.find((x) => x.workTypeId === selection) ?? items[0];
  const result = current && measure([current]);
  return (
    <div className={s.progress}>
      {current ? (
        <select
          aria-label={approved + " · " + project.name}
          value={current.workTypeId}
          onChange={(e) => select(e.target.value)}
        >
          {items.map((x) => (
            <option key={x.workTypeId} value={x.workTypeId}>
              {ru ? x.label : (x.labelKy ?? x.label)}
            </option>
          ))}
        </select>
      ) : (
        <small>{approved}</small>
      )}
      <span data-percent={result?.percent}>
        {result?.percent ?? unavailable}
      </span>
      {result ? (
        <>
          <progress
            max={100}
            value={Number(result.percent.slice(0, -1).replace(",", "."))}
            aria-label={project.name + " · " + approved}
          />
          <small>
            {progressLabels[ru ? "ru" : "ky"].accepted} · {result.accepted} /{" "}
            {result.quantity} {current?.unit}
          </small>
        </>
      ) : (
        <div aria-hidden="true" />
      )}
    </div>
  );
}
