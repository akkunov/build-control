import type { Command, Context } from "./model";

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
type SheetContext = Pick<Context, "active" | "key" | "stamp" | "canWork">;
export const identities = (m: Pick<Context, "active">) =>
  m.active?.lines.map((x) => [x.materialId, x.assetId].join("/")) ?? [];
export function readSheet(m: SheetContext): Fields | "stale" | null {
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
