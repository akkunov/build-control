"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@build-control/ui";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, AuthInterruption, readSession } from "../login/auth-request";
import { labels } from "./labels";
import s from "./catalog.module.css";

type Command = Parameters<typeof access.writeCatalog>[0];
type Page = Extract<
  Awaited<ReturnType<typeof access.queryCatalog>>,
  { ok: true }
>["data"];
type Mode = "list" | "create" | "edit" | "category" | "unit" | "archive";
export function Catalog({
  language,
  nav,
  shell,
}: DirectorConfig & {
  nav: DirectorConfig["nav"] & { forbidden: string };
  shell: ShellLabels;
}) {
  const l = labels[language];
  const [data, setData] = useState<Page | null>(null),
    [orgs, setOrgs] = useState<string[]>([]),
    [tenant, setTenant] = useState("");
  const [mode, setMode] = useState<Mode>("list"),
    [selected, select] = useState(""),
    [busy, setBusy] = useState(true),
    [error, fail] = useState(""),
    [saved, done] = useState(false);
  const [query, search] = useState(""),
    [category, filter] = useState(""),
    [status, scope] = useState("active");
  const [retry, remember] = useState<Command | null>(null);
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) notice.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  const pending = useRef<AbortController | null>(null),
    panel = useRef<HTMLElement>(null);
  function reset() {
    search("");
    filter("");
    scope("active");
  }
  function open(next: Mode) {
    setMode(next);
    fail("");
    done(false);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "nearest" });
    });
  }
  async function load(requested = "", cmd?: Command) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const signal = controller.signal;
    setBusy(true);
    fail("");
    done(false);
    let uncertain = false;
    try {
      const session = await readSession(signal);
      if (signal.aborted) return;
      if (session.kind === "unavailable") throw new Error();
      const allowed =
        session.kind === "authenticated" ? (session.directorTenants ?? []) : [];
      const tenantId = requested || allowed[0];
      if (!tenantId || !allowed.includes(tenantId))
        throw new AuthInterruption("denied");
      setOrgs(allowed);
      setTenant(tenantId);
      let focus = selected;
      if (cmd) {
        uncertain = true;
        const result = await access.writeCatalog(cmd, signal);
        if (signal.aborted) return;
        uncertain = false;
        remember(null);
        if (!result.ok) {
          if (result.status === 401) throw new AuthInterruption("expired");
          const code = result.error.error;
          if (result.status >= 500) {
            uncertain = true;
            throw new Error();
          }
          fail(
            code === "NODE_IN_USE"
              ? l.blocked
              : code === "VERSION_CONFLICT"
                ? l.conflict
                : l.invalid,
          );
          return;
        }
        if (cmd.kind === "CREATE" || cmd.kind === "EDIT") {
          focus = result.data.id;
          reset();
        }
        if (cmd.kind === "SET_ACTIVE") {
          focus = "";
          reset();
          scope(cmd.active ? "active" : "archive");
        }
        setMode("list");
        done(true);
      }
      let after: string | null = null;
      const materials: Page["materials"] = [];
      do {
        const response: Awaited<ReturnType<typeof access.queryCatalog>> =
          await access.queryCatalog(
            { tenantId, ...(after ? { after } : {}) },
            signal,
          );
        if (signal.aborted) return;
        if (!response.ok) {
          if (response.status === 401) throw new AuthInterruption("expired");
          throw new Error();
        }
        materials.push(...response.data.materials);
        after = response.data.next;
        if (!after) {
          materials.sort((a, b) => a.name.localeCompare(b.name, language));
          setData({ ...response.data, materials });
          select(focus);
        }
      } while (after);
    } catch (e) {
      if (signal.aborted) return;
      if (
        e instanceof AuthInterruption &&
        (e.state === "denied" || e.state === "expired")
      ) {
        setData(null);
        setOrgs([]);
        remember(null);
        fail(nav.forbidden);
      } else if (cmd && uncertain) {
        remember(cmd);
        fail(l.unknown);
      } else {
        setData(null);
        fail(l.error);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, []);
  const categories = new Map(data?.categories.map((c) => [c.id, c.name])),
    units = new Map(data?.units.map((u) => [u.id, u]));
  const list =
    data?.materials.filter(
      (m) =>
        (!category || category === m.categoryId) &&
        (status === "all" || m.active === (status === "active")) &&
        m.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  const item = list.find((x) => x.id === selected) ?? list[0];
  const unit = item ? units.get(item.unitId) : undefined;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || retry) return;
    const f = new FormData(e.currentTarget);
    const value = (key: string) => String(f.get(key) ?? "").trim();
    const key = { tenantId: tenant, commandKey: crypto.randomUUID() };
    const name = value("name"),
      categoryId = value("categoryId");
    if (mode !== "archive" && mode !== "unit" && !name) {
      fail(l.invalid);
      return;
    }
    let command: Command;
    if (mode === "category") command = { ...key, kind: "CATEGORY", name };
    else if (mode === "unit") {
      const symbol = value("symbol");
      if (!symbol) {
        fail(l.invalid);
        return;
      }
      command = { ...key, kind: "UNIT", symbol, scale: Number(value("scale")) };
    } else if (mode === "create")
      command = {
        ...key,
        kind: "CREATE",
        name,
        categoryId,
        unitId: value("unitId"),
        usageType:
          value("usage") === "RETURNABLE" ? "RETURNABLE" : "CONSUMABLE",
        trackingMode:
          value("tracking") === "INDIVIDUAL" ? "INDIVIDUAL" : "QUANTITY",
      };
    else if (item) {
      const base = { ...key, id: item.id, expectedVersion: item.version };
      command =
        mode === "edit"
          ? { ...base, kind: "EDIT", name, categoryId }
          : { ...base, kind: "SET_ACTIVE", active: !item.active };
    } else return;
    void load(tenant, command);
  }
  const locked = busy || !!retry;
  const ready = !!data?.categories.length && !!data.units.length;
  const options = data?.categories.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  ));
  return (
    <ApplicationShell
      labels={shell}
      director={data ? { language, nav } : undefined}
      active="warehouses"
      roleLabel={l.warehouse}
      preferences={data && nav.DIR}
      entries={
        data
          ? [
              { key: "projects", href: "/projects", label: nav.projects },
              { key: "warehouses", href: "/catalog", label: l.warehouse },
              { key: "profile", href: "/login", label: nav.account },
            ]
          : [{ key: "profile", href: "/login", label: nav.account }]
      }
    >
      <article className={s.page}>
        <div className={s.top}>
          <div>
            <h1>{l.title}</h1>
            <small>{l.intro}</small>
          </div>
          {data && (
            <div className={s.actions}>
              <button
                disabled={locked}
                onClick={() => {
                  setMode("list");
                  void load(tenant);
                }}
              >
                {l.refresh}
              </button>
              <Button disabled={locked} onClick={() => open("create")}>
                {l.newItem}
              </Button>
            </div>
          )}
        </div>
        {busy && <p role="status">{l.busy}</p>}
        {saved && <p role="status">{l.saved}</p>}
        {error && (
          <div role="alert" ref={notice}>
            {error}{" "}
            {retry ? (
              <button onClick={() => void load(tenant, retry)} disabled={busy}>
                {l.retry}
              </button>
            ) : error === nav.forbidden ? (
              <a href="/login">{nav.account}</a>
            ) : (
              !data && (
                <button onClick={() => void load(tenant)}>{l.retry}</button>
              )
            )}
          </div>
        )}
        {data && (
          <fieldset disabled={locked}>
            {orgs.length > 1 && (
              <label>
                {l.org}
                <select
                  value={tenant}
                  onChange={(e) => {
                    reset();
                    setData(null);
                    setMode("list");
                    void load(e.target.value);
                  }}
                >
                  {orgs.map((id) => (
                    <option key={id}>{id}</option>
                  ))}
                </select>
              </label>
            )}
            <div className={s.stats}>
              {[
                [l.materials, data.materials.length],
                [l.categories, data.categories.length],
                [l.units, data.units.length],
              ].map(([text, n]) => (
                <div key={text}>
                  <small>{text}</small>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            <div className={s.filters}>
              <label>
                {l.search}
                <input
                  type="search"
                  maxLength={160}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    setMode("list");
                  }}
                />
              </label>
              <label>
                {l.category}
                <select
                  value={category}
                  onChange={(e) => {
                    filter(e.target.value);
                    setMode("list");
                  }}
                >
                  <option value="">{l.all}</option>
                  {options}
                </select>
              </label>
              <label>
                {l.status}
                <select
                  value={status}
                  onChange={(e) => {
                    scope(e.target.value);
                    setMode("list");
                  }}
                >
                  <option value="active">{l.active}</option>
                  <option value="archive">{l.archive}</option>
                  <option value="all">{l.all}</option>
                </select>
              </label>
            </div>
            <div className={s.grid}>
              <section className={s.card}>
                <div className={s.top}>
                  <h2>
                    {l.materials} · {list.length}
                  </h2>
                </div>
                {list.length === 0 ? (
                  <div className={s.empty}>
                    {data.materials.length ? (
                      <>
                        <p>{l.none}</p>
                        <button onClick={reset}>{l.clear}</button>
                      </>
                    ) : (
                      <>
                        <p>{l.empty}</p>
                        {!ready && <small>{l.start}</small>}
                      </>
                    )}
                  </div>
                ) : (
                  <div className={s.rows}>
                    {list.map((m) => (
                      <button
                        key={m.id}
                        aria-pressed={item?.id === m.id}
                        onClick={() => {
                          select(m.id);
                          open("list");
                        }}
                      >
                        <span>
                          <b>{m.name}</b>
                          <small>
                            {categories.get(m.categoryId)} ·{" "}
                            {m.active ? l[m.usageType] : l.archive}
                          </small>
                        </span>
                        <b>{units.get(m.unitId)?.symbol}</b>
                      </button>
                    ))}
                  </div>
                )}
              </section>
              <section className={s.card} ref={panel} tabIndex={-1}>
                {mode === "list" ? (
                  <>
                    {item && unit ? (
                      <>
                        <small>
                          {l.detail} · {l.version} {item.version}
                        </small>
                        <h2>{item.name}</h2>
                        <dl>
                          {[
                            [l.category, categories.get(item.categoryId)],
                            [l.unit, unit.symbol],
                            [l.usage, l[item.usageType]],
                            [l.tracking, l[item.trackingMode]],
                            [
                              l.scale,
                              item.trackingMode === "INDIVIDUAL"
                                ? 0
                                : unit.scale,
                            ],
                          ].map(([k, v]) => (
                            <div key={k}>
                              <dt>{k}</dt>
                              <dd>{v}</dd>
                            </div>
                          ))}
                        </dl>
                        <div className={s.actions}>
                          {item.active && (
                            <Button onClick={() => open("edit")}>
                              {l.edit}
                            </Button>
                          )}
                          <button onClick={() => open("archive")}>
                            {item.active ? l.hide : l.restore}
                          </button>
                        </div>
                      </>
                    ) : (
                      <h2>{l.detail}</h2>
                    )}
                  </>
                ) : (
                  <form key={mode} onSubmit={submit}>
                    <h2>
                      {
                        {
                          category: l.newCategory,
                          unit: l.newUnit,
                          create: l.newItem,
                          edit: l.edit,
                          archive: item?.active ? l.confirm : l.restore,
                        }[mode]
                      }
                    </h2>
                    {mode === "archive" ? (
                      <p>{item?.name}</p>
                    ) : mode === "unit" ? (
                      <>
                        <label>
                          {l.symbol}
                          <input name="symbol" required maxLength={32} />
                        </label>
                        <label>
                          {l.scale}
                          <input
                            name="scale"
                            type="number"
                            required
                            min={0}
                            max={16383}
                            step={1}
                            defaultValue="0"
                          />
                        </label>
                        <small>{l.scaleHelp}</small>
                      </>
                    ) : mode === "create" && !ready ? (
                      <p>{l.start}</p>
                    ) : (
                      <>
                        <label>
                          {l.name}
                          <input
                            name="name"
                            required
                            maxLength={mode === "category" ? 100 : 160}
                            defaultValue={mode === "edit" ? item?.name : ""}
                          />
                        </label>
                        {mode !== "category" && (
                          <label>
                            {l.category}
                            <select
                              name="categoryId"
                              required
                              defaultValue={
                                mode === "edit" ? item?.categoryId : ""
                              }
                            >
                              <option value="">{l.choose}</option>
                              {options}
                            </select>
                          </label>
                        )}
                        {mode === "create" && (
                          <>
                            <label>
                              {l.unit}
                              <select name="unitId" required defaultValue="">
                                <option value="">{l.choose}</option>
                                {data.units.map((u) => (
                                  <option value={u.id} key={u.id}>
                                    {u.symbol}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              {l.usage}
                              <select name="usage">
                                <option value="CONSUMABLE">
                                  {l.CONSUMABLE}
                                </option>
                                <option value="RETURNABLE">
                                  {l.RETURNABLE}
                                </option>
                              </select>
                            </label>
                            <label>
                              {l.tracking}
                              <select name="tracking">
                                <option value="QUANTITY">{l.QUANTITY}</option>
                                <option value="INDIVIDUAL">
                                  {l.INDIVIDUAL}
                                </option>
                              </select>
                            </label>
                            <small>{l.fixed}</small>
                          </>
                        )}
                      </>
                    )}
                    <div className={s.actions}>
                      {(mode !== "create" || ready) && (
                        <Button type="submit">
                          {mode === "archive"
                            ? item?.active
                              ? l.hide
                              : l.restore
                            : l.save}
                        </Button>
                      )}
                      <button type="button" onClick={() => open("list")}>
                        {l.cancel}
                      </button>
                    </div>
                  </form>
                )}
                {(mode === "list" || (mode === "create" && !ready)) && (
                  <div className={s.tools}>
                    <button onClick={() => open("category")}>
                      {l.newCategory}
                    </button>
                    <button onClick={() => open("unit")}>{l.newUnit}</button>
                  </div>
                )}
              </section>
            </div>
          </fieldset>
        )}
      </article>
    </ApplicationShell>
  );
}
