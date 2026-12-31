import type { access } from "../../login/auth-request";
import { countCopy } from "../counts";
import { copy } from "../labels";
import { inventoryLabels } from "./labels";
import type { Language } from "../../work/labels";
import type { Supply } from "../supply/use-supply";
import { supplyLabels } from "../supply/labels";
type Stock = NonNullable<Supply["stock"]>;
export type Count = Stock["counts"][number];
export type Place = Count["zones"][number];
export type Line = Place["lines"][number];
export type Event = Count["history"][number];
export type Command = Extract<
  Parameters<typeof access.writeStorage>[0],
  { warehouseId: string; confirmed: true }
>;
export type Action = Command["kind"];
export type Popup =
  | Action
  | "schedule"
  | "participants"
  | "kinds"
  | "blockers"
  | "drafts"
  | "changes"
  | "events";
export type Show = (action: Popup, zone?: Place) => void;
export const modes = [
  "PERIODIC",
  "HANDOVER",
  "DISPUTE",
  "CLOSURE",
  "OPENING",
] as const;
export const stages = [
  "PLANNED",
  "COUNTING",
  "ABORTED",
  "RECOUNT",
  "RECONCILING",
  "COUNTED",
] as const;
export type Context = ReturnType<typeof model>;
export function model(
  d: Supply,
  stock: Stock,
  house: Stock["warehouses"][number],
  count: Count,
  language: Language,
) {
  const l = inventoryLabels[language],
    c = countCopy[language],
    t = supplyLabels[language],
    r = copy[language];
  const active = count.zones.find((x) => x.stage === "COUNTING");
  const pending = count.zones.filter((x) => x.stage !== "COUNTED");
  const completed = count.zones.length - pending.length;
  const current = count.history.filter(
    (e) => e.sessionId && e.sessionId === count.sessionId,
  );
  const next =
    active ??
    pending.find(
      (x) =>
        x.stage === "RECOUNT" ||
        x.stage === "RECONCILING" ||
        x.stage === "ABORTED",
    ) ??
    pending[0];
  const ready = !!(
    count.details?.active &&
    count.sessionId &&
    completed > 0 &&
    !pending.length &&
    !count.details.unresolved
  );
  const canWork = d.role === "WH" && count.canCount && !!count.details?.active;
  const canPlan =
    d.role === "DIR" &&
    stock.director &&
    !count.sessionId &&
    !!count.details?.active &&
    !!count.details.places;
  const canConfirm =
    d.role === "DIR" && stock.director && count.canConfirm && ready;
  const key = [d.draftKey, house.id, "sheet"].join(":");
  const stamp = [count.sessionId, active?.locationId, count.version].join(":");
  function text(code: string | null) {
    return Object.entries(c).find(([k]) => k === code)?.[1] ?? "—";
  }
  function stage(code: string) {
    switch (code) {
      case "PLANNED":
        return l.planOnly;
      case "RECOUNT":
        return l.preparing;
      case "RECONCILING":
        return l.difference;
      case "COUNTING":
        return l.locked;
      default:
        return text(code);
    }
  }
  function progress(n: number, total: number) {
    return language === "ky"
      ? total + " " + l.of + " " + n
      : n + " " + l.of + " " + total;
  }
  return {
    d,
    stock,
    house,
    count,
    language,
    active,
    next,
    pending,
    completed,
    current,
    ready,
    canWork,
    canConfirm,
    canPlan,
    key,
    stamp,
    l,
    c,
    t,
    r,
    text,
    stage,
    progress,
  };
}
export const displayDay = (date: string, language: Language) =>
  new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date + "T00:00:00Z"));

export type Extra = {
  id: string;
  material: string;
  asset: string;
  actual: string;
  note?: string;
};
export type Fields = {
  values: string[];
  extra: Extra[];
  serials?: string[];
  kits?: boolean[];
  doc: string;
  reason: string;
};
export const identities = (m: Context) =>
  m.active?.lines.map((x) => [x.materialId, x.assetId].join("/")) ?? [];
