import type { access } from "../login/auth-request";
import { labels } from "../catalog/labels";
import { worksheet } from "./xlsx";

export type Query = Parameters<typeof access.previewFill>[0];
export type ExcelRow = Extract<
  Query["source"],
  { kind: "EXCEL" }
>["rows"][number];
type Field = Exclude<keyof ExcelRow, "line">;
const key = (v: string) =>
  v
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[.\s]+/gu, "");
const fields: Record<Field, string[]> = {
  label: ["Название на русском", "Наименование", "Название", "Орусча аталышы"],
  labelKy: ["Кыргызча аталышы", "Название на кыргызском"],
  category: ["Раздел", "Категория", "Бөлүм"],
  symbol: [
    "Ед. изм.",
    "Единица измерения",
    "Единица",
    "Өлчөө бирдиги",
    "Бирдик",
  ],
  code: ["Код", "Код позиции", "Код работы", "Позициянын коду", "Иштин коду"],
  usageType: ["Использование", "Колдонуу"],
  trackingMode: ["Способ учёта", "Учёт", "Эсепке алуу ыкмасы", "Эсепке алуу"],
};
const headers = new Map<string, Field>();
for (const field of [
  "label",
  "labelKy",
  "category",
  "symbol",
  "code",
  "usageType",
  "trackingMode",
] as const)
  for (const value of fields[field]) headers.set(key(value), field);
const usage = new Map<string, ExcelRow["usageType"]>();
const tracking = new Map<string, ExcelRow["trackingMode"]>();
for (const l of [labels.ru, labels.ky]) {
  for (const name of ["CONSUMABLE", "RETURNABLE"] as const) {
    usage.set(key(l[name]), name);
    usage.set(key(name), name);
  }
  for (const name of ["QUANTITY", "INDIVIDUAL"] as const) {
    tracking.set(key(l[name]), name);
    tracking.set(key(name), name);
  }
}
tracking.set(key("По экземплярам"), "INDIVIDUAL");

export async function excelRows(file: File, work: boolean) {
  const sheet = await worksheet(file);
  const columns = new Map<Field, string>();
  let start = 0;
  for (const row of sheet.slice(0, 3)) {
    start++;
    columns.clear();
    for (const [col, v] of row.cells) {
      const field = headers.get(key(v));
      if (!field) continue;
      if (columns.has(field)) throw new Error("DUPLICATE_HEADER");
      columns.set(field, col);
    }
    if (columns.has("label")) break;
  }
  if (
    !columns.has("label") ||
    !columns.has("symbol") ||
    !columns.has("category") ||
    (work
      ? !columns.has("labelKy") ||
        columns.has("usageType") ||
        columns.has("trackingMode")
      : !columns.has("usageType") || !columns.has("trackingMode"))
  )
    throw new Error("HEADERS");
  const rows: ExcelRow[] = [];
  for (const { line, cells } of sheet.slice(start)) {
    const read = (field: Field) => cells.get(columns.get(field) ?? "") ?? "";
    const label = read("label"),
      labelKy = read("labelKy"),
      category = read("category"),
      symbol = read("symbol"),
      code = read("code");
    const use = read("usageType"),
      track = read("trackingMode");
    const values = [label, labelKy, category, symbol, code, use, track];
    if (!values.some(Boolean)) continue;
    if (values.some((v) => v.length > 512 || v.includes("\0")))
      throw new Error("CELL_SIZE");
    rows.push({
      line,
      label,
      labelKy,
      category,
      symbol,
      code,
      usageType: use ? (usage.get(key(use)) ?? "INVALID") : "",
      trackingMode: track ? (tracking.get(key(track)) ?? "INVALID") : "",
    });
  }
  if (!rows.length || rows.length > 6000) throw new Error("ROW_COUNT");
  return rows;
}
