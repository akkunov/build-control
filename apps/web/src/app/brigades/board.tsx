"use client";
import Link from "next/link";
import { displayDate } from "../date-field";

import { useState, useEffect, useRef } from "react";
import { access, readSession } from "../login/auth-request";
import { ru, ky, reviewLabels } from "./board-labels";
import { ReviewEvent } from "./review-event";
import {
  useAssignmentActions,
  type Scope,
  type Page,
} from "./use-assignment-actions";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import { Button } from "@build-control/ui";
import { ConsumptionPanel } from "./consumption";
import { Submission, reportWords } from "./submission";
import { AssignmentForm } from "./assignment-form";
import { clearReports, selectReportScope } from "./queue";
import { Matrix } from "../projects/matrix";
import type { ProjectLabels } from "@build-control/i18n/messages";
import type { Query } from "../projects/projects";
import b from "./brigades.module.css";
import { Multi } from "./multi";
import s from "../projects/projects.module.css";

import { Journal, defectLabels, urgent } from "./defects";
import { workSections, accountHref } from "../work/sections";
import reviewStyle from "./review.module.css";
type Option = { owner: string; scope: Scope; label: string };
type Person = { id: string; label: string };
async function scopes(signal: AbortSignal, l: typeof ru) {
  const session = await readSession(signal);
  if (session.kind !== "authenticated" || !session.actor) throw Error();
  const owner = session.actor;
  clearReports(owner);
  const result: Option[] = [];
  const seen = new Set<string>();
  for (const { tenantId, role } of session.workScopes ?? []) {
    if (role === "DIR")
      result.push({
        owner,
        scope: { tenantId },
        label: l.registry + " · " + tenantId.slice(0, 8),
      });
    const kind = role === "BRG" ? "crew" : "project";
    if (seen.has(tenantId + kind)) continue;
    seen.add(tenantId + kind);
    let after: string | null = null;
    do {
      const r: Awaited<ReturnType<typeof access.scopes>> = await access.scopes(
        { tenantId, kind, ...(after ? { after } : {}) },
        signal,
      );
      if (!r.ok) throw Error();
      for (const item of r.data.resources)
        result.push({
          owner,
          scope:
            kind === "crew"
              ? { tenantId, brigadeId: item.id }
              : { tenantId, projectId: item.id },
          label: item.label,
        });
      after = r.data.next;
    } while (after);
  }
  return result;
}
async function load(scope: Scope, signal: AbortSignal) {
  const page: Page = { crews: [], tasks: [], lines: [], events: [] };
  const leaders: Person[] = [];
  if (!scope.projectId && !scope.brigadeId) {
    let number: number | null = 0;
    do {
      const d: Awaited<ReturnType<typeof access.directory>> =
        await access.directory(
          { tenantId: scope.tenantId, page: number },
          signal,
        );
      if (!d.ok) throw Error();
      leaders.push(
        ...d.data.members.filter((m) => m.active && m.role === "BRG"),
      );
      number = d.data.nextPage;
    } while (number !== null);
  }
  let after: string | undefined;
  for (;;) {
    const r: Awaited<ReturnType<typeof access.queryBrigades>> =
      await access.queryBrigades(
        { ...scope, ...(after ? { after } : {}) },
        signal,
      );
    if (!r.ok) throw Error();
    const { crews, tasks, lines } = r.data;
    const end = [crews, tasks, lines]
      .flatMap((rows) => (rows.length === 50 ? [rows[49]!.id] : []))
      .sort()[0];
    const include = (x: { id: string }) => !end || x.id <= end;
    page.crews.push(...crews.filter(include));
    page.tasks.push(...tasks.filter(include));
    page.lines.push(...lines.filter(include));
    if (!end) return { ...page, leaders };
    after = end;
  }
}
const lBack = (language: "ru" | "ky") =>
  language === "ru" ? ru.jobs : ky.jobs;
