"use client";
import Link from "next/link";
import { DirectorDetail } from "../director-detail";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@build-control/ui";
import { ApplicationShell, type ShellLabels } from "../../widgets/shell/shell";
import type { DirectorConfig } from "../../widgets/shell/director";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { labels } from "../catalog/labels";
import { Counts, countCopy } from "./counts";
import { Stock } from "./stock";
import { accountHref } from "../work/sections";
import { copy } from "./labels";
import s from "../catalog/catalog.module.css";
import st from "./storage.module.css";
type Command = Parameters<typeof access.writeStorage>[0];
type Page = Extract<
  Awaited<ReturnType<typeof access.queryStorage>>,
  { ok: true }
>["data"];
type Mode = "list" | "places" | "house" | "place" | "transfer" | "close";
const types = [
  "ZONE",
  "TEMP",
  "BRIGADE",
  "TRANSIT",
  "QUARANTINE",
  "SERVICE",
] as const;
const guards = ["STOCK", "HOLD", "TRANSFER", "CUSTODY"] as const;
export function Storage({
  language,
  nav,
  shell,
}: DirectorConfig & { shell: ShellLabels }) {
  const l = copy[language],
    catalog = labels[language];
  const [data, setData] = useState<Page | null>(null),
    [mode, setMode] = useState<Mode>("list"),
    [houseId, setHouse] = useState(""),
    [locationId, setLocation] = useState(""),
    [tenant, setTenant] = useState(""),
    [orgs, setOrgs] = useState<string[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [project, setProject] = useState(false),
    [type, setType] = useState<(typeof types)[number]>("ZONE"),
    [pending, setPending] = useState<Command | null>(null);
  const request = useRef<AbortController | null>(null),
    heading = useRef<HTMLHeadingElement>(null),
    detail = useRef<HTMLElement>(null),
    actor = useRef("");
  const house =
    data?.warehouses.find((x) => x.id === houseId) ?? data?.warehouses[0];
  const places =
    data?.locations.filter((x) => x.warehouseId === house?.id) ?? [];
  const place = places.find((x) => x.id === locationId) ?? places[0];
  const [duplicateCrew, setDuplicateCrew] = useState("");
  const crews =
    data?.crews.filter((c) => c.projectId === house?.projectId) ?? [];
  const staff =
    data?.people.filter((p) =>
      mode === "transfer"
        ? place?.candidates.includes(p.id) &&
          p.role === (place.type === "BRIGADE" ? "BRG" : "WH")
        : p.role === "WH",
    ) ?? [];
  const director = data?.director === true;
  const canClose =
    !!place &&
    place.active &&
    !place.blockers.length &&
    !place.successorId &&
    place.type !== "BRIGADE";
  function open(next: Mode) {
    setMode(next);
    setDuplicateCrew("");
    setError("");
    setNotice("");
    setProject(false);
    setType("ZONE");
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }
  async function load(org = "", cmd?: Command) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const signal = controller.signal;
    setBusy(true);
    setError("");
    setNotice("");
    let uncertain = false;
    try {
      const session = await readSession(signal);
      if (signal.aborted) return;
      if (session.kind === "unavailable") throw new Error();
      const tenants =
          session.kind === "authenticated"
            ? (session.storageTenants ?? [])
            : [],
        params = new URLSearchParams(window.location.search),
        t = org || params.get("tenant") || tenants[0];
      if (
        session.kind !== "authenticated" ||
        !session.actor ||
        !t ||
        !tenants.includes(t) ||
        (actor.current && actor.current !== session.actor)
      )
        throw new AuthInterruption("denied");
      actor.current = session.actor;
      setTenant(t);
      setOrgs(tenants);
      let resultId = "";
      if (cmd) {
        uncertain = true;
        const result = await access.writeStorage(cmd, signal);
        if (signal.aborted) return;
        if (!result.ok && result.status >= 500) throw new Error();
        uncertain = false;
        setPending(null);
        if (!result.ok) {
          if (result.status === 401 || result.status === 403)
            throw new AuthInterruption("denied");
          if (
            result.error.error === "NODE_IN_USE" &&
            cmd.kind === "LOCATION" &&
            cmd.type === "BRIGADE"
          ) {
            setDuplicateCrew(
              crews.find((c) => c.id === cmd.brigadeId)?.name ?? l.crew,
            );
            requestAnimationFrame(() => heading.current?.focus());
            return;
          }
          setError(
            result.error.error === "VERSION_CONFLICT"
              ? l.stale
              : result.error.error === "NODE_IN_USE"
                ? l.blocked
                : result.status === 404
                  ? l.need
                  : l.invalid,
          );
          return;
        }
        resultId = result.data.id;
      }
      const response = await access.queryStorage({ tenantId: t }, signal);
      if (signal.aborted) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          throw new AuthInterruption("denied");
        throw new Error();
      }
      setData(response.data);
      if (!org && !cmd && params.has("source")) {
        const source = params.get("source");
        const place = response.data.locations.find((x) => x.id === source);
        const w = response.data.warehouses.find(
          (x) => x.id === (place?.warehouseId ?? source),
        );
        if (w) {
          setHouse(w.id);
          setLocation(place?.id ?? "");
          open(params.get("group") === "COUNT" ? "list" : "places");
        }
      }
      if (cmd) {
        if ("confirmed" in cmd) {
          setNotice(countCopy[language].saved);
          return;
        }
        if (cmd.kind === "WAREHOUSE") {
          setHouse(resultId);
          setLocation("");
        } else setLocation(resultId);
        open("places");
        setNotice(l[cmd.kind]);
      }
    } catch (e) {
      if (signal.aborted) return;
      if (
        e instanceof AuthInterruption &&
        (e.state === "denied" || e.state === "expired")
      ) {
        setData(null);
        setPending(null);
        setOrgs([]);
        setError(l.denied);
      } else {
        if (cmd && uncertain) setPending(cmd);
        else {
          setData(null);
          setMode("list");
        }
        setError(l.offline);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, []);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || pending) return;
    const f = new FormData(e.currentTarget),
      value = (k: string) => String(f.get(k) ?? "").trim(),
      key = { tenantId: tenant, commandKey: crypto.randomUUID() },
      name = value("name"),
      holderId = value("holderId");
    if (
      ((mode === "house" || mode === "place") && !name) ||
      (mode === "transfer" && (!value("reason") || !value("document")))
    ) {
      setError(l.checkData);
      return;
    }
    if (mode === "house")
      void load(tenant, {
        ...key,
        kind: "WAREHOUSE",
        name,
        holderId,
        projectId: project ? value("projectId") : null,
      });
    else if (mode === "place" && house) {
      const crew = crews.find((x) => x.id === value("brigadeId"));
      void load(tenant, {
        ...key,
        kind: "LOCATION",
        name,
        type,
        warehouseId: house.id,
        brigadeId: crew?.id ?? null,
        holderId: crew?.leaderId ?? holderId,
      });
    } else if (mode === "transfer" && place)
      void load(tenant, {
        ...key,
        kind: "PROPOSE",
        id: place.id,
        expectedVersion: place.version,
        document: value("document"),
        reason: value("reason"),
        reconciled: true,
        holderId,
      });
  }
  function change(kind: "ACCEPT" | "CANCEL" | "CLOSE") {
    if (place && !busy && !pending)
      void load(tenant, {
        kind,
        id: place.id,
        expectedVersion: place.version,
        tenantId: tenant,
        commandKey: crypto.randomUUID(),
      });
  }
  const duplicate = mode === "place" && !!duplicateCrew;
  const titles = {
    list: l.title,
    places: l.locations,
    house: l.newHouse,
    place: l.newPlace,
    transfer: l.prepare,
    close: l.close,
  };
  const cancel = (
    <button
      type="button"
      onClick={() => open(mode === "house" ? "list" : "places")}
    >
      {l.cancel}
    </button>
  );
  const edit = mode === "house" || mode === "place" || mode === "transfer";
  const options = (items: { id: string; name: string }[]) => (
    <>
      <option value="">{l.choose}</option>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </>
  );
  const locked = busy || !!pending;
  return (
    <ApplicationShell
      pending={busy}
      labels={shell}
      director={director ? { language, nav } : undefined}
      active="warehouses"
      roleLabel={catalog.warehouse}
      preferences={director ? nav.DIR : undefined}
      entries={
        director
          ? [
              { key: "projects", href: "/projects", label: nav.projects },
              { key: "warehouses", href: "/storage", label: catalog.warehouse },
              { key: "profile", href: "/login", label: nav.account },
            ]
          : [
              {
                key: "home" as const,
                href: "/home",
                label: language === "ru" ? "Главная" : "Башкы бет",
              },
              { key: "warehouses", href: "/storage", label: catalog.warehouse },
              {
                key: "profile",
                href: accountHref("WH", tenant),
                label: nav.account,
              },
            ]
      }
    >
      <article className={s.page}>
        <div className={s.top}>
          <div>
            <h1 tabIndex={-1} ref={heading}>
              {duplicate ? l.duplicate : titles[mode]}
            </h1>
            <small>
              {mode === "list"
                ? l.allProjects
                : mode === "house"
                  ? l.title
                  : [house?.projectName ?? l.central, house?.name].join(" · ")}
            </small>
          </div>
          {data && (
            <button
              disabled={locked}
              onClick={() => {
                open("list");
                void load(tenant);
              }}
            >
              {l.refresh}
            </button>
          )}
        </div>
        {busy && <p role="status">{l.loading}</p>}
        {notice && <p role="status">{notice}</p>}
        {error && !duplicate && (
          <div role="alert">
            {error}{" "}
            {error === l.denied ? (
              <Link prefetch={false} href="/login">
                {nav.account}
              </Link>
            ) : pending || !data ? (
              <button
                disabled={busy}
                onClick={() => void load(tenant, pending ?? undefined)}
              >
                {l.retry}
              </button>
            ) : null}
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
                    setData(null);
                    setHouse("");
                    setLocation("");
                    open("list");
                    void load(e.target.value);
                  }}
                >
                  {orgs.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            )}
            {duplicate && director ? (
              <div className={s.grid}>
                <section className={s.card}>
                  <h2>{l.crew}</h2>
                  <p>{duplicateCrew}</p>
                  <small>{house?.projectName}</small>
                </section>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>{l.repeat}</h2>
                    <div role="alert">{l.duplicateHint}</div>
                    <Button onClick={() => open("places")}>
                      {l.locations}
                    </Button>
                    <button type="button" onClick={() => open("place")}>
                      {l.cancel}
                    </button>
                  </div>
                </section>
              </div>
            ) : edit && director ? (
              <form key={mode} onSubmit={submit} className={s.grid}>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>
                      {mode === "house"
                        ? l.params
                        : mode === "transfer"
                          ? place?.name
                          : l.locations}
                    </h2>
                    {mode !== "transfer" && (
                      <label>
                        {l.name}
                        <input required name="name" maxLength={160} />
                      </label>
                    )}
                    {mode === "house" && (
                      <>
                        <label>
                          {l.houseType}
                          <select
                            onChange={(e) =>
                              setProject(e.target.value === "PROJECT")
                            }
                          >
                            <option value="CENTRAL">{l.central}</option>
                            <option value="PROJECT">{l.project}</option>
                          </select>
                        </label>
                        {project && (
                          <label>
                            {l.projectName}
                            <select name="projectId" required>
                              {options(data.projects)}
                            </select>
                          </label>
                        )}
                      </>
                    )}
                    {mode === "place" && (
                      <label>
                        {l.kind}
                        <select
                          value={type}
                          onChange={(e) => {
                            const t = types.find((v) => v === e.target.value);
                            if (t) setType(t);
                          }}
                        >
                          {types
                            .filter((v) => v !== "BRIGADE" || house?.projectId)
                            .map((v) => (
                              <option key={v} value={v}>
                                {l[v]}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {mode === "place" && type === "BRIGADE" ? (
                      <label>
                        {l.crew}
                        <select name="brigadeId" required>
                          {options(crews)}
                        </select>
                      </label>
                    ) : (
                      <label>
                        {mode === "transfer" ? l.holder : l.manager}
                        <select name="holderId" required>
                          {options(staff)}
                        </select>
                      </label>
                    )}
                    {mode === "transfer" && (
                      <>
                        <label>
                          {l.reason}
                          <input name="reason" required maxLength={160} />
                        </label>
                        <label>
                          {l.document}
                          <input required name="document" maxLength={160} />
                        </label>
                        <label className={st.verify}>
                          <input name="verified" required type="checkbox" />
                          {l.verified}
                        </label>
                      </>
                    )}
                  </div>
                </section>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>
                      {mode === "house"
                        ? l.first
                        : mode === "transfer"
                          ? place?.holder
                          : l[type]}
                    </h2>
                    <p>
                      {mode === "house"
                        ? l.firstHint
                        : mode === "transfer"
                          ? l.until
                          : house?.name}
                    </p>
                    <small>{l.scope}</small>
                    {(type === "BRIGADE" ? !crews.length : !staff.length) ? (
                      <>
                        <p>{l.need}</p>
                        <Link
                          prefetch={false}
                          className={s.reference}
                          href="/access"
                        >
                          {l.editScope}
                        </Link>
                      </>
                    ) : (
                      <Button type="submit">
                        {mode === "house"
                          ? l.create
                          : mode === "transfer"
                            ? l.submit
                            : l.add}
                      </Button>
                    )}
                    {cancel}
                  </div>
                </section>
              </form>
            ) : mode === "close" && director && place ? (
              <div className={s.grid}>
                <section className={s.card}>
                  <h2>{place.name}</h2>
                  <dl>
                    {guards.map((k) => (
                      <div key={k}>
                        <dt>{l[k]}</dt>
                        <dd>
                          {place.blockers.includes(k) ||
                          (k === "TRANSFER" && place.successorId) ||
                          (k === "CUSTODY" && place.type === "BRIGADE")
                            ? l.yes
                            : l.ok}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className={s.card}>
                  <div className={s.stack}>
                    <h2>{canClose ? l.confirm : l.blocked}</h2>
                    <p>
                      {place.type === "BRIGADE"
                        ? l.crewHint
                        : canClose
                          ? l.closeHint
                          : l.until}
                    </p>
                    {canClose && (
                      <Button onClick={() => change("CLOSE")}>{l.close}</Button>
                    )}
                    {cancel}
                  </div>
                </section>
              </div>
            ) : (
              <div className={s.grid}>
                <section className={s.card}>
                  <h2>{mode === "list" ? l.locations : house?.name}</h2>
                  <div className={s.rows}>
                    {mode === "list"
                      ? data.warehouses.map((w) => (
                          <button
                            key={w.id}
                            aria-pressed={house?.id === w.id}
                            onClick={() => {
                              setHouse(w.id);
                              setLocation("");
                              detail.current?.focus();
                            }}
                          >
                            <span>
                              {w.name}
                              <small>{w.projectName ?? l.central}</small>
                            </span>
                            <b>
                              {
                                data.locations.filter(
                                  (x) => x.warehouseId === w.id && x.active,
                                ).length
                              }
                            </b>
                          </button>
                        ))
                      : places.map((x) => (
                          <button
                            key={x.id}
                            aria-pressed={place?.id === x.id}
                            onClick={() => {
                              setLocation(x.id);
                              setNotice("");
                              detail.current?.focus();
                            }}
                          >
                            <span>
                              {x.name}
                              <small>{l[x.type]}</small>
                            </span>
                            <b>
                              {!x.active
                                ? l.archive
                                : x.successorId
                                  ? l.pending
                                  : l.active}
                            </b>
                          </button>
                        ))}
                  </div>
                  {mode === "list" && !house && (
                    <p>{director ? l.empty : l.noAccess}</p>
                  )}
                  {mode !== "list" && !place && <p>{l.noPlaces}</p>}
                </section>
                <section className={s.card} tabIndex={-1} ref={detail}>
                  <div className={s.stack}>
                    {mode === "list" ? (
                      <>
                        {house && (
                          <>
                            <h2>{house.name}</h2>
                            <small>
                              {house.manager} · {house.projectName ?? l.central}
                            </small>
                            <p>{l.summary}</p>
                            <Counts
                              key={[
                                tenant,
                                house.id,
                                data.counts.find(
                                  (c) => c.warehouseId === house.id,
                                )?.version,
                              ].join(":")}
                              language={language}
                              tenantId={tenant}
                              warehouseId={house.id}
                              data={data}
                              send={(cmd) => void load(tenant, cmd)}
                            />
                          </>
                        )}
                        {director && (
                          <Button onClick={() => open("house")}>
                            {l.create}
                          </Button>
                        )}
                        {house && (
                          <button onClick={() => open("places")}>
                            {l.locations}
                          </button>
                        )}
                        {director && (
                          <Link
                            prefetch={false}
                            className={s.reference}
                            href="/catalog"
                          >
                            {catalog.title}
                          </Link>
                        )}
                      </>
                    ) : (
                      <>
                        {place && (
                          <>
                            <h2>{place.name}</h2>
                            <small>
                              {l.manager} · {place.holder}
                            </small>
                            {place.successorId && (
                              <>
                                <strong>
                                  {l.pending} · {place.successor}
                                </strong>
                                <p>
                                  {place.reason} · {place.document}
                                </p>
                                <small>{l.until}</small>
                                <DirectorDetail
                                  language={language}
                                  title={l.pending}
                                  subtitle={[house?.name, place.name].join(
                                    " · ",
                                  )}
                                  left={
                                    <>
                                      <h2>{place.document}</h2>
                                      <p>
                                        <small>{l.manager}</small>
                                        {place.holder}
                                      </p>
                                      <p>
                                        <small>{l.holder}</small>
                                        {place.successor}
                                      </p>
                                      <p>{place.reason}</p>
                                    </>
                                  }
                                >
                                  <h2>{l.waiting}</h2>
                                  <p>{l.until}</p>
                                  {director && (
                                    <Link prefetch={false} href="/access">
                                      {l.editScope}
                                    </Link>
                                  )}
                                </DirectorDetail>
                                {place.successorId === data.membershipId && (
                                  <Button onClick={() => change("ACCEPT")}>
                                    {l.receive}
                                  </Button>
                                )}
                                {director && (
                                  <button onClick={() => change("CANCEL")}>
                                    {l.withdraw}
                                  </button>
                                )}
                              </>
                            )}
                            {director && place.active && (
                              <>
                                {!place.successorId && (
                                  <button onClick={() => open("transfer")}>
                                    {l.transfer}
                                  </button>
                                )}
                                <button onClick={() => open("close")}>
                                  {l.check}
                                </button>
                              </>
                            )}
                            <Stock
                              key={place.id}
                              data={data}
                              place={place}
                              language={language}
                            />
                            <details>
                              <summary>{l.history}</summary>
                              {data.history
                                .filter((h) => h.targetId === place.id)
                                .map((h) => (
                                  <div className={st.event} key={h.version}>
                                    <strong>{l[h.kind]}</strong>
                                    <p>
                                      {h.holder}
                                      {h.successor && " → " + h.successor}
                                    </p>
                                    <small>
                                      {h.at} {h.reason} {h.document}
                                    </small>
                                  </div>
                                ))}
                            </details>
                          </>
                        )}
                        {director && (
                          <Button onClick={() => open("place")}>
                            {l.newPlace}
                          </Button>
                        )}
                        <button onClick={() => open("list")}>{l.all}</button>
                      </>
                    )}
                  </div>
                </section>
              </div>
            )}
          </fieldset>
        )}
      </article>
    </ApplicationShell>
  );
}
