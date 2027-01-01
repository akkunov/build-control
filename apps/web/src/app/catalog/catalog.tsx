"use client";
import Link from "next/link";
import { Equipment } from "./equipment";
import { Library } from "./library";
import { CatalogFill } from "../catalog-fill/fill";
import { fillLabels, matchesSearch } from "../catalog-fill/labels";
import { Norms } from "./norms";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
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
type Mode =
  | "units"
  | "list"
  | "create"
  | "edit"
  | "category"
  | "unit"
  | "archive"
  | "fill"
  | "library";
const emptyDraft = {
  name: "",
  categoryId: "",
  unitId: "",
  usage: "CONSUMABLE",
  tracking: "QUANTITY",
};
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
    [index, move] = useState(0),
    [category, filter] = useState(""),
    [status, scope] = useState("active");
  const [retry, remember] = useState<Command | null>(null);

  const [draft, setDraft] = useState(emptyDraft);
  const [addingReference, setAddingReference] = useState(false);
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) notice.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  const pending = useRef<AbortController | null>(null),
    panel = useRef<HTMLElement>(null);
  function reset() {
    move(0);
    search("");
    filter("");
    scope("active");
  }
  function open(next: Mode) {
    if (next === "create" && !addingReference)
      setDraft({ ...emptyDraft, categoryId: category });
    setAddingReference(
      mode === "create" && (next === "category" || next === "unit"),
    );
    setMode(next);
    fail("");
    done(false);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "nearest" });
    });
  }
  const deny = useCallback(() => {
    setData(null);
    setOrgs([]);
    remember(null);
    fail(nav.forbidden);
  }, [nav.forbidden]);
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
      const tenantId =
        requested ||
        new URLSearchParams(window.location.search).get("tenant") ||
        allowed[0];
      if (!tenantId || !allowed.includes(tenantId))
        throw new AuthInterruption("denied");
      setOrgs(allowed);
      setTenant(tenantId);
      let focus = selected;
      let resumeDraft = false;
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
                ? cmd.kind === "ADOPT"
                  ? l.libraryConflict
                  : l.conflict
                : l.invalid,
          );
          return;
        }
        if (
          cmd.kind === "CREATE" ||
          cmd.kind === "EDIT" ||
          cmd.kind === "ADOPT"
        ) {
          focus = result.data.id;
          reset();
        }
        if (cmd.kind === "SET_ACTIVE") {
          focus = "";
          reset();
          scope(cmd.active ? "active" : "archive");
        }
        if (
          addingReference &&
          (cmd.kind === "CATEGORY" || cmd.kind === "UNIT")
        ) {
          setDraft({
            ...draft,
            [cmd.kind === "CATEGORY" ? "categoryId" : "unitId"]: result.data.id,
          });
          resumeDraft = true;
        } else {
          setMode("list");
          setDraft(emptyDraft);
        }
      }
      let after: string | null = null;
      const materials: Page["materials"] = [];
      do {
        const response: Awaited<ReturnType<typeof access.queryCatalog>> =
          await access.queryCatalog(
            { tenantId, pageSize: 500, ...(after ? { after } : {}) },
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
          const order = new Intl.Collator(language);
          materials.sort((a, b) => order.compare(a.name, b.name));
          setData({ ...response.data, materials });
          if (focus)
            move(
              Math.max(
                0,
                Math.floor(materials.findIndex((m) => m.id === focus) / 40),
              ),
            );
          select(focus);
          if (resumeDraft) open("create");
          if (cmd) done(true);
        }
      } while (after);
    } catch (e) {
      if (signal.aborted) return;
      if (!uncertain) {
        setDraft(emptyDraft);
        setAddingReference(false);
        setMode("list");
      }
      if (
        e instanceof AuthInterruption &&
        (e.state === "denied" || e.state === "expired")
      ) {
        deny();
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
  const matches = matchesSearch(query);
  const list =
    data?.materials.filter(
      (m) =>
        (!category || category === m.categoryId) &&
        (status === "all" || m.active === (status === "active")) &&
        matches([
          m.name,
          m.sourceCode,
          ...m.aliases,
          categories.get(m.categoryId),
          units.get(m.unitId)?.symbol,
        ]),
    ) ?? [];
  const pages = Math.max(1, Math.ceil(list.length / 40)),
    current = Math.min(index, pages - 1);
  const visible = list.slice(current * 40, (current + 1) * 40);
  const item = visible.find((x) => x.id === selected) ?? visible[0];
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
      pending={busy}
      labels={shell}
      director={data ? { language, nav, tenant } : undefined}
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
            <h1>
              {mode === "library"
                ? l.library
                : mode === "units"
                  ? l.units
                  : mode === "create"
                    ? l.newItem
                    : l.title}
            </h1>
            <small>
              {mode === "library"
                ? l.libraryIntro
                : mode === "create"
                  ? l.title
                  : l.intro}
            </small>
          </div>
          {mode === "list" && data && (
            <div className={s.actions}>
              <Button disabled={locked} onClick={() => open("fill")}>
                {fillLabels[language].materials}
              </Button>
              <Button
                variant="secondary"
                disabled={locked}
                onClick={() => open("library")}
              >
                {l.library}
              </Button>
            </div>
          )}
          {mode === "library" && data && (
            <button disabled={locked} onClick={() => open("list")}>
              {l.back}
            </button>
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
              <Link prefetch={false} href="/login">
                {nav.account}
              </Link>
            ) : (
              !data && (
                <button onClick={() => void load(tenant)}>{l.retry}</button>
              )
            )}
          </div>
        )}
        {data && (
          <fieldset disabled={locked}>
            {mode === "list" && orgs.length > 1 && (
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
            {mode === "fill" ? (
              <CatalogFill
                key={tenant + language}
                tenantId={tenant}
                language={language}
                onDenied={deny}
                onExit={(saved) => {
                  open("list");
                  if (saved) {
                    reset();
                    select("");
                    void load(tenant);
                  }
                }}
              />
            ) : mode === "library" ? (
              <Library
                key={tenant + language}
                tenant={tenant}
                language={language}
                panel={panel}
                onDenied={deny}
                onAdd={(code, edition) =>
                  void load(tenant, {
                    kind: "ADOPT",
                    tenantId: tenant,
                    commandKey: crypto.randomUUID(),
                    language,
                    code,
                    edition,
                  })
                }
                onUnit={({ symbol, scale }) =>
                  void load(tenant, {
                    kind: "UNIT",
                    tenantId: tenant,
                    commandKey: crypto.randomUUID(),
                    symbol,
                    scale,
                  })
                }
              />
            ) : mode === "units" ? (
              <div className={s.grid}>
                <section className={s.card} ref={panel} tabIndex={-1}>
                  <h2>{l.units}</h2>
                  <dl>
                    {data.units.map((u) => (
                      <div key={u.id}>
                        <dt>{u.symbol}</dt>
                        <dd>
                          {l.scale} · {u.scale}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>{l.newUnit}</h2>
                    <Button onClick={() => open("unit")}>{l.newUnit}</Button>
                    <button onClick={() => open("list")}>{l.title}</button>
                  </div>
                </section>
              </div>
            ) : mode === "create" ? (
              <form className={s.grid} onSubmit={submit}>
                <section className={s.card} ref={panel} tabIndex={-1}>
                  <div className={s.stack}>
                    <h2>{l.parameters}</h2>
                    <label>
                      {l.name}
                      <input
                        required
                        maxLength={160}
                        name="name"
                        defaultValue={draft.name}
                      />
                    </label>
                    <label>
                      {l.category}
                      <select
                        required
                        name="categoryId"
                        defaultValue={draft.categoryId}
                      >
                        <option value="">{l.choose}</option>
                        {options}
                      </select>
                    </label>
                    <label>
                      {l.unit}
                      <select
                        name="unitId"
                        required
                        value={draft.unitId}
                        onChange={(e) =>
                          setDraft({ ...draft, unitId: e.target.value })
                        }
                      >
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
                      <select name="usage" defaultValue={draft.usage}>
                        <option value="CONSUMABLE">{l.CONSUMABLE}</option>
                        <option value="RETURNABLE">{l.RETURNABLE}</option>
                      </select>
                    </label>
                    <label>
                      {l.tracking}
                      <select name="tracking" defaultValue={draft.tracking}>
                        <option value="QUANTITY">{l.QUANTITY}</option>
                        <option value="INDIVIDUAL">{l.INDIVIDUAL}</option>
                      </select>
                    </label>
                  </div>
                </section>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>{l.checkUnit}</h2>
                    {draft.unitId && (
                      <strong>{units.get(draft.unitId)?.symbol}</strong>
                    )}
                    <p>{l.fixed}</p>
                    {!ready && <p>{l.start}</p>}
                    <Button type="submit" disabled={!ready}>
                      {l.create}
                    </Button>
                    {(["category", "unit"] as const).map((next) => (
                      <button
                        type="button"
                        key={next}
                        onClick={(e) => {
                          const form = e.currentTarget.form;
                          if (!form) return;
                          const values = new FormData(form);
                          setDraft({
                            name: String(values.get("name")),
                            categoryId: String(values.get("categoryId")),
                            unitId: draft.unitId,
                            usage: String(values.get("usage")),
                            tracking: String(values.get("tracking")),
                          });
                          open(next);
                        }}
                      >
                        {next === "category" ? l.newCategory : l.newUnit}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(emptyDraft);
                        open("list");
                      }}
                    >
                      {l.cancel}
                    </button>
                  </div>
                </section>
              </form>
            ) : (
              <>
                <div className={s.grid}>
                  {!addingReference && (
                    <section className={s.card}>
                      <div className={s.top}>
                        <h2>
                          {l.materials} · {list.length}
                        </h2>
                      </div>
                      <div className={s.catalogFilters}>
                        {" "}
                        <label>
                          {l.category}
                          <select
                            value={category}
                            onChange={(e) => {
                              filter(e.target.value);
                              move(0);
                              setMode("list");
                            }}
                          >
                            <option value="">{l.all}</option>
                            {options}
                          </select>
                        </label>
                        <label>
                          {l.search}
                          <input
                            type="search"
                            maxLength={160}
                            value={query}
                            onChange={(e) => {
                              search(e.target.value);
                              move(0);
                              setMode("list");
                            }}
                          />
                        </label>
                        <label>
                          {l.status}
                          <select
                            value={status}
                            onChange={(e) => {
                              scope(e.target.value);
                              move(0);
                              setMode("list");
                            }}
                          >
                            <option value="active">{l.active}</option>
                            <option value="archive">{l.archive}</option>
                            <option value="all">{l.all}</option>
                          </select>
                        </label>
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
                        <>
                          {pages > 1 && (
                            <div className={s.actions}>
                              <button
                                type="button"
                                disabled={!current}
                                onClick={() => move(current - 1)}
                              >
                                {l.previous}
                              </button>
                              <span>
                                {current + 1} / {pages}
                              </span>
                              <button
                                type="button"
                                disabled={current + 1 === pages}
                                onClick={() => move(current + 1)}
                              >
                                {l.next}
                              </button>
                            </div>
                          )}
                          <div className={s.rows} key={current}>
                            {visible.map((m) => (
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
                                    {m.sourceCode && " · " + m.sourceCode}
                                  </small>
                                </span>
                                <b>{units.get(m.unitId)?.symbol}</b>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </section>
                  )}{" "}
                  <section className={s.card} ref={panel} tabIndex={-1}>
                    {mode === "list" ? (
                      <>
                        {data && mode === "list" && (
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
                            <Link
                              prefetch={false}
                              className={s.reference}
                              href="/storage"
                            >
                              {l.warehouses}
                            </Link>
                            <button onClick={() => open("units")}>
                              {l.units}
                            </button>
                            <Button
                              disabled={locked}
                              onClick={() => open("create")}
                            >
                              {l.newItem}
                            </Button>
                          </div>
                        )}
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
                            <Norms
                              key={tenant + item.id + item.version}
                              tenantId={tenant}
                              materialId={item.id}
                              symbol={unit.symbol}
                              language={language}
                              active={item.active}
                            />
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
                          </>
                        )}
                        <div className={s.actions}>
                          <Button type="submit">
                            {mode === "archive"
                              ? item?.active
                                ? l.hide
                                : l.restore
                              : l.save}
                          </Button>
                          <button
                            type="button"
                            onClick={() =>
                              open(addingReference ? "create" : "list")
                            }
                          >
                            {l.cancel}
                          </button>
                        </div>
                      </form>
                    )}
                    {mode === "list" && (
                      <div className={s.tools}>
                        <button onClick={() => open("category")}>
                          {l.newCategory}
                        </button>
                        <button onClick={() => open("unit")}>
                          {l.newUnit}
                        </button>
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}{" "}
          </fieldset>
        )}
        {data && mode === "list" && (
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
        )}{" "}
        {data && mode === "list" && (
          <Equipment key={tenant} tenantId={tenant} language={language} />
        )}
      </article>
    </ApplicationShell>
  );
}
