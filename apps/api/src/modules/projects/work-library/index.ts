import { site } from "./site.js";
import { structure } from "./structure.js";
import { envelope } from "./envelope.js";
import { finishes } from "./finishes.js";
import { systems } from "./systems.js";
import { outside } from "./outside.js";

export const edition = "2027.01";
export const groups = [
  ...site,
  ...structure,
  ...envelope,
  ...finishes,
  ...systems,
  ...outside,
];

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replaceAll("ё", "е").trim();
}

// The published code identifies the work even after a company renames it.
export const works = groups.flatMap((group) =>
  group.rows.map(([code, unit, label, labelKy]) => ({
    code,
    unit,
    label,
    labelKy,
    group,
    search: normalize([code, label, labelKy, group.ru, group.ky].join(" ")),
  })),
);
export const byCode = new Map(works.map((work) => [work.code, work]));

export function filterWorks({
  search,
  category,
}: {
  search?: string | undefined;
  category?: string | undefined;
}) {
  const words = normalize(search ?? "").split(/\s+/u);
  return works.filter(
    (row) =>
      (!category || row.group.code === category) &&
      words.every((word) => row.search.includes(word)),
  );
}
