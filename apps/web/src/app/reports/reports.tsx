"use client";
import Link from "next/link";
import { DateField, displayDate } from "../date-field";

import { useEffect, useRef, useState } from "react";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import s from "../catalog/catalog.module.css";
import styles from "./reports.module.css";
import { copy } from "./labels";
import { downloadSheet } from "./excel";
type Query = Parameters<typeof access.queryReports>[0];
type Page = Extract<
  Awaited<ReturnType<typeof access.queryReports>>,
  { ok: true }
>["data"];
const codes = ["R01", "R02", "R03", "R04", "R05", "R06"] as const;
const movements = [
  "OPENING",
  "RECEIPT",
  "ISSUE",
  "RETURN",
  "TRANSFER",
  "TRANSIT",
  "CONSUMPTION",
  "DISPOSAL",
  "CORRECTION",
  "HOLD",
  "RELEASE",
] as const;
export function Reports({
  language,
  nav,
  shell,
}: DirectorConfig & { shell: ShellLabels }) {
  const l = copy[language],
    label = (key: string) =>
      Object.hasOwn(l, key) ? l[key as keyof typeof l] : key;
  const [orgs, setOrgs] = useState<string[]>([]),
    [tenant, setTenant] = useState(""),
    [director, setDirector] = useState(false);
  const [selectedRow, selectRow] = useState(0);
  const [filterRevision, resetFilters] = useState(0);
  const [data, setData] = useState<Page>(),
    [applied, setApplied] = useState<Query>(),
    [code, setCode] = useState<Query["report"]>("R01");
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [dirty, setDirty] = useState(false);
  const active = useRef<AbortController | null>(null),
    actor = useRef(""),
    [progress, setProgress] = useState("");
  const locations = data?.locations ?? [];
  const places = new Map(
    locations.map((x) => [
      x.id,
      [x.project, x.warehouse, x.name].filter(Boolean).join(" · "),
    ]),
  );
  const warehouses = new Map(
    locations.map((x) => [x.warehouseId, x.warehouse]),
  );
  const projects = new Map(
    locations.flatMap((x) =>
      x.projectId && x.project ? [[x.projectId, x.project] as const] : [],
    ),
  );
  const materials = new Map(data?.materials.map((x) => [x.id, x.name]));
  const header =
    applied && data
      ? [
          data.report + " · " + l[data.report],
          l.asOf + " " + data.localTime + " · " + l.time,
          ...[
            applied.projectId && projects.get(applied.projectId),
            applied.warehouseId && warehouses.get(applied.warehouseId),
            applied.locationId && places.get(applied.locationId),
            applied.materialId && materials.get(applied.materialId),
            applied.from && l.from + " " + applied.from,
            applied.through && l.through + " " + applied.through,
            applied.movement && l[applied.movement],
          ].filter((x): x is string => !!x),
        ]
      : [];
  async function exportFile(
    kind: "EXCEL" | "PDF",
    page: Page,
    signal: AbortSignal,
  ) {
    if (!applied) throw Error();
    const tenantId = applied.tenantId;
    setProgress(l.queued);
    const job = await access.delivery(
      {
        action: "EXPORT",
        commandKey: crypto.randomUUID(),
        language,
        tenantId,
        query: { ...applied, asOf: page.asOf },
        format: kind === "PDF" ? "PDF" : "XLSX",
      },
      signal,
    );
    if (!job.ok || job.data.action !== "EXPORT") throw Error();
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, i < 3 ? 600 : 1500));
      signal.throwIfAborted();
      const res = await access.delivery(
        { action: "DOWNLOAD", tenantId, jobId: job.data.id },
        signal,
      );
      signal.throwIfAborted();
      if (!res.ok && [401, 403].includes(res.status))
        throw new AuthInterruption("denied");
      if (!res.ok || res.data.action !== "DOWNLOAD") throw Error();
      const { state, content, format } = res.data;
      if (state === "READY" && content) {
        downloadSheet(page.report, format, content);
        return;
      }
      if (state !== "WAITING" && state !== "RETRY") throw Error();
      setProgress(state === "RETRY" ? l.retrying : l.queued);
    }
    throw Error();
  }
  async function run(query: Query) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setBusy(true);
    setProgress("");
    setError("");
    try {
      const session = await readSession(signal);
      if (signal.aborted) return;
      if (session.kind === "unavailable") throw Error();
      if (
        session.kind !== "authenticated" ||
        !session.actor ||
        (actor.current && session.actor !== actor.current)
      )
        throw new AuthInterruption("denied");
      actor.current = session.actor;
      const ids = [
        ...new Set([
          ...(session.storageTenants ?? []),
          ...(session.workScopes ?? []).map((x) => x.tenantId),
        ]),
      ];
      const tenantId =
        query.tenantId ||
        new URLSearchParams(window.location.search).get("tenant") ||
        ids[0];
      if (!tenantId || !ids.includes(tenantId))
        throw new AuthInterruption("denied");
      setTenant(tenantId);
      setOrgs(ids);
      setDirector(session.directorTenants?.includes(tenantId) ?? false);
      const response = await access.queryReports(
        { ...query, tenantId },
        signal,
      );
      if (signal.aborted) return;
      if (!response.ok) {
        if ([401, 403].includes(response.status))
          throw new AuthInterruption("denied");
        throw Error();
      }
      if (query.export) {
        if (JSON.stringify(data) !== JSON.stringify(response.data)) {
          setDirty(true);
          setError(l.changed);
          return;
        }
        await exportFile(query.export, response.data, signal);
        return;
      }
      selectRow(0);
      setData(response.data);
      setApplied({ ...query, tenantId });
      setDirty(false);
    } catch (e) {
      if (signal.aborted) return;
      if (!query.export) setDirty(true);
      if (
        e instanceof AuthInterruption &&
        ["denied", "expired"].includes(e.state)
      ) {
        setData(undefined);
        setDirector(false);
        setError(l.denied);
      } else setError(l.error);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("report");
    const report = codes.find((c) => c === requested) ?? "R01";
    setCode(report);
    void run({ report, tenantId: "" });
    return () => active.current?.abort();
  }, []);
  const filter = (name: string, title: string, items: Map<string, string>) => (
    <label>
      {title}
      <select name={name}>
        <option value="">{l.all}</option>
        {Array.from(items, ([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <ApplicationShell
      pending={busy}
      labels={shell}
      director={director ? { language, nav, tenant } : undefined}
      active="reports"
      roleLabel={l.title}
      preferences={director ? nav.DIR : undefined}
      entries={[
        ...(director
          ? [
              {
                key: "projects" as const,
                href: "/projects",
                label: nav.projects,
              },
            ]
          : [
              {
                key: "home" as const,
                href: "/home",
                label: language === "ru" ? "Главная" : "Башкы бет",
              },
            ]),
        { key: "reports", href: "/reports", label: l.title },
        { key: "profile", href: "/login", label: nav.account },
      ]}
    >
      <article className={s.page}>
        <h1>{director && data && !dirty ? header[0] : l.title}</h1>
        {director && data && applied && !dirty && (
          <div className={styles.snapshot}>
            <small>{header.slice(1).join(" · ")}</small>
            <dl>
              {[
                [
                  l.project,
                  (applied.projectId && projects.get(applied.projectId)) ||
                    l.all,
                ],
                [
                  l.material,
                  (applied.materialId && materials.get(applied.materialId)) ||
                    l.all,
                ],
                [l.rows, data.rows.length],
              ].map(([title, value]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <section className={s.card + " " + styles.panel}>
          <fieldset disabled={busy}>
            {orgs.length > 1 && (
              <label>
                {l.company}
                <select
                  value={tenant}
                  onChange={(e) => {
                    setData(undefined);
                    setTenant(e.target.value);
                    void run({ tenantId: e.target.value, report: code });
                  }}
                >
                  {orgs.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            )}
            <form
              key={tenant + filterRevision}
              onChange={() => setDirty(true)}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const value = (k: string) =>
                  String(f.get(k) ?? "") || undefined;
                void run({
                  tenantId: tenant,
                  report: code,
                  warehouseId: value("warehouse"),
                  locationId: value("location"),
                  projectId: value("project"),
                  materialId: value("material"),
                  from: value("from"),
                  through: value("through"),
                  movement: movements.find((x) => x === value("movement")),
                });
              }}
            >
              <div className={styles.filters}>
                <label>
                  {l.select}
                  <select
                    name="report"
                    value={code}
                    onChange={(e) =>
                      setCode(codes.find((x) => x === e.target.value) ?? "R01")
                    }
                  >
                    {codes.map((c) => (
                      <option key={c} value={c}>
                        {c} · {l[c]}
                      </option>
                    ))}
                  </select>
                </label>
                {filter("project", l.project, projects)}
                {filter("warehouse", l.warehouse, warehouses)}
                {filter("location", l.location, places)}
                {filter("material", l.material, materials)}
                {["R03", "R04", "R05"].includes(code) && (
                  <label>
                    {l.from}
                    <DateField name="from" />
                  </label>
                )}
                <label>
                  {l.through}
                  <DateField name="through" />
                </label>
                {code === "R03" && (
                  <label>
                    {l.movement}
                    <select name="movement">
                      <option value="">{l.all}</option>
                      {movements.map((m) => (
                        <option value={m} key={m}>
                          {l[m]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="submit">{l.run}</button>
              </div>
            </form>
          </fieldset>
        </section>
        <div role="status">
          {busy
            ? progress || l.loading
            : error || (!dirty && data?.rows.length === 0 ? l.empty : null)}
        </div>
        {error === l.denied && (
          <Link prefetch={false} href="/login">
            {l.account}
          </Link>
        )}
        {data && applied && !dirty && (
          <div className={styles.result}>
            <div className={s.top}>
              <div>
                <h2>{director ? l[data.report] : header[0]}</h2>
                <small>
                  {header.slice(1).join(" · ")} · {l.rows} · {data.rows.length}
                </small>
              </div>
              {data.rows.length > 0 && (
                <div className={s.actions}>
                  {(["EXCEL", "PDF"] as const).map((format) => (
                    <button
                      key={format}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run({
                          ...applied,
                          asOf: data.asOf,
                          export: format,
                        })
                      }
                    >
                      {format === "PDF" ? l.print : l.excel}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div
              className={
                director && data.rows.length ? styles.split : styles.result
              }
            >
              {director && data.rows.length > 0 && (
                <section className={s.card + " " + styles.list}>
                  <h2>{l.material}</h2>
                  {data.rows.map((r, i) => (
                    <button
                      key={i}
                      className={styles.choice}
                      aria-pressed={selectedRow === i}
                      onClick={() => {
                        selectRow(i);
                        if (matchMedia("(max-width: 767px)").matches)
                          document.getElementById("report-detail")?.focus();
                      }}
                    >
                      <strong>
                        {r.material} · {r.unit}
                        {r.asset && " · № " + r.asset}
                      </strong>
                      <small>
                        {places.get(r.locationId)} · {r.holder}
                      </small>
                      <span>{label(r.status)}</span>
                    </button>
                  ))}
                </section>
              )}
              <div id="report-detail" tabIndex={-1} className={styles.detail}>
                {data.rows.map((r, i) => (
                  <section
                    data-hidden={director && i !== selectedRow}
                    key={data.asOf + i}
                    className={s.card + " " + styles.row}
                  >
                    <div>
                      <h2>
                        {r.material} · {r.unit}
                      </h2>
                      <small>{places.get(r.locationId)}</small>
                      <small>
                        {l.holder} · {r.holder}
                      </small>
                      {r.asset && <p>№ {r.asset}</p>}
                      <b>{label(r.status)}</b>
                      {r.description && <p>{label(r.description)}</p>}
                      {r.date && (
                        <p>
                          {data.report === "R06" ? l.due : l.date} ·{" "}
                          {displayDate(r.date)}
                        </p>
                      )}
                    </div>
                    <dl>
                      {r.measures.map((m) => (
                        <div key={m.key}>
                          <dt>{l[m.key]}</dt>
                          <dd>{m.value?.replace(".", ",") ?? l.missing}</dd>
                        </div>
                      ))}
                    </dl>
                    <details className={styles.docs}>
                      <summary>
                        {l.docs} · {r.documents.length}
                      </summary>
                      <ol>
                        {r.documents.map((item, j) => (
                          <li key={j}>
                            <strong>{item.ref}</strong> · {label(item.kind)}
                            {item.quantity !== null &&
                              " · " +
                                item.quantity.replace(".", ",") +
                                " " +
                                r.unit}
                            <p>
                              {item.at} · {item.note}
                            </p>
                            <small>
                              {l.id} · {item.id}
                            </small>
                          </li>
                        ))}
                      </ol>
                    </details>
                  </section>
                ))}
              </div>
            </div>
          </div>
        )}
        {director && (
          <nav className={styles.shortcuts} aria-label={l.select}>
            {codes
              .filter((c) => c !== code)
              .map((c) => (
                <button
                  type="button"
                  disabled={busy}
                  key={c}
                  onClick={() => {
                    setCode(c);
                    setDirty(true);
                    resetFilters((x) => x + 1);
                    void run({ tenantId: tenant, report: c });
                  }}
                >
                  {c} · {l[c]}
                </button>
              ))}
          </nav>
        )}
      </article>
    </ApplicationShell>
  );
}
