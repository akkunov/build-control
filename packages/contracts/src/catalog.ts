import { z } from "zod";
const tenantId = z.uuid();
const key = { tenantId, commandKey: z.uuid() };
const change = { ...key, id: z.uuid(), expectedVersion: z.int().positive() };
const edition = z.string().min(1).max(32);
const libraryCode = z.string().min(1).max(100);
const language = z.enum(["ru", "ky"]);
const sectionKind = z.enum(["MATERIAL", "SUPPLY", "EQUIPMENT"]);
const line = z.int().min(1).max(1048576);
const field = z
  .string()
  .trim()
  .normalize()
  .max(512)
  .refine((v) => !v.includes("\0"));
const excelRow = z.strictObject({
  line,
  code: field,
  label: field,
  labelKy: field,
  category: field,
  symbol: field,
  usageType: z.enum(["CONSUMABLE", "RETURNABLE", "INVALID", ""]),
  trackingMode: z.enum(["QUANTITY", "INDIVIDUAL", "INVALID", ""]),
});
const fill = {
  tenantId,
  language,
  target: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("MATERIALS") }),
    z.strictObject({ kind: z.literal("WORKS"), projectId: z.uuid() }),
  ]),
  source: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("SECTIONS"),
      edition,
      sections: z.array(libraryCode).min(1).max(100),
    }),
    z.strictObject({
      kind: z.literal("EXCEL"),
      rows: z.array(excelRow).min(1).max(6000),
    }),
  ]),
  skip: z.array(line).max(6000),
};
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const totals = {
  added: z.int().nonnegative(),
  skipped: z.int().nonnegative(),
  units: z.int().nonnegative(),
  categories: z.int().nonnegative(),
};
export const fillQuery = z.strictObject(fill);
export const fillCommand = z.strictObject({
  ...fill,
  commandKey: z.uuid(),
  digest,
});
export const fillReceipt = z.strictObject({ ...totals, version: z.literal(1) });
export const fillPreview = z.strictObject({
  ...totals,
  digest,
  rows: z
    .array(
      z.strictObject({
        line,
        code: z.string(),
        label: z.string(),
        labelKy: z.string(),
        category: z.string(),
        symbol: z.string(),
        scale: z.int().nullable(),
        usageType: excelRow.shape.usageType,
        trackingMode: excelRow.shape.trackingMode,
        state: z.enum([
          "NEW",
          "SKIP",
          "EXISTS",
          "INACTIVE",
          "NAME",
          "DUPLICATE",
          "CATEGORY",
          "UNIT",
          "REQUIRED",
          "LENGTH",
          "BASIS",
          "RESERVED",
        ]),
        match: z.string().nullable(),
      }),
    )
    .max(6000),
});
const description = {
  name: z.string().trim().min(1).max(160),
  categoryId: z.uuid(),
};
const basis = {
  unitId: z.uuid(),
  usageType: z.enum(["CONSUMABLE", "RETURNABLE"]),
  trackingMode: z.enum(["QUANTITY", "INDIVIDUAL"]),
};
export const catalogCommand = z.discriminatedUnion("kind", [
  z.strictObject({
    ...key,
    kind: z.literal("ADOPT"),
    code: libraryCode,
    edition,
    language,
  }),
  z.strictObject({
    ...key,
    kind: z.literal("CATEGORY"),
    name: z.string().trim().min(1).max(100),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("UNIT"),
    symbol: z.string().trim().min(1).max(32),
    scale: z.int().min(0).max(16383),
  }),
  z.strictObject({
    ...key,
    kind: z.literal("CREATE"),
    ...description,
    ...basis,
  }),
  z.strictObject({ ...change, kind: z.literal("EDIT"), ...description }),
  z.strictObject({
    ...change,
    kind: z.literal("SET_ACTIVE"),
    active: z.boolean(),
  }),
]);
export const catalogQuery = z.strictObject({
  tenantId,
  after: z.uuid().optional(),
  pageSize: z.literal(500).optional(),
});

// Presentation-only spelling variants. Codes and persisted names remain intact.
export function catalogSearchKey(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/(\d)\s*[xх×]\s*(?=\d)/gu, "$1×")
    .replace(/(\d),(?=\d)/gu, "$1.")
    .replaceAll("ø", "")
    .replace(/(?<![\p{L}\p{N}])a(?=\d{2,4})/gu, "а")
    .replace(/(?<![\p{L}\p{N}])m(?=\d{2,4})/gu, "м")
    .replace(/(\d)c(?![\p{L}\p{N}])/gu, "$1с");
}
export const libraryQuery = z.strictObject({
  tenantId,
  language,
  kind: sectionKind.optional(),
  category: libraryCode.optional(),
  query: z.string().trim().max(100).optional(),
  after: libraryCode.optional(),
});
const unitInfo = z.strictObject({
  symbol: z.string(),
  scale: z.int().nonnegative(),
  name: z.string(),
});
export const libraryPage = z.strictObject({
  edition,
  total: z.int().nonnegative(),
  size: z.int().positive(),
  categories: z.array(
    z.strictObject({
      code: libraryCode,
      name: z.string(),
      kind: sectionKind,
      count: z.int().positive(),
    }),
  ),
  units: z.array(unitInfo.extend({ present: z.boolean() })),
  items: z.array(
    z.strictObject({
      code: libraryCode,
      category: libraryCode,
      name: z.string(),
      unit: unitInfo,
      usageType: basis.usageType,
      trackingMode: basis.trackingMode,
      present: z.boolean(),
    }),
  ),
  next: libraryCode.nullable(),
});
export const catalogReceipt = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
});
export const catalogPage = z.strictObject({
  categories: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  units: z.array(
    z.strictObject({
      id: z.uuid(),
      symbol: z.string(),
      scale: z.int().nonnegative(),
    }),
  ),
  materials: z.array(
    catalogReceipt.extend({
      ...description,
      ...basis,
      active: z.boolean(),
      sourceCode: libraryCode.nullable(),
      aliases: z.array(z.string()),
    }),
  ),
  next: z.uuid().nullable(),
});
