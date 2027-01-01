import { createHash } from "node:crypto";
import type { z } from "zod";
import type { fillPreview, fillQuery } from "@build-control/contracts/access";
import {
  items,
  byCode,
  sections,
  edition,
  normalizeLabel,
} from "./library/index.js";
import { units } from "./library/model.js";
import { symbolKey } from "./library-units.js";
import { workTemplates } from "../projects/work-import.js";

export type Request = z.infer<typeof fillQuery>;
type Input = Extract<Request["source"], { kind: "EXCEL" }>["rows"][number];
type Review = z.infer<typeof fillPreview>["rows"][number];
type Unit = { symbol: string; scale: number; id: string };
export type Existing = {
  entries: {
    id: string;
    code: string | null;
    label: string;
    labelKy: string | null;
    original?: string | null;
    active: boolean;
    version: number;
  }[];
  categories: { id: string; name: string }[];
  units: Unit[];
};
type Choice = { id: string | null; name: string };
export type Addition = {
  row: Review;
  unitId: string | null;
  categoryId: string | null;
};

export const fingerprint = (value: object) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const key = (text: string) =>
  text.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ");
const predefined = new Map(
  Object.values(units).map((unit) => [symbolKey(unit.symbol), unit]),
);
const catalogCodes = new Map(items.map((row) => [key(row.code), row]));
const workCodes = new Map(
  workTemplates.works.map((row) => [key(row.code), row]),
);
const unitNames = new Map<string, string>();
for (const unit of Object.values(units)) {
  for (const alias of [unit.symbol, unit.ru, unit.ky])
    unitNames.set(symbolKey(alias), symbolKey(unit.symbol));
}
function unitChoice(symbol: string, known: Map<string, Unit[]>, work: boolean) {
  const basis = unitNames.get(symbolKey(symbol)) ?? symbolKey(symbol);
  const standard = predefined.get(basis);
  const choices = known.get(basis) ?? [];
  if (!choices.length)
    return standard
      ? { id: null, symbol: standard.symbol, scale: standard.scale }
      : null;
  const compatible = choices.filter((u) =>
    standard ? u.scale === standard.scale : true,
  );
  if (compatible.length === 1) return compatible[0];
  if (work && basis !== "шт" && choices.length === 1) return choices[0];
  return null;
}

function fromSections(
  source: Extract<Request["source"], { kind: "SECTIONS" }>,
  work: boolean,
  language: Request["language"],
): Input[] | null {
  const available = work ? workTemplates.groups : sections;
  const selected = new Set(source.sections);
  if (
    selected.size !== source.sections.length ||
    [...selected].some((code) => !available.some((c) => c.code === code))
  )
    return null;
  if (work)
    return workTemplates.works
      .filter((r) => selected.has(r.group.code))
      .map((r, i) => ({
        line: i + 1,
        code: r.code,
        label: r.label,
        labelKy: r.labelKy,
        category: r.group[language],
        symbol: units[r.unit].symbol,
        usageType: "",
        trackingMode: "",
      }));
  return items
    .filter((r) => selected.has(r.section.code))
    .map((r, i) => ({
      line: i + 1,
      code: r.code,
      label: r.names.ru,
      labelKy: r.names.ky,
      category: r.section[language],
      symbol: r.unit.symbol,
      usageType: r.usageType,
      trackingMode: r.trackingMode,
    }));
}

function invalidRow(r: Input, work: boolean): Review["state"] | undefined {
  if (
    !r.label ||
    !r.category ||
    !r.symbol ||
    (work && !r.labelKy) ||
    !normalizeLabel(r.label) ||
    (r.labelKy && !normalizeLabel(r.labelKy))
  )
    return "REQUIRED";
  if (
    r.label.length > (work ? 180 : 160) ||
    r.labelKy.length > (work ? 180 : 160) ||
    r.code.length > (work ? 48 : 100) ||
    r.symbol.length > 32 ||
    r.category.length > 100
  )
    return "LENGTH";
  if (
    [r.label, r.labelKy, r.category, r.symbol, r.code].some((s) =>
      /[\p{Cc}]/u.test(s),
    )
  )
    return "REQUIRED";
  if (
    work
      ? r.usageType || r.trackingMode
      : !r.usageType ||
        !r.trackingMode ||
        r.usageType === "INVALID" ||
        r.trackingMode === "INVALID"
  )
    return "BASIS";
  const official = work
    ? workCodes.get(key(r.code))
    : catalogCodes.get(key(r.code));
  // A workbook cannot assign a library identity to unrelated content.
  if (official) {
    const basis = unitNames.get(symbolKey(r.symbol)) ?? symbolKey(r.symbol);
    const ru = "names" in official ? official.names.ru : official.label;
    const ky = "names" in official ? official.names.ky : official.labelKy;
    const unit = "names" in official ? official.unit : units[official.unit];
    if (
      r.code !== official.code ||
      normalizeLabel(ru) !== normalizeLabel(r.label) ||
      (r.labelKy && normalizeLabel(ky) !== normalizeLabel(r.labelKy)) ||
      basis !== symbolKey(unit.symbol) ||
      ("names" in official &&
        (official.trackingMode !== r.trackingMode ||
          official.usageType !== r.usageType))
    )
      return "RESERVED";
  }
  return;
}

