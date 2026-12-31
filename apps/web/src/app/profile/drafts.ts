import { reportKey } from "../brigades/queue";
import { access } from "../login/auth-request";
import { supplyHref, type SupplyView } from "../../widgets/shell/supply-routes";
import { taskLink, type Profile } from "./model";
import { matchesDraft } from "../storage/transfers/draft-keys";
import { readSheet } from "../storage/inventory/sheet";

export type Draft = {
  key: string;
  view: SupplyView | "submissions";
  href: string;
  scope?: string;
  house?: string;
  blocked?: boolean;
};

// The queue is shared with the working forms. An arbitrary storage key is not
// evidence of assignment and must never supply a document name or a link.
export function localDrafts(p: Profile): Draft[] | null {
  const {
    actorId: owner,
    tenantId: tenant,
    home: { role, resources, tasks },
  } = p;
  const items: Draft[] = [];
  const base = (key: string) => reportKey(owner, tenant, key, role);
  try {
    const keys = new Set(Object.keys(sessionStorage));
    const available = resources.length > 0;
    if (role === "BRG")
      for (const task of tasks) {
        const key = reportKey(owner, tenant, task.crewId, task.id);
        if (!task.completed && keys.has(key))
          items.push({
            key,
            view: "submissions",
            scope: task.project + " · " + task.segment,
            href: taskLink(tenant, task),
          });
      }
    const view = role === "WH" ? "receipts" : "supplies";
    if (keys.has(base("supply")))
      items.push({
        key: base("supply"),
        view,
        blocked: !available,
        href: supplyHref(tenant, view) + (role === "WH" ? "#drafts" : "#draft"),
      });
    if (role === "WH") {
      const prefix = base("supply-inventory") + ":";
      for (const key of keys) {
        if (!key.startsWith(prefix) || !key.endsWith(":sheet")) continue;
        const house = key.slice(prefix.length, -6);
        const grant = resources.find((x) => x.id === house);
        items.push({
          key,
          house,
          view: "inventory",
          blocked: !grant,
          ...(grant ? { scope: grant.name } : {}),
          href:
            supplyHref(tenant, "inventory") +
            "&document=" +
            encodeURIComponent(house),
        });
      }
    }
    const views =
      role === "WH"
        ? (["issue", "transfers", "quarantine", "equipment"] as const)
        : (["tools"] as const);
    for (const view of views) {
      const prefix = base("supply-" + view);
      for (const key of keys) {
        if (
          key !== prefix &&
          !(
            key.startsWith(prefix + ":") &&
            matchesDraft(view, key.slice(prefix.length + 1))
          )
        )
          continue;
        items.push({
          key,
          view,
          blocked: !available,
          href: supplyHref(tenant, view) + "#drafts",
        });
      }
    }
    return items;
  } catch {
    return null;
  }
}

export type Check = {
  status: "ready" | "recorded" | "draftConflict" | "draftGone";
  document?: string | undefined;
  material?: string | undefined;
  location?: string | undefined;
  quantity?: string | undefined;
};
export async function checkDraft(
  p: Profile,
  d: {
    key: string;
    view: Draft["view"];
    blocked: boolean | undefined;
    house: string | undefined;
  },
  signal: AbortSignal,
): Promise<Check> {
  if (d.blocked) return { status: "draftGone" };
  if (d.view !== "receipts" && d.view !== "inventory")
    return { status: "ready" };
  const result = await access.queryStorage(
    {
      tenantId: p.tenantId,
      viewRole: "WH",
      ...(d.house ? { countDetails: true } : {}),
    },
    signal,
  );
  signal.throwIfAborted();
  if (!result.ok) throw Error();
  const stock = result.data;
  if (d.view === "inventory") {
    const count = stock.counts.find((c) => c.warehouseId === d.house);
    if (!count?.canCount || !count.details?.active)
      return { status: "draftGone" };
    const active = count.zones.find((x) => x.stage === "COUNTING");
    const sheet = readSheet({
      key: d.key,
      active,
      stamp: [count.sessionId, active?.locationId, count.version].join(":"),
      canWork: count.canCount,
    });
    if (!sheet) return { status: "draftGone" };
    return sheet === "stale"
      ? { status: "draftConflict" }
      : { status: "ready", document: sheet.doc || count.document || undefined };
  }
  const fields: unknown = JSON.parse(sessionStorage.getItem(d.key) ?? "null");
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    return { status: "draftGone" };
  const values = new Map(
    Object.entries(fields)
      .filter(([, value]) => typeof value === "string")
      .map(([k, v]) => [k, String(v)]),
  );
  const document = values.get("document")?.trim(),
    location = values.get("location"),
    material = values.get("material");
  const place = stock.locations.find((x) => x.id === location);
  const product = stock.catalog?.find((x) => x.id === material);
  if ((location && !place) || (material && !product))
    return { status: "draftGone" };
  const posted =
    document &&
    stock.movements.some(
      (x) => x.kind === "RECEIPT" && x.reference === document,
    );
  const conflict =
    (place &&
      (!place.active ||
        !["ZONE", "TEMP", "QUARANTINE"].includes(place.type))) ||
    (product && !product.active);
  return {
    status: posted ? "recorded" : conflict ? "draftConflict" : "ready",
    document,
    material: product?.name,
    location: place?.name,
    quantity: values.get("quantity"),
  };
}
export function selectSheet(p: Profile, d: Draft) {
  if (d.house && !d.blocked)
    sessionStorage.setItem(
      reportKey(p.actorId, p.tenantId, "supply-inventory", "WH") +
        ":inventory-house",
      d.house,
    );
}
