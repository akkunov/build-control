import { useEffect, useRef, useState } from "react";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import type { Language } from "../work/labels";
import { copy } from "./labels";
import {
  codes,
  initial,
  selectedResult,
  type Code,
  type Role,
  type View,
  type Result,
  type Overview,
  type Query,
  type Format,
  type Row,
  type Actions,
} from "./model";
import { unwrap, exportFile, type DeliveryState } from "./delivery";

type Scope = {
  tenant: string;
  role: Role;
  roles: Role[];
  orgs: string[];
  name: string;
};
type Target = {
  tenant: string;
  role?: string | undefined;
  query?: Query;
  index?: boolean;
};
function fromUrl(): Target {
  const p = new URLSearchParams(window.location.search);
  const section = location.hash.slice(1);
  const report = codes.find((x) => x === (section || p.get("report"))),
    tenant = p.get("tenant") ?? "";
  return {
    tenant,
    role: p.get("role") ?? undefined,
    index: section === "catalog",
    ...(report ? { query: { tenantId: tenant, report } } : {}),
  };
}
function deny(): never {
  throw new AuthInterruption("denied");
}
async function resolve(target: Target, actor: string, signal: AbortSignal) {
  const session = await readSession(signal);
  signal.throwIfAborted();
  if (session.kind === "unavailable") throw Error();
  if (
    session.kind !== "authenticated" ||
    !session.actor ||
    (actor && session.actor !== actor)
  )
    deny();
  const orgs = [
    ...new Set([
      ...(session.directorTenants ?? []),
      ...(session.warehouseTenants ?? []),
      ...(session.workScopes ?? []).map((x) => x.tenantId),
    ]),
  ];
  const tenant = target.tenant || orgs[0];
  if (!tenant || !orgs.includes(tenant)) deny();
  const roles: Role[] = [];
  if (session.directorTenants?.includes(tenant)) roles.push("DIR");
  if (session.warehouseTenants?.includes(tenant)) roles.push("WH");
  for (const r of ["ENG", "BRG"] as const)
    if (session.workScopes?.some((x) => x.tenantId === tenant && x.role === r))
      roles.push(r);
  const role = target.role ? roles.find((r) => r === target.role) : roles[0];
  if (!role) deny();
  return {
    actor: session.actor,
    scope: { tenant, role, roles, orgs, name: session.displayName },
  };
}
type Content = { scope: Scope } & (
  { result: Result; overview?: never } | { overview: Overview; result?: never }
);
export function useReports(language: Language) {
  const l = copy[language],
    active = useRef<AbortController | null>(null),
    actor = useRef(""),
    request = useRef<Target>({ tenant: "" });
  const [data, save] = useState<Content>(),
    [view, change] = useState<View>("index"),
    [row, choose] = useState<Row>();
  const [previous, remember] = useState<View[]>([]),
    [state, set] = useState(initial);
  const [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [progress, update] = useState<DeliveryState>(),
    [format, setFormat] = useState<Format>();
  const [denied, block] = useState(false);
  const section = useRef<HTMLElement>(null);
  const selected =
    view === "export" && data?.result
      ? selectedResult(data.result, state, language)
      : undefined;
  const exportKey = useRef("");
  const scope = data?.scope,
    role = scope?.role,
    tenant = scope?.tenant ?? "";
  function clear() {
    fail("");
    update(undefined);
    exportKey.current = "";
    setFormat(undefined);
  }
  function start() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    wait(true);
    clear();
    block(false);
    return controller.signal;
  }
  function problem(e: unknown, message: string) {
    update(undefined);
    if (
      e instanceof AuthInterruption &&
      ["denied", "expired"].includes(e.state)
    ) {
      save(undefined);
      choose(undefined);
      block(true);
      fail(l.denied);
    } else
      fail(
        e instanceof AuthInterruption && e.state === "offline"
          ? l.noNetwork
          : message,
      );
  }
  async function load(target: Target, write = false) {
    const signal = start();
    request.current = target;
    const moving = target.tenant !== tenant || target.role !== role;
    if (moving) save(undefined);
    try {
      const resolved = await resolve(target, actor.current, signal);
      signal.throwIfAborted();
      actor.current = resolved.actor;
      const { scope } = resolved,
        { tenant, role } = scope;
      const overview = !target.query && !target.index && role === "DIR";
      if (overview) {
        const reply = unwrap(
          await access.delivery(
            { action: "INBOX", tenantId: tenant, home: "DIR" },
            signal,
          ),
        );
        signal.throwIfAborted();
        if (reply.action !== "INBOX" || reply.home?.role !== "DIR") deny();
        save({ scope, overview: { home: reply.home, items: reply.items } });
      } else {
        const query: Query = {
          report: role === "BRG" ? "R02" : "R01",
          ...target.query,
          tenantId: tenant,
          viewRole: role,
        };
        const page = unwrap(await access.queryReports(query, signal));
        signal.throwIfAborted();
        if (page.director !== (role === "DIR")) deny();
        save({ scope, result: { page, query } });
      }
      if (write) {
        // Only change the App Router search string when switching workspaces.
        // Changing it for a report would remount the page and lose the filters.
        const section =
          target.query?.report ?? (overview ? "overview" : "catalog");
        const url = moving
          ? "/reports?tenant=" + tenant + "&role=" + role
          : location.pathname + location.search + "#" + section;
        if (url !== location.pathname + location.search + location.hash)
          history.pushState(null, "", url);
      }
      choose(undefined);
      remember([]);
      set(initial);
      change(overview ? "index" : target.query ? "result" : "index");
    } catch (e) {
      if (!signal.aborted) problem(e, target.query ? l.error : l.unavailable);
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    const navigate = () => {
      if (location.pathname === "/reports") void load(fromUrl());
    };
    navigate();
    window.addEventListener("popstate", navigate);
    return () => {
      active.current?.abort();
      window.removeEventListener("popstate", navigate);
    };
  }, []);
  useEffect(() => {
    if (!busy && !error) {
      const heading = section.current?.querySelector("h1:not([hidden] *)");
      if (heading instanceof HTMLElement) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      section.current?.scrollIntoView({ block: "start" });
    }
  }, [view, data]);
  async function download(kind: Format) {
    if (!selected || busy || !selected.page.rows.length) return;
    // Reuse the idempotency key when an acknowledgement or a poll was lost.
    const resume = kind === format && exportKey.current;
    const signal = start();
    exportKey.current = resume || crypto.randomUUID();
    setFormat(kind);
    update("queued");
    try {
      await resolve({ tenant, role }, actor.current, signal);
      signal.throwIfAborted();
      const status = await exportFile(
        selected,
        kind,
        exportKey.current,
        language,
        signal,
        update,
      );
      if (!signal.aborted) {
        update(status);
        if (status !== "waitingFile") exportKey.current = "";
      }
    } catch (e) {
      if (!signal.aborted) problem(e, l.failed);
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  const open = (code?: Code) =>
    void load(
      {
        tenant,
        role,
        ...(code ? { query: { tenantId: tenant, report: code } } : {}),
      },
      true,
    );
  const show = (next: View) => {
    if (next === "index") {
      void load({ tenant, role, index: true }, true);
      return;
    }
    clear();
    remember([...previous, view]);
    change(next);
  };
  async function inspectRow(row: Row) {
    if (busy || !data?.result) return;
    if (role !== "WH") {
      choose(row);
      show("detail");
      return;
    }
    const { page, query } = data.result;
    const index = page.rows.indexOf(row);
    if (index < 0 || !page.snapshot) return fail(l.unavailableDoc);
    const signal = start();
    try {
      await resolve({ tenant, role }, actor.current, signal);
      signal.throwIfAborted();
      const reply = await access.queryReports(
        {
          ...query,
          asOf: page.asOf,
          snapshot: page.snapshot,
          selection: [index],
        },
        signal,
      );
      signal.throwIfAborted();
      if (!reply.ok && reply.status === 409) return fail(l.unavailableDoc);
      const fresh = unwrap(reply);
      if (
        fresh.snapshot !== page.snapshot ||
        fresh.rows.length !== 1 ||
        !fresh.rows[0]
      )
        return fail(l.unavailableDoc);
      choose(fresh.rows[0]);
      show("detail");
    } catch (error) {
      if (!signal.aborted) problem(error, l.unavailableDoc);
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  const actions: Actions = {
    open,
    show,
    select: (row) => void inspectRow(row),
    back: () => {
      if (view === "export") {
        active.current?.abort();
        wait(false);
      }
      clear();
      change(previous.at(-1) ?? "result");
      remember(previous.slice(0, -1));
    },
    run: (query) => void load({ tenant, role, query }, true),
  };
  return {
    data,
    selected,
    scope,
    role,
    tenant,
    busy,
    error,
    denied,
    section,
    format,
    progress,
    download,
    view,
    row,
    actions,
    open,
    state,
    set,
    clear,
    pick: (tenant: string, role?: Role) => void load({ tenant, role }, true),
    editing: previous.includes("filters"),
    retry: () => void load(request.current, true),
  };
}