export function planFill(data: Request, existing: Existing) {
  const { source, language } = data;
  const work = data.target.kind === "WORKS";
  if (
    source.kind === "SECTIONS" &&
    source.edition !== (work ? workTemplates.edition : edition)
  )
    return;
  const input =
    source.kind === "EXCEL"
      ? source.rows
      : fromSections(source, work, language);
  if (!input) return;
  const skip = new Set(data.skip);
  const numbers = new Set(input.map((r) => r.line));
  if (
    numbers.size !== input.length ||
    skip.size !== data.skip.length ||
    data.skip.some((n) => !numbers.has(n))
  )
    return;
  const codes = new Map<string, Existing["entries"][number]>();
  const names = new Map<string, Existing["entries"][number]>();
  for (const entry of existing.entries) {
    if (entry.code) codes.set(key(entry.code), entry);
    const template = !work && entry.code ? byCode.get(entry.code) : undefined;
    const standard =
      work && entry.code ? workCodes.get(key(entry.code)) : undefined;
    for (const name of [
      entry.label,
      entry.labelKy,
      entry.original,
      template?.names.ru,
      template?.names.ky,
      standard?.label,
      standard?.labelKy,
    ]) {
      if (name) names.set(normalizeLabel(name), entry);
    }
  }
  const unitIndex = new Map<string, Unit[]>();
  for (const unit of existing.units) {
    const k = symbolKey(unit.symbol);
    unitIndex.set(k, [...(unitIndex.get(k) ?? []), unit]);
  }
  const categories = new Map<string, Choice | null>();
  for (const category of existing.categories) {
    const k = key(category.name);
    categories.set(k, categories.has(k) ? null : category);
  }
  const chosenNames = new Map<string, number>(),
    chosenCodes = new Map<string, number>();
  const newUnits = new Set<string>(),
    newCategories = new Set<string>();
  const additions: Addition[] = [];
  const identities: unknown[] = [];
  const rows: Review[] = input.map((r) => {
    const row: Review = {
      ...r,
      code:
        r.code ||
        "EX-" +
          fingerprint([data.target.kind, normalizeLabel(r.label)]).slice(0, 32),
      state: "NEW",
      match: null,
      scale: null,
    };
    function reject(
      state: Review["state"],
      match: string | null = null,
    ): Review {
      return { ...row, state, match };
    }
    if (skip.has(r.line)) return reject("SKIP");
    const code = key(row.code);
    const prior = codes.get(code);
    if (prior) {
      identities.push([prior.id, prior.version]);
      return reject(prior.active ? "EXISTS" : "INACTIVE", prior.label);
    }
    const problem = invalidRow(r, work);
    if (problem) return reject(problem);
    const aliases = [r.label, r.labelKy].filter(Boolean).map(normalizeLabel);
    for (const alias of aliases) {
      const own = names.get(alias);
      if (own) {
        identities.push([own.id, own.version]);
        return reject(own.active ? "NAME" : "INACTIVE", own.label);
      }
    }
    const same =
      chosenCodes.get(code) ??
      aliases.map((k) => chosenNames.get(k)).find((n) => n !== undefined);
    if (same !== undefined) return reject("DUPLICATE", String(same));
    const unit = unitChoice(r.symbol, unitIndex, work);
    if (!unit) return reject("UNIT");
    let categoryId: string | null = null;
    if (!work) {
      const section = byCode.get(r.code)?.section;
      const keys =
        section &&
        [section.ru, section.ky].some((s) => key(s) === key(r.category))
          ? [key(section.ru), key(section.ky)]
          : [key(r.category)];
      const matches = new Set(
        keys.map((k) => categories.get(k)).filter((c) => c !== undefined),
      );
      if (matches.has(null) || matches.size > 1) return reject("CATEGORY");
      const found = [...matches][0];
      const category = found ?? { id: null, name: r.category };
      categoryId = category.id;
      row.category = category.name;
      for (const k of keys) categories.set(k, category);
      if (!category.id) newCategories.add(category.name);
    }
    row.symbol = unit.symbol;
    row.scale = unit.scale;
    if (!unit.id) newUnits.add(unit.symbol);
    chosenCodes.set(code, r.line);
    for (const name of aliases) chosenNames.set(name, r.line);
    additions.push({ row, unitId: unit.id, categoryId });
    identities.push([unit.id, categoryId]);
    return row;
  });
  const totals = {
    added: additions.length,
    skipped: rows.length - additions.length,
    units: newUnits.size,
    categories: newCategories.size,
  };
  const digest = fingerprint([data, rows, identities]);
  return { preview: { ...totals, digest, rows }, additions, totals };
}