export function readSheet(m: Context): Fields | "stale" | null {
  const value = sessionStorage.getItem(m.key);
  if (!value) return null;
  const data: unknown = JSON.parse(value);
  if (
    !data ||
    typeof data !== "object" ||
    !("stamp" in data) ||
    data.stamp !== m.stamp ||
    ("rows" in data &&
      JSON.stringify(data.rows) !== JSON.stringify(identities(m))) ||
    !m.active ||
    !m.canWork
  )
    return "stale";
  if (!(
    "values" in data &&
    Array.isArray(data.values) &&
    data.values.length === m.active.lines.length &&
    data.values.every((x) => typeof x === "string") &&
    "extra" in data &&
    Array.isArray(data.extra) &&
    data.extra.every(
      (x: unknown) =>
        x &&
        typeof x === "object" &&
        "id" in x &&
        typeof x.id === "string" &&
        "material" in x &&
        typeof x.material === "string" &&
        "asset" in x &&
        typeof x.asset === "string" &&
        "actual" in x &&
        typeof x.actual === "string" &&
        (!("note" in x) || typeof x.note === "string"),
    ) &&
    (!("serials" in data) ||
      (Array.isArray(data.serials) &&
        data.serials.length === m.active.lines.length &&
        data.serials.every((x) => typeof x === "string"))) &&
    (!("kits" in data) ||
      (Array.isArray(data.kits) &&
        data.kits.length === m.active.lines.length &&
        data.kits.every((x) => typeof x === "boolean"))) &&
    "doc" in data &&
    typeof data.doc === "string" &&
    "reason" in data &&
    typeof data.reason === "string"
  ))
    return "stale";
  return {
    values: data.values,
    ...("serials" in data && Array.isArray(data.serials)
      ? { serials: data.serials }
      : {}),
    ...("kits" in data && Array.isArray(data.kits) ? { kits: data.kits } : {}),
    extra: data.extra,
    doc: data.doc,
    reason: data.reason,
  };
}

type Item = Extract<Command, { kind: "COUNT_ZONE" }>["lines"][number];
export function measurements(m: Context, f: Fields): Item[] | string {
  const { active, stock, l } = m;
  if (!active) return l.conflict;
  const lines: Item[] = [];
  const keys = new Set<string>();
  function add(
    materialId: string,
    assetId: string | null,
    raw: string,
    scale: number,
    unit: string,
    extra: boolean,
    fields: Pick<Item, "findingNote" | "foundNumber" | "checkedNumber"> = {},
  ) {
    const value = raw.trim().replace(",", ".");
    if (!value) return l.missing;
    const key = fields.foundNumber?.toLowerCase() ?? assetId ?? materialId;
    if (keys.has(key)) return l.duplicate;
    const fraction = value.split(".")[1] ?? "";
    if (
      value.length > 128 ||
      !/^(0|[1-9]\d*)(\.\d+)?$/.test(value) ||
      fraction.length > scale ||
      ((assetId || fields.foundNumber) && !/^[01](\.0+)?$/.test(value)) ||
      (/^(шт(ука|уки|ук)?|даана)\.?$/iu.test(unit.trim()) &&
        /[1-9]/.test(fraction)) ||
      (extra && !/[1-9]/.test(value))
    )
      return l.invalid + " " + unit + " · " + l.limit + " " + scale;
    keys.add(key);
    lines.push({ materialId, assetId, actual: value, ...fields });
  }
  for (const [i, x] of active.lines.entries()) {
    const numbered = x.number && /[1-9]/.test(f.values[i] ?? "");
    const serial = f.serials?.[i]?.trim();
    if (
      numbered &&
      (!f.kits?.[i] ||
        !serial ||
        serial.toLowerCase() !== x.number?.trim().toLowerCase())
    )
      return x.name + " · " + l.wrongNumber;
    const error = add(
      x.materialId,
      x.assetId,
      f.values[i] ?? "",
      x.scale,
      x.unit,
      false,
      numbered && serial ? { checkedNumber: serial } : {},
    );
    if (error) return x.name + " · " + error;
  }
  for (const x of f.extra) {
    const item = stock.countMaterials.find((y) => y.id === x.material);
    if (!item) return l.missing;
    const serial = item.individual ? x.asset.trim() : "";
    if (item.individual && !serial) return l.foundSerial;
    if (
      serial &&
      active.lines.some(
        (row) => row.number?.trim().toLowerCase() === serial.toLowerCase(),
      )
    )
      return l.duplicate;
    const asset = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(serial)
      ? serial.toLowerCase()
      : null;
    const error = add(item.id, asset, x.actual, item.scale, item.unit, true, {
      ...(x.note?.trim() ? { findingNote: x.note.trim() } : {}),
      ...(serial && !asset ? { foundNumber: serial } : {}),
    });
    if (error) return item.name + " · " + error;
  }
  return lines;
}
