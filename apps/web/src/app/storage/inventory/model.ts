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
