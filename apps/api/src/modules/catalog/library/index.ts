import { units, type Section } from "./model.js";
import { catalogSearchKey } from "@build-control/contracts/catalog";
import { metals } from "./metals.js";
import { structure } from "./structure.js";
import { plumbing } from "./plumbing.js";
import { air } from "./air.js";
import { electrical } from "./electrical.js";
import { envelope } from "./envelope.js";
import { finishing } from "./finishing.js";
import { building } from "./building.js";
import { fittings } from "./fittings.js";
import { fasteners } from "./fasteners.js";
import { consumables } from "./consumables.js";
import { hand } from "./hand.js";
import { equipment } from "./equipment.js";
import { workMaterials } from "./work-materials.js";

export const edition = "2027.01.2";
export const sections: readonly Section[] = [
  ...metals,
  ...structure,
  ...plumbing,
  ...air,
  ...electrical,
  ...envelope,
  ...finishing,
  ...building,
  ...fittings,
  ...fasteners,
  ...consumables,
  ...hand,
  ...equipment,
  ...workMaterials,
];

export function normalizeLabel(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/(\d)\s*[xх×]\s*(?=\d)/gu, "$1×")
    .replace(/(\d),(?=\d)/gu, "$1.")
    .replaceAll("ø", "")
    .replace(/\s+/gu, " ")
    .trim();
}

function expand(section: Section) {
  const equipment = section.kind === "EQUIPMENT";
  const trackingMode =
    equipment && !["formwork", "site-tools"].includes(section.code)
      ? "INDIVIDUAL"
      : "QUANTITY";
  const usageType = equipment ? "RETURNABLE" : "CONSUMABLE";
  return section.items.flatMap(([family, unit, ru, ky, specs]) =>
    (specs?.split(" ") ?? [""]).map((spec) => {
      const code = [section.code, family, spec].filter(Boolean).join(".");
      const names = { ru: ru.replace("#", spec), ky: ky.replace("#", spec) };
      const match = catalogSearchKey(
        [names.ru, names.ky, section.ru, section.ky, code].join(" "),
      );
      return {
        code,
        section,
        unit: units[unit],
        names,
        match,
        trackingMode,
        usageType,
      } as const;
    }),
  );
}

// Each explicit designation is its own durable identifier, independent of language
// and row order. Keep previous codes reserved when retiring a designation.
export const items = sections.flatMap(expand);
export const byCode = new Map(items.map((item) => [item.code, item]));
if (byCode.size !== items.length)
  throw new Error("Duplicate catalog library code");

export function filterLibrary(input: {
  kind?: Section["kind"] | undefined;
  category?: string | undefined;
  query?: string | undefined;
}) {
  const words = catalogSearchKey(input.query ?? "")
    .split(/\s+/u)
    .filter(Boolean);
  return items.filter(
    (row) =>
      (!input.kind || input.kind === row.section.kind) &&
      (!input.category || input.category === row.section.code) &&
      words.every((word) => row.match.includes(word)),
  );
}
