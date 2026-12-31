import type { access } from "../login/auth-request";
import type { InboxPage } from "../inbox/inbox";
import { displayDate } from "../date-field";
import { workLabels, join, matches, type Language } from "../work/labels";
import { flagged } from "./measures";
import { copy, type Labels } from "./labels";
export { amount, metric, positive, flagged, splitStock } from "./measures";
export type Query = Parameters<typeof access.queryReports>[0];
export type Page = Extract<
  Awaited<ReturnType<typeof access.queryReports>>,
  { ok: true }
>["data"];
export type Role = NonNullable<Query["viewRole"]>;
export type Row = Page["rows"][number];
export type Metric = Row["measures"][number]["key"];
export type Code = Query["report"];
export type Format = NonNullable<Query["export"]>;
export const codes = ["R01", "R02", "R03", "R04", "R05", "R06"] as const;
export const movements = [
  "OPENING",
  "RECEIPT",
  "ISSUE",
  "RETURN",
  "TRANSFER",
  "TRANSIT",
  "CONSUMPTION",
  "DISPOSAL",
  "CORRECTION",
  "HOLD",
  "RELEASE",
] as const;
export type Overview = Pick<InboxPage, "items"> & {
  home: NonNullable<InboxPage["home"]>;
};
export type Result = { page: Page; query: Query };
export type Help = "read" | "scope" | "formats" | "map" | "none" | "calc";
export type View = "index" | "result" | "filters" | "detail" | "export" | Help;
export const period = (code: Code) => ["R03", "R04", "R05"].includes(code);
export function label(l: Labels, key: string) {
  const value = Object.entries(l).find(([name]) => name === key)?.[1];
  return typeof value === "string" ? value : key;
}
export function overviewTime(iso: string, language: Language) {
  const parts = new Intl.DateTimeFormat(language === "ru" ? "ru-KG" : "ky-KG", {
    timeZone: "Asia/Bishkek",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const { day, month, year, hour, minute } = Object.fromEntries(
    parts.map((x) => [x.type, x.value]),
  );
  return [day, month, year].join(".") + " · " + [hour, minute].join(":");
}
export function stamp(iso: string, language: Language, year = false) {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-KG" : "ky-KG", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bishkek",
    ...(year ? { year: "numeric" } : { hour: "2-digit", minute: "2-digit" }),
  })
    .format(new Date(iso))
    .replace(/ в (\d\d:\d\d)$/, ", $1")
    .replace(/ г\.$/, "");
}
export function info({ page, query }: Result, language: Language) {
  const l = copy[language],
    w = workLabels[language],
    code = page.report;
  const locations = new Map(page.locations.map((x) => [x.id, x]));
  const projects = new Map<string, string>(),
    warehouses = new Map<string, string>();
  for (const x of page.locations) {
    if (x.projectId && x.project) projects.set(x.projectId, x.project);
    warehouses.set(x.warehouseId, x.warehouse);
  }
  const area =
    join(
      query.projectId && projects.get(query.projectId),
      query.warehouseId && warehouses.get(query.warehouseId),
      query.locationId && locations.get(query.locationId)?.name,
    ) ||
    (warehouses.size === 1 ? page.locations[0]?.warehouse : undefined) ||
    l.anyPlace;
  const range = join(
    query.from && l.from + " " + displayDate(query.from),
    query.through &&
      [
        query.throughTime ? l.cutoff : l.through,
        displayDate(query.through),
        query.throughTime,
      ]
        .filter(Boolean)
        .join(" "),
  );
  const filters = join(
    range,
    query.materialId &&
      page.materials.find((x) => x.id === query.materialId)?.name,
    query.movement && l[query.movement],
  );
  return {
    page,
    query,
    code,
    l,
    w,
    locations,
    projects,
    warehouses,
    area,
    range,
    filters,
    language,
    dir: query.viewRole === "DIR",
    title: join(code, l[code]),
    subtitle: join(
      code,
      query.throughTime ? page.localTime : stamp(page.asOf, language),
      l.time,
    ),
    text: (key: string) => label(l, key),
  };
}
export type Model = ReturnType<typeof info>;
export type ListState = {
  search: string;
  quick: boolean;
  offset: number;
  expanded: boolean;
};
export const initial: ListState = {
  search: "",
  quick: false,
  offset: 0,
  expanded: false,
};
export function matchingRows(m: Model, { search, quick }: ListState) {
  if (!search.trim() && !quick) return m.page.rows;
  return m.page.rows.filter((r) => {
    const x = m.locations.get(r.locationId);
    return (
      (!quick || flagged(r, m.code, m.dir)) &&
      (!search ||
        matches(
          search,
          r.material,
          r.asset,
          r.description,
          r.holder,
          x?.warehouse,
          x?.brigade,
          x?.name,
          x?.project,
          m.text(r.status),
          ...r.documents.map((d) => d.ref),
        ))
    );
  });
}
// Use the full ordered selection across pages. Search text never leaves the tab.
export function selectedResult(
  result: Result,
  state: ListState,
  language: Language,
): Result {
  if (result.query.viewRole !== "WH") return result;
  const { page, query } = result;
  const rows = matchingRows(info(result, language), state);
  const visible = new Set(rows);
  const selection =
    rows.length === page.rows.length
      ? undefined
      : page.rows.flatMap((row, index) => (visible.has(row) ? [index] : []));
  return {
    query: { ...query, snapshot: page.snapshot, selection },
    page: { ...page, rows },
  };
}
export type Actions = {
  run: (q: Query) => void;
  open: (code?: Code) => void;
  show: (view: View) => void;
  back: () => void;
  select: (row: Row) => void;
};