function EngineerProject({
  tenantId,
  projectId,
  language,
  labels,
  back,
}: {
  tenantId: string;
  projectId: string;
  language: "ru" | "ky";
  labels: ProjectLabels;
  back: () => void;
}) {
  const [data, set] = useState<Query>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    void access
      .queryProjects({ tenantId, projectId }, c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        if (r.ok && r.data.projects[0]?.id === projectId) set(r.data);
        else fail(true);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [tenantId, projectId]);
  if (!data?.projects[0])
    return (
      <div>
        <p role="status">{failed ? labels.error : labels.wait}</p>
        <button onClick={back}>{lBack(language)}</button>
      </div>
    );
  return (
    <Matrix
      project={data.projects[0]}
      tenantId={tenantId}
      nodes={data.nodes ?? []}
      l={labels}
      language={language}
      initial=""
      back={back}
    />
  );
}
export function Brigades({
  labels,
  language,
  shell,
  nav,
}: {
  labels: ProjectLabels;
  language: "ru" | "ky";
  shell: ShellLabels;
  nav: { projects: string; settings: string; account: string; DIR: string };
}) {
  const l = language === "ru" ? ru : ky;
  const [options, setOptions] = useState<Option[]>(),
    [index, choose] = useState(0),
    [epoch, refresh] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    void scopes(ac.signal, l)
      .then((r) => {
        if (!ac.signal.aborted) {
          const tenant = new URLSearchParams(window.location.search).get(
            "tenant",
          );
          if (tenant && !epoch) {
            const params = new URLSearchParams(window.location.search);
            const project = params.get("project"),
              crew = params.get("crew");
            const initial = r.findIndex(
              ({ scope }) =>
                scope.tenantId === tenant &&
                (project === null || scope.projectId === project) &&
                (crew === null || scope.brigadeId === crew),
            );
            if (initial < 0) {
              fail(true);
              return;
            }
            const target =
              !project && !crew && params.get("view") === "journal"
                ? r.findIndex(
                    (o) => o.scope.tenantId === tenant && !!o.scope.projectId,
                  )
                : -1;
            choose(target < 0 ? initial : target);
            if (project && window.location.hash === "#matrix")
              toggleMatrix(true);
          }
          setOptions(r);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, [epoch, l]);
  const option = options?.[index];
  useEffect(() => {
    if (option) selectReportScope(option.owner, option.scope.tenantId);
  }, [option]);
  const [showMatrix, toggleMatrix] = useState(false);
  const [initial, setInitial] = useState("");
  function navigate(i: number, id = "") {
    if (option?.scope.tenantId !== options?.[i]?.scope.tenantId) clearReports();
    toggleMatrix(false);
    setInitial(id);
    choose(i);
  }
  const registryIndex =
    options?.findIndex(
      (o) =>
        o.scope.tenantId === option?.scope.tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    ) ?? -1;

  const director =
    option &&
    options?.some(
      (o) =>
        o.scope.tenantId === option.scope.tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    );
  const teams = {
    key: "teams" as const,
    label: language === "ru" ? "Бригады" : "Бригадалар",
    href: "/brigades",
  };
  const account = {
    key: "profile" as const,
    label: nav.account,
    href: accountHref(
      option?.scope.brigadeId ? "BRG" : undefined,
      option?.scope.tenantId ?? "",
    ),
  };
  return (
    <ApplicationShell
      pending={!options && !failed}
      director={
        director && option
          ? { language, nav, tenant: option.scope.tenantId }
          : undefined
      }
      labels={shell}

      workspace={{
        search: language === "ru" ? "Поиск по меню" : "Менюдан издөө",
        empty: language === "ru" ? "Раздел не найден" : "Бөлүм табылган жок",
        account: nav.account,
      }}
      active={director ? "teams" : option?.scope.brigadeId ? "tasks" : "work"}
      roleLabel={teams.label}
      preferences={director ? nav.DIR : language.toUpperCase()}
      entries={
        director
          ? [
              { key: "projects", label: nav.projects, href: "/projects" },
              teams,
              { key: "settings", label: nav.settings, href: "/access" },
              account,
            ]
          : [
              {
                key: "home" as const,
                href: "/home",
                label: language === "ru" ? "Главная" : "Башкы бет",
              },
              ...(option
                ? workSections(
                    option.scope.brigadeId ? "BRG" : "ENG",
                    option.scope.tenantId,
                    language,
                  )
                : []),
              account,
            ]
      }
    >
      <article className={[s.page, b.page].join(" ")}>
        <div className={s.heading}>
          <div>
            <h1>
              {director && !option?.scope.projectId ? teams.label : l.title}
            </h1>
            <small>{l.subtitle}</small>
          </div>
          <button
            onClick={() => {
              navigate(0);
              fail(false);
              setOptions(undefined);
              refresh((v) => v + 1);
            }}
          >
            {l.retry}
          </button>
        </div>
        {failed ? (
          <p role="alert">{l.fail}</p>
        ) : !options ? (
          <p>{l.loading}</p>
        ) : !option ? (
          <p>{l.noScope}</p>
        ) : (
          <>
            <div className={b.bar}>
              {director && option.scope.projectId && registryIndex >= 0 && (
                <button onClick={() => navigate(registryIndex)}>
                  ← {l.registry}
                </button>
              )}
              <label>
                {l.scope}
                <select
                  value={index}
                  onChange={(e) => navigate(Number(e.target.value))}
                >
                  {options.map((o, i) => (
                    <option key={JSON.stringify(o.scope)} value={i}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!director && option.scope.projectId && !showMatrix && (
              <button onClick={() => toggleMatrix(true)}>{labels.board}</button>
            )}
            {!director && option.scope.projectId && showMatrix ? (
              <EngineerProject
                key={index}
                labels={labels}
                language={language}
                tenantId={option.scope.tenantId}
                projectId={option.scope.projectId}
                back={() => toggleMatrix(false)}
              />
            ) : (
              <Board
                owner={option.owner}
                initial={initial}
                options={options}
                navigate={navigate}
                key={index}
                scope={option.scope}
                l={l}
              />
            )}
          </>
        )}
      </article>
    </ApplicationShell>
  );
}
function Board({
  owner,
  scope,
  l,
  initial,
  options,
  navigate,
}: {
  owner: string;
  initial: string;
  options: Option[];
  navigate: (i: number, id: string) => void;
  scope: Scope;
  l: typeof ru;
}) {
  const dl = l === ru ? defectLabels.ru : defectLabels.ky;
  const rl = l === ru ? reviewLabels.ru : reviewLabels.ky;
  const [queue, chooseQueue] = useState(() =>
      scope.projectId &&
      new URLSearchParams(window.location.search).get("view") === "journal"
        ? "journal"
        : "",
    ),
    [floor, chooseFloor] = useState(""),
    [zone, chooseZone] = useState("");
  const words = l === ru ? reportWords.ru : reportWords.ky;
  const [data, set] = useState<Awaited<ReturnType<typeof load>>>(),
    [epoch, reload] = useState(0),
    [multi, batch] = useState(false),
    [crewId, selectCrew] = useState(initial),
    [profile, inspect] = useState(""),
    [leader, byLeader] = useState(""),
    [order, sort] = useState("label" as "label" | "leader"),
    [pickProject, pick] = useState(""),
    [table, setTable] = useState(false),
    [permission, setPermission] = useState(""),
    [state, setState] = useState(""),
    [creating, setCreating] = useState(false),
    [filter, search] = useState("");
  const actions = useAssignmentActions(
    owner,
    scope,
    l,
    () => {
      setCreating(false);
      search("");
      setPermission("");
      setState("");
      show(undefined);
      set(undefined);
      reload((v) => v + 1);
    },
    () => set(undefined),
  );
  const { busy, wait, message, notify, history, show, run, transfer } = actions;
  const journalHeading = useRef<HTMLHeadingElement>(null);
  const enterJournal = useRef(queue === "journal");
  useEffect(() => {
    if (enterJournal.current && data && journalHeading.current) {
      enterJournal.current = false;
      journalHeading.current.focus({ preventScroll: true });
      journalHeading.current.scrollIntoView({ block: "center" });
    }
  }, [data]);
  useEffect(() => {
    const ac = new AbortController();
    void load(scope, ac.signal)
      .then((r) => {
        if (!ac.signal.aborted) set(r);
      })
      .catch(() => {
        if (!ac.signal.aborted) notify(l.fail);
      });
    return () => ac.abort();
  }, [scope, epoch, l]);
  const landed = useRef(false);
  useEffect(() => {
    if (!data || landed.current) return;
    landed.current = true;
    const id = window.location.hash.slice(1);
    if (id === "new-crew") {
      setCreating(true);
      return;
    }
    if (
      id.startsWith("crew-") &&
      data.crews.some((c) => "crew-" + c.id === id)
    ) {
      inspect(id.slice(5));
      return;
    }
    const selectedLine = data.lines.find((line) => id === "assign-" + line.id);
    if (id === "assign" || id === "consumption" || selectedLine) {
      const section = document.getElementById(selectedLine ? "assign" : id);
      if (section instanceof HTMLDetailsElement) {
        section.open = true;
        section.querySelector("summary")?.focus();
        section.scrollIntoView({ block: "center" });
      }
      return;
    }
    const task = data.tasks.find(
      (t) => id === "task-" + t.id || id === "review-" + t.id,
    );
    if (!task) return;
    const node = document.getElementById("task-" + task.id);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "start" });
    if (id.startsWith("review-")) void run(task.id);
  }, [data]);
  if (!data)
    return <p role="status">{message === l.fail ? message : l.loading}</p>;
  const { tenantId, projectId, brigadeId } = scope;
  const work = (r: { work: string; workKy: string | null }) =>
    l === ky ? (r.workKy ?? r.work) : r.work;
  const enabled = data.crews.filter((c) => c.enabled).length;
  const projects = options
    .map((o, i) => ({ ...o, i }))
    .filter((o) => o.scope.tenantId === tenantId && o.scope.projectId);
  const crewActions = (id: string) => (
    <div className={b.actions}>
      {projects.length > 0 && (
        <button
          className={b.primary}
          onClick={() => pick(pickProject === id ? "" : id)}
        >
          {l.assign}
        </button>
      )}
      {pickProject === id && (
        <label>
          {l.pick}
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) navigate(Number(e.target.value), id);
            }}
          >
            <option value="" disabled>
              {l.pick}
            </option>
            {projects.map((o) => (
              <option key={o.i} value={o.i}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        onClick={() => {
          inspect(id);
          document.getElementById("shell-content")?.scrollTo(0, 0);
        }}
      >
        {l.profile}
      </button>
    </div>
  );
  const badge = (enabled: boolean) => (
    <span className={enabled ? b.ready : b.pending}>
      {enabled ? l.ready : l.grant}
    </span>
  );
  const crews = data.crews.filter(
    (c) =>
      (!leader || leader === c.leader) &&
      (!permission || String(c.enabled) === permission) &&
      [c.label, c.leader]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  crews.sort((a, b) =>
    a[order].localeCompare(b[order], undefined, { numeric: true }),
  );
  const card = data.crews.find((c) => c.id === profile);
  if (card && !projectId && !brigadeId)
    return (
      <CrewProfile
        l={l}
        crew={card}
        options={options}
        tenantId={tenantId}
        navigate={navigate}
        back={() => {
          inspect("");
          pick("");
        }}
      />
    );
  const selected = data.crews.find((c) => c.id === crewId);
  const assigned = data.tasks.filter((t) => !crewId || t.brigadeId === crewId);
  const canReview =
    projectId &&
    !options.some(
      (o) =>
        o.scope.tenantId === tenantId &&
        !o.scope.projectId &&
        !o.scope.brigadeId,
    );
  const tasks = assigned.filter(
    (t) =>
      (!floor || t.floor === floor) &&
      (!zone || t.zoneName === zone) &&
      (!queue ||
        (queue === "journal"
          ? t.defects.length > 0
          : queue === "danger"
            ? urgent(t)
            : queue === "extra"
              ? t.extras.length > 0
              : queue === "pending"
                ? t.waitingCount > 0
                : queue === "returned"
                  ? /[1-9]/.test(t.returned)
                  : /[1-9]/.test(t.accepted))) &&
      (!state || t.state === state) &&
      [t.segment, t.brigade, t.zone, t.project, work(t)]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  return (
    <fieldset disabled={busy}>
      {message && <p role="status">{message}</p>}
      {!projectId && !brigadeId ? (
        <>
          {!creating && (
            <section className={s.card}>
              <small>{l.summary}</small>
              <div className={b.metrics}>
                {[
                  [l.all, data.crews.length],
                  [l.ready, enabled],
                  [l.grant, data.crews.length - enabled],
                ].map(([label, n]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
          {creating ? (
            <div className={b.createPanel}>
              <form
                className={s.card}
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = new FormData(e.currentTarget);
                  void run({
                    kind: "CREATE_BRIGADE",
                    tenantId,
                    commandKey: crypto.randomUUID(),
                    label: String(v.get("label")),
                    leaderId: String(v.get("leader")),
                  });
                }}
              >
                <label>
                  {l.crew}
                  <input required maxLength={120} name="label" />
                </label>
                <label>
                  {l.leader}
                  <select name="leader" required>
                    {data.leaders.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={b.actions}>
                  <button className={b.primary} disabled={!data.leaders.length}>
                    {l.create}
                  </button>
                  <button type="button" onClick={() => setCreating(false)}>
                    {l.previous}
                  </button>
                </div>
              </form>
              <section className={s.card}>
                <h2>{l.access}</h2>
                <p>{l.help}</p>
                <Link prefetch={false} className={b.link} href="/access">
                  {l.settings}
                </Link>
              </section>
            </div>
          ) : (
            <>
              <section className={s.card}>
                <input
                  type="search"
                  aria-label={l.findCrew}
                  placeholder={l.findCrew}
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <div className={b.filters}>
                  <label>
                    {l.leader}
                    <select
                      value={leader}
                      onChange={(e) => byLeader(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {Array.from(new Set(data.crews.map((c) => c.leader))).map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    {l.access}
                    <select
                      value={permission}
                      onChange={(e) => setPermission(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      <option value="true">{l.ready}</option>
                      <option value="false">{l.grant}</option>
                    </select>
                  </label>
                  <label>
                    {l.sort}
                    <select
                      value={order}
                      onChange={(e) =>
                        sort(e.target.value === "leader" ? "leader" : "label")
                      }
                    >
                      <option value="label">{l.byName}</option>
                      <option value="leader">{l.byLeader}</option>
                    </select>
                  </label>
                </div>
                <div className={b.toolbar}>
                  <button aria-pressed={!table} onClick={() => setTable(false)}>
                    {l.cards}
                  </button>
                  <button aria-pressed={table} onClick={() => setTable(true)}>
                    {l.table}
                  </button>
                  <button
                    onClick={() => {
                      search("");
                      setPermission("");
                      sort("label");
                      byLeader("");
                    }}
                  >
                    {l.reset}
                  </button>
                  <Button onClick={() => setCreating(true)}>{l.create}</Button>
                  <Link prefetch={false} className={b.link} href="/access">
                    {l.settings}
                  </Link>
                </div>
              </section>
              <strong role="status">
                {l.found} · {crews.length} / {data.crews.length}
              </strong>
              {!crews.length ? (
                <p className={s.card} role="status">
                  {l.none}
                </p>
              ) : table ? (
                <div className={b.scroll}>
                  <table aria-label={l.registry}>
                    <thead>
                      <tr>
                        {[l.crew, l.leader, l.access, l.tasks].map((v) => (
                          <th key={v}>{v}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {crews.map((c) => (
                        <tr key={c.id}>
                          <th scope="row">{c.label}</th>
                          <td>{c.leader}</td>
                          <td>{badge(c.enabled)}</td>
                          <td>{crewActions(c.id)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className={b.grid}>
                  {crews.map((c) => (
                    <article className={s.card} key={c.id}>
                      <div className={b.identity}>
                        <strong aria-hidden="true">{initials(c.label)}</strong>
                        <div>
                          <h3>{c.label}</h3>
                          <small>
                            {l.leader} · {c.leader}
                          </small>
                        </div>
                      </div>
                      {badge(c.enabled)}
                      {crewActions(c.id)}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {projectId && (
            <label>
              {l.crew}
              <select
                value={crewId}
                onChange={(e) => {
                  selectCrew(e.target.value);
                  chooseFloor("");
                  chooseZone("");
                  setState("");
                  search("");
                  show(undefined);
                }}
              >
                <option value="">{l.all}</option>
                {data.crews.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <section className={s.card}>
              <h2>{selected.label}</h2>
              <p>
                {l.leader} · {selected.leader}
              </p>
              {badge(selected.enabled)}
              <div className={b.metrics}>
                <p>
                  {l.tasks} · {assigned.length}
                </p>
                <p>
                  {l.issues} ·{" "}
                  {
                    assigned.filter(
                      (t) => (!state || t.state === state) && t.obstacle,
                    ).length
                  }
                </p>
                <p>
                  {l.needs} ·{" "}
                  {
                    assigned.filter(
                      (t) => (!state || t.state === state) && t.materialNeed,
                    ).length
                  }
                </p>
              </div>
            </section>
          )}
          {projectId && enabled > 0 && data.lines.length > 0 && (
            <section className={s.card}>
              <button aria-pressed={multi} onClick={() => batch(!multi)}>
                {l.multi}
              </button>
              {multi && (
                <Multi
                  initial={crewId}
                  lines={data.lines}
                  crews={data.crews}
                  tenantId={tenantId}
                  projectId={projectId}
                  ky={l === ky}
                  l={l}
                  lockBoard={wait}
                  done={(n) => {
                    batch(false);
                    set(undefined);
                    show(undefined);
                    search("");
                    setState("");
                    selectCrew("");
                    notify(n ? l.saved + " · " + n : "");
                    reload((v) => v + 1);
                  }}
                />
              )}
            </section>
          )}
          {projectId && !multi && (
            <details className={s.card} id="assign">
              <summary>{l.assign}</summary>
              {!data.lines.length ? (
                <p>{l.noLines}</p>
              ) : !enabled ? (
                <p>{l.grant}</p>
              ) : (
                <AssignmentForm
                  data={data}
                  owner={owner}
                  projectId={projectId}
                  tenantId={tenantId}
                  language={l === ru ? "ru" : "ky"}
                  l={l}
                  initialCrew={selected?.enabled ? crewId : ""}
                  allowDraft={!!canReview}
                  submit={(body) => void run(body)}
                />
              )}
            </details>
          )}
          <h2 ref={journalHeading} tabIndex={-1}>
            {queue === "journal" ? dl.journal : l.tasks}
          </h2>
          {data.tasks.some(urgent) && (
            <section
              role="alert"
              className={reviewStyle.record}
              data-critical="true"
            >
              <strong>
                {dl.critical} · {data.tasks.filter(urgent).length}
              </strong>
              <p>{dl.urgent}</p>
              <button
                type="button"
                onClick={() => {
                  chooseQueue("danger");
                  selectCrew("");
                  setState("");
                  search("");
                  chooseFloor("");
                  chooseZone("");
                  show(undefined);
                }}
              >
                {dl.journal}
              </button>
            </section>
          )}
          <div className={reviewStyle.tabs}>
            {(
              [
                ["", rl.all, assigned.length],
                [
                  "journal",
                  dl.journal,
                  assigned.reduce((a, t) => a + t.defects.length, 0),
                ],
                [
                  "extra",
                  dl.extra,
                  assigned.reduce((a, t) => a + t.extras.length, 0),
                ],
                [
                  "pending",
                  rl.waiting,
                  assigned.reduce((n, t) => n + t.waitingCount, 0),
                ],
                [
                  "returned",
                  rl.back,
                  assigned.filter((t) => /[1-9]/.test(t.returned)).length,
                ],
                [
                  "accepted",
                  rl.accepted,
                  assigned.filter((t) => /[1-9]/.test(t.accepted)).length,
                ],
              ] as const
            ).map(([id, title, count]) => (
              <button
                type="button"
                key={id}
                aria-pressed={queue === id}
                onClick={() => {
                  chooseQueue(id);
                  setState("");
                  search("");
                  chooseFloor("");
                  chooseZone("");
                  show(undefined);
                }}
              >
                {title} · {count}
              </button>
            ))}
          </div>
          <div className={b.bar}>
            <label>
              {rl.floor}
              <select
                value={floor}
                onChange={(e) => {
                  chooseFloor(e.target.value);
                  chooseZone("");
                }}
              >
                <option value="">{l.any}</option>
                {Array.from(new Set(data.tasks.map((t) => t.floor))).map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              {rl.zone}
              <select value={zone} onChange={(e) => chooseZone(e.target.value)}>
                <option value="">{l.any}</option>
                {Array.from(
                  new Set(
                    data.tasks
                      .filter((t) => !floor || t.floor === floor)
                      .map((t) => t.zoneName),
                  ),
                ).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={b.bar}>
            <label>
              {l.search}
              <input value={filter} onChange={(e) => search(e.target.value)} />
            </label>
            <label>
              {l.state}
              <select value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">{l.any}</option>
                {(["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"] as const).map(
                  (v) => (
                    <option key={v} value={v}>
                      {l[v]}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <ConsumptionPanel
            key={[tenantId, projectId, brigadeId, crewId].join(":")}
            tenantId={tenantId}
            assignmentIds={tasks.map((t) => t.id)}
            labels={Object.fromEntries(
              tasks.map((t) => [
                t.id,
                [t.project, t.brigade, work(t)].join(" · "),
              ]),
            )}
            ky={l !== ru}
            role={brigadeId ? "BRG" : canReview ? "ENG" : "DIR"}
          />
          {!tasks.length && <p>{l.empty}</p>}
          {tasks.map((t) => {
            const key = {
              tenantId,
              projectId: t.projectId,
              assignmentId: t.id,
              brigadeId: t.brigadeId,
              expectedVersion: t.version,
            };
            return (
              <article
                className={s.card}
                id={"task-" + t.id}
                tabIndex={-1}
                key={t.id}
              >
                <h3>
                  {work(t)} · {t.quantity} {t.unit}
                </h3>
                <p>
                  {t.project} · {t.zone} · {t.segment}
                </p>
                <strong>
                  {t.brigade} · {l[t.state]}
                </strong>
                <p>
                  {l.deadline} · {displayDate(t.deadline)}
                </p>
                <p>{t.description}</p>
                {t.materialNeed && (
                  <p>
                    {l.need} · {t.materialNeed}
                  </p>
                )}
                {t.state === "IN_PROGRESS" && (
                  <p data-pending={t.id}>
                    <strong>
                      {rl.accepted} · {t.accepted} {t.unit}
                    </strong>{" "}
                    · {rl.back} · {t.returned} {t.unit} · {words.waiting} ·{" "}
                    {t.pending} {t.unit} · {words.available} · {t.available}{" "}
                    {t.unit}
                  </p>
                )}
                <Journal
                  task={t}
                  tenantId={tenantId}
                  l={dl}
                  role={brigadeId ? "BRG" : canReview ? "ENG" : "DIR"}
                  save={(c) => void run(c)}
                  photo={(parent, id) => void transfer(parent, id, "defect")}
                />
                {brigadeId && !urgent(t) && t.state === "IN_PROGRESS" && (
                  <Submission
                    owner={owner}
                    task={t}
                    tenantId={tenantId}
                    ky={l !== ru}
                    refresh={(msg) => {
                      notify(msg);
                      show(undefined);
                      set(undefined);
                      reload((v) => v + 1);
                    }}
                  />
                )}
                {t.drawings.map((file, i) => (
                  <button key={file} onClick={() => void transfer(t.id, file)}>
                    {l.drawing} {i + 1}
                  </button>
                ))}
                {projectId && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const file = new FormData(e.currentTarget).get("drawing");
                      if (file instanceof File && file.size)
                        void transfer(t.id, file);
                    }}
                  >
                    <label>
                      {l.drawing}
                      <input
                        name="drawing"
                        type="file"
                        required
                        accept="image/png,image/jpeg,application/pdf"
                      />
                    </label>
                    <button>{l.upload}</button>
                  </form>
                )}
                {t.obstacle && (
                  <p>
                    {l.reason} · {t.obstacle}
                  </p>
                )}
                {projectId && !urgent(t) && (
                  <details>
                    <summary>{l.handover}</summary>
                    {t.transferable ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const v = new FormData(e.currentTarget);
                          void run({
                            tenantId,
                            projectId,
                            kind: "HANDOVER",
                            sourceId: t.id,
                            brigadeId: String(v.get("target")),
                            quantity: String(v.get("qty")).replace(",", "."),
                            expectedVersion: t.version,
                            reason: String(v.get("why")),
                            segment: String(v.get("segment")),
                            commandKey: crypto.randomUUID(),
                          });
                        }}
                      >
                        <p>
                          {l.available} · {t.transferable} {t.unit}
                        </p>
                        <label>
                          {l.crew}
                          <select name="target" required>
                            {data.crews
                              .filter((c) => c.enabled && c.id !== t.brigadeId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          {l.segment}
                          <input name="segment" maxLength={180} required />
                        </label>
                        <label>
                          {l.qty}
                          <input name="qty" inputMode="decimal" required />
                        </label>
                        <label>
                          {l.why}
                          <input name="why" maxLength={500} required />
                        </label>
                        <button>{l.handover}</button>
                      </form>
                    ) : (
                      <p>{l.locked}</p>
                    )}
                  </details>
                )}
                {brigadeId && /[1-9]/.test(t.quantity) && (
                  <>
                    <div className={s.row}>
                      {t.state !== "IN_PROGRESS" && (
                        <button
                          onClick={() =>
                            void run({
                              ...key,
                              kind: t.state === "ASSIGNED" ? "ACK" : "START",
                              commandKey: crypto.randomUUID(),
                            })
                          }
                        >
                          {t.state === "ASSIGNED" ? l.ack : l.start}
                        </button>
                      )}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run({
                          ...key,
                          kind: "OBSTACLE",
                          reason: String(
                            new FormData(e.currentTarget).get("reason"),
                          ),
                          commandKey: crypto.randomUUID(),
                        });
                      }}
                    >
                      <label>
                        {l.reason}
                        <input name="reason" required maxLength={1000} />
                      </label>
                      <button>{l.report}</button>
                    </form>
                  </>
                )}
                {history?.id === t.id ? (
                  <>
                    <button onClick={() => show(undefined)}>{l.close}</button>
                    <ol>
                      {history.events.map((e) => (
                        <li key={e.version}>
                          {e.at} · {e.actor} · {l[e.state]} {e.obstacle}
                          <ReviewEvent
                            event={e}
                            task={t}
                            events={history.events}
                            tenantId={tenantId}
                            crew={!!brigadeId}
                            canReview={!!canReview}
                            language={l === ru ? "ru" : "ky"}
                            actions={actions}
                          />
                          {e.handover && (
                            <p>
                              {l.why} · {e.handover}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <button onClick={() => void run(t.id)}>
                    {canReview && queue === "pending" ? rl.open : l.history}
                  </button>
                )}
              </article>
            );
          })}
        </>
      )}
    </fieldset>
  );
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.replace("№", "").slice(0, 1))
    .join("")
    .toUpperCase();
}
function CrewProfile({
  crew,
  l,
  options,
  tenantId,
  navigate,
  back,
}: {
  crew: Page["crews"][number];
  l: typeof ru;
  options: Option[];
  tenantId: string;
  navigate: (i: number, id: string) => void;
  back: () => void;
}) {
  const [rows, setRows] = useState<Page["tasks"]>(),
    [partial, mark] = useState(false),
    [tab, switchTab] = useState("jobs"),
    [needle, search] = useState(""),
    [project, pick] = useState(""),
    [state, filter] = useState(""),
    [detail, show] = useState(""),
    [epoch, refresh] = useState(0);
  const [events, history] = useState<Page["events"]>(),
    [failed, fail] = useState(false);
  const projects = options
    .map((o, i) => ({ ...o, i }))
    .filter((o) => o.scope.tenantId === tenantId && o.scope.projectId);
  useEffect(() => {
    const ac = new AbortController();
    const scopes = options.filter(
      (o) => o.scope.tenantId === tenantId && o.scope.projectId,
    );
    const tasks: Page["tasks"] = [];
    async function read() {
      while (scopes.length && !ac.signal.aborted) {
        const item = scopes.shift()!;
        try {
          const result = await load(item.scope, ac.signal);
          tasks.push(...result.tasks.filter((t) => t.brigadeId === crew.id));
        } catch {
          if (!ac.signal.aborted) mark(true);
        }
      }
    }
    void Promise.all([read(), read()]).then(() => {
      if (!ac.signal.aborted)
        setRows(tasks.sort((a, b) => a.deadline.localeCompare(b.deadline)));
    });
    return () => ac.abort();
  }, [options, tenantId, crew.id, epoch]);
  const current = rows?.find((r) => r.id === detail);
  useEffect(() => {
    if (!current) return;
    const ac = new AbortController();
    async function read(task: Page["tasks"][number]) {
      const all: Page["events"] = [];
      for (;;) {
        const before = all.at(-1)?.version;
        const result = await access.queryBrigades(
          {
            tenantId,
            projectId: task.projectId,
            assignmentId: task.id,
            ...(before ? { before } : {}),
          },
          ac.signal,
        );
        if (ac.signal.aborted) return;
        if (!result.ok) throw Error();
        all.push(...result.data.events);
        if (result.data.events.length < 50) break;
      }
      history(all);
    }
    void read(current).catch(() => {
      if (!ac.signal.aborted) fail(true);
    });
    return () => ac.abort();
  }, [current, tenantId]);
  const work = (r: Page["tasks"][number]) =>
    l === ky ? (r.workKy ?? r.work) : r.work;
  const tasks =
    rows?.filter(
      (t) =>
        (!project || t.projectId === project) &&
        (!state || state === t.state) &&
        [work(t), t.zone, t.project, t.segment]
          .join(" ")
          .toLowerCase()
          .includes(needle.trim().toLowerCase()),
    ) ?? [];
  const assigned = projects.filter((o) =>
    rows?.some((t) => t.projectId === o.scope.projectId),
  );
  return (
    <div className={b.profile}>
      <div className={b.bar}>
        <button onClick={back}>← {l.returnList}</button>
        <button
          onClick={() => {
            setRows(undefined);
            mark(false);
            refresh((v) => v + 1);
            show("");
          }}
        >
          {l.retry}
        </button>
      </div>
      <section className={s.card}>
        <div className={b.identity}>
          <strong aria-hidden="true">{initials(crew.label)}</strong>
          <div>
            <h2>{crew.label}</h2>
            <small>
              {l.leader} · {crew.leader}
            </small>
          </div>
        </div>
        <span className={crew.enabled ? b.ready : b.pending}>
          {crew.enabled ? l.ready : l.grant}
        </span>
        <small>{assigned.map((o) => o.label).join(" · ")}</small>
      </section>
      {partial && <p role="alert">{l.incomplete}</p>}
      {!rows ? (
        <p role="status">{l.loading}</p>
      ) : (
        <>
          <section className={s.card}>
            <small>{l.summary}</small>
            <div className={b.metrics}>
              {[
                [l.jobs, rows.length],
                [
                  l.IN_PROGRESS,
                  rows.filter((t) => t.state === "IN_PROGRESS").length,
                ],
                [l.objects, assigned.length],
              ].map(([label, n]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
          </section>
          <div className={b.tabs}>
            {(["jobs", "objects", "timeline"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  switchTab(k);
                  show("");
                }}
              >
                {l[k]}
              </button>
            ))}
          </div>
          <section className={s.card}>
            {tab === "objects" ? (
              projects.map((o) => (
                <div className={b.taskRow} key={o.i}>
                  <strong>{o.label}</strong>
                  <small>
                    {l.tasks} ·{" "}
                    {
                      rows.filter((t) => t.projectId === o.scope.projectId)
                        .length
                    }
                  </small>
                  <button onClick={() => navigate(o.i, crew.id)}>
                    {l.assign}
                  </button>
                </div>
              ))
            ) : (
              <>
                <h2>{tab === "jobs" ? l.jobs : l.timeline}</h2>
                <div className={b.filters}>
                  <label>
                    {l.search}
                    <input
                      type="search"
                      value={needle}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <label>
                    {l.objects}
                    <select
                      value={project}
                      onChange={(e) => pick(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {assigned.map((o) => (
                        <option key={o.i} value={o.scope.projectId}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l.state}
                    <select
                      value={state}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">{l.any}</option>
                      {(
                        ["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"] as const
                      ).map((k) => (
                        <option key={k} value={k}>
                          {l[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <small>
                  {l.found} · {tasks.length} / {rows.length}
                </small>
                {!tasks.length && <p>{l.empty}</p>}
                {tasks.map((t) => (
                  <article className={b.taskRow} key={t.id}>
                    <div>
                      <h3>
                        {work(t)} · {t.segment}
                      </h3>
                      <small>
                        {t.project} · {t.zone}
                      </small>
                    </div>
                    <strong>
                      {t.quantity} {t.unit}
                    </strong>
                    <span className={t.obstacle ? b.pending : b.ready}>
                      {l[t.state]}
                    </span>
                    <button
                      onClick={() => {
                        fail(false);
                        history(undefined);
                        show(detail === t.id ? "" : t.id);
                      }}
                    >
                      {detail === t.id
                        ? l.close
                        : tab === "timeline"
                          ? l.history
                          : l.open}
                    </button>
                    {detail === t.id && (
                      <div className={b.expanded}>
                        <p>
                          {t.description} · {l.deadline}{" "}
                          {displayDate(t.deadline)}
                        </p>
                        {t.obstacle && (
                          <p>
                            {l.reason} · {t.obstacle}
                          </p>
                        )}
                        {t.materialNeed && (
                          <p>
                            {l.need} · {t.materialNeed}
                          </p>
                        )}
                        <h3>{l.history}</h3>
                        {failed ? (
                          <p role="alert">{l.fail}</p>
                        ) : !events ? (
                          <p>{l.loading}</p>
                        ) : (
                          <ol>
                            {events.map((e) => (
                              <li key={e.version}>
                                {e.at} · {e.actor} · {l[e.state]} {e.obstacle}{" "}
                                {e.handover}
                              </li>
                            ))}
                          </ol>
                        )}
                        <button
                          onClick={() => {
                            const o = assigned.find(
                              (o) => o.scope.projectId === t.projectId,
                            );
                            if (o) navigate(o.i, crew.id);
                          }}
                        >
                          {l.tasks}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
