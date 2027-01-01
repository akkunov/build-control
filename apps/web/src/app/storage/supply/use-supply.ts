import { useEffect, useState } from "react";
import { access, readSession } from "../../login/auth-request";
import { selectReportScope, reportKey } from "../../brigades/queue";
import {
  supplyViews,
  isTransferView,
  type SupplyView,
} from "../../../widgets/shell/supply-routes";

function unwrap<T>(result: { ok: true; data: T } | { ok: false }) {
  if (!result.ok) throw Error();
  return result.data;
}
// Material requests can cover fewer crews than the tool holder's scope.
async function toolCrews(tenantId: string, signal: AbortSignal) {
  const page = unwrap(
    await access.delivery({ action: "INBOX", tenantId, home: "BRG" }, signal),
  );
  if (page.action !== "INBOX" || page.home?.role !== "BRG") throw Error();
  return page.home.resources.map((crew) => crew.name);
}

async function load(view: SupplyView, tenant: string, signal: AbortSignal) {
  const session = await readSession(signal);
  if (session.kind === "unavailable") throw Error();
  if (session.kind !== "authenticated" || !session.actor) return null;
  const role = supplyViews[view].role;
  const ids =
    role === "WH"
      ? session.warehouseTenants
      : role === "DIR"
        ? session.directorTenants
        : session.workScopes
            ?.filter((x) => x.role === role)
            .map((x) => x.tenantId);
  const tenantId = ids?.find((x) => !tenant || x === tenant);
  if (!tenantId) return null;
  const [stock, orders, holds, shipping, allocations, reports, crews] =
    await Promise.all([
      role === "ENG" || role === "BRG"
        ? null
        : access
            .queryStorage(
              {
                tenantId,
                viewRole: role,
                ...(view === "inventory" || view === "warehouse"
                  ? { countDetails: true }
                  : {}),
              },
              signal,
            )
            .then(unwrap),
      role === "WH"
        ? null
        : access
            .queryRequests({ tenantId, viewRole: role }, signal)
            .then(unwrap),
      role === "WH" && view !== "catalog" && view !== "inventory"
        ? access.queryReservations({ tenantId }, signal).then(unwrap)
        : null,
      view === "inventory"
        ? null
        : access
            .queryTransfers(
              {
                tenantId,
                viewRole: role,
                ...(isTransferView(view) ? { routing: true } : {}),
                ...(role === "WH" &&
                (view === "receipts" ||
                  view === "equipment" ||
                  view === "catalog")
                  ? { fulfillments: true }
                  : {}),
              },
              signal,
            )
            .then(unwrap),
      role === "ENG" || role === "BRG"
        ? access
            .queryAllocations({ tenantId, viewRole: role }, signal)
            .then(unwrap)
        : null,
      role === "WH"
        ? null
        : access
            .queryConsumption({ tenantId, viewRole: role }, signal)
            .then(unwrap),
      view === "tools" ? toolCrews(tenantId, signal) : [],
    ]);
  signal.throwIfAborted();
  selectReportScope(session.actor, tenantId);
  const query = "?tenant=" + encodeURIComponent(tenantId);
  const scope = query + (role === "DIR" ? "" : "&role=" + role);
  return {
    role,
    tenantId,
    view,
    actor: session.actor,
    name: session.displayName,
    stock,
    orders,
    crews,
    holds: holds?.lines ?? [],
    shipping,
    positions: allocations?.positions ?? [],
    reports: reports?.reports ?? [],
    draftKey: reportKey(
      session.actor,
      tenantId,
      isTransferView(view) || view === "issue" || view === "inventory"
        ? "supply-" + view
        : "supply",
      role,
    ),
    stamp: new Date(),
    query,
    reportsUrl: "/reports" + scope,
    home: "/home" + scope,
    inbox: "/inbox" + scope,
  };
}
export type Supply = NonNullable<Awaited<ReturnType<typeof load>>>;
export type Line = Supply["holds"][number];
export type Shipment = NonNullable<Supply["shipping"]>["transfers"][number];
export type Order = NonNullable<Supply["orders"]>["requests"][number];
export type Report = Supply["reports"][number];
export type Balance = NonNullable<Supply["stock"]>["balances"][number];
type State =
  | { status: "loading" | "denied" | "offline" | "error" }
  | { status: "ready"; data: Supply };
export function useSupply(view: SupplyView, tenant: string) {
  const [rev, reload] = useState(0),
    [state, set] = useState<State>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    void load(view, tenant, signal)
      .then((data) => {
        if (!signal.aborted)
          set(data ? { status: "ready", data } : { status: "denied" });
      })
      .catch(() => {
        if (!signal.aborted)
          set({ status: navigator.onLine ? "error" : "offline" });
      });
    return () => controller.abort();
  }, [tenant, view, rev]);
  return {
    state,
    retry: () => {
      set({ status: "loading" });
      reload((x) => x + 1);
    },
  };
}
export const positive = (q: string) => /[1-9]/.test(q) && !q.startsWith("-");
export const amount = (q: string, unit: string) =>
  q
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
    .replace(".", ",") +
  " " +
  unit;
export const ref = (id: string) => "№ " + id.slice(0, 8);
