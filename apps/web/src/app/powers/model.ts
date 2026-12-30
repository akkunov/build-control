import {
  matrix,
  powerDocument,
  type PowersRequest,
  type PowersResponse,
} from "@build-control/contracts/access";
import { businessTimeZone, localeByLanguage } from "@build-control/i18n/locale";
import { formatInputDate } from "@build-control/i18n/formatters";
import { workHref } from "../../widgets/shell/work-routes";
import { supplyHref } from "../../widgets/shell/supply-routes";
import type { copy } from "./labels";

export type Action = Exclude<keyof typeof matrix, "finance">;
export const groups = {
  site: ["manageOrganization", "approveStructure", "planWork", "closeProject"],
  teams: ["assignCrews", "allocateCrew", "additionalVolume"],
  reviews: ["acceptWork", "submitWork", "manageDefects", "resubmitWork"],
  stock: [
    "materialRequest",
    "individualNorms",
    "createWarehouse",
    "materialCatalog",
    "warehouseIssue",
    "confirmReceipt",
    "transfer",
    "crossProject",
    "reassignReservation",
    "registerEquipment",
    "extendReturn",
    "checkFitness",
    "startInventory",
    "confirmInventory",
  ],
  usage: ["confirmUsage", "reportUsage", "reviewVariance"],
  decisions: ["approveDemand", "approveException", "auditExport"],
  disputes: [
    "reportLoss",
    "adjustDiscrepancy",
    "writeOffOwnLoss",
    "quarantine",
    "deletePosted",
  ],
} as const satisfies Record<string, readonly Action[]>;
export type Group = keyof typeof groups;
export const groupNames = Object.keys(groups).filter((g): g is Group =>
  Object.hasOwn(groups, g),
);
export const helpKeys = [
  "approvals",
  "limits",
  "why",
  "contacts",
  "who",
  "historyHelp",
  "myAccount",
] as const;
type Help = (typeof helpKeys)[number];
export type Project = PowersResponse["projects"][number];
export type Rule = PowersResponse["rules"][number];
export type Doc = PowersResponse["documents"][number];
export type View = {
  screen:
    | "projects"
    | "actions"
    | "history"
    | "site"
    | "check"
    | "action"
    | "help"
    | "allSites";
  projectId?: string | undefined;
  group?: Group | undefined;
  action?: Action | undefined;
  help?: Help;
  kind?: PowersRequest["kind"];
  before?: PowersRequest["before"];
  after?: string | undefined;
  documentId?: string | undefined;
};
export type Context = {
  l: ReturnType<typeof copy>;
  language: "ru" | "ky";
  data: PowersResponse;
  tenant: string;
  name: string;
  view: View;
  go: (view: View) => void;
  back: () => void;
  refresh: () => void;
};
export function request(v: View, tenantId: string): PowersRequest {
  const document = powerDocument.options.find((key) => v.action === key);
  return {
    tenantId,
    projectId: v.projectId,
    history: v.screen === "history",
    kind: v.kind,
    before: v.before,
    document: v.projectId ? document : undefined,
    documentId: v.documentId,
    after: v.after,
  };
}
export function stamp(
  value: string,
  language: Context["language"],
  part: "date" | "time" | "both" = "both",
) {
  const instant = new Date(value);
  // Chromium may lack ky-KG calendar data. Convert to the Bishkek day
  // before using the same localized calendar fallback as the work overview.
  const timeZone = businessTimeZone;
  const time = new Intl.DateTimeFormat(
    [localeByLanguage[language], localeByLanguage.ru],
    {
      timeZone,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(instant);
  if (part === "time") return time;
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
  const date = formatInputDate(language, new Date(day + "T00:00:00Z"));
  return part === "date" ? date : date + " · " + time;
}
export function period(rule: Rule, time: string) {
  const start = Math.max(
    Date.parse(rule.from),
    Date.parse(rule.limit?.periodStart ?? rule.from),
  );
  const end = Math.min(
    Date.parse(rule.until),
    Date.parse(rule.limit?.periodEnd ?? rule.until),
  );
  return start >= end
    ? "noOverlap"
    : Date.parse(time) < start
      ? "later"
      : Date.parse(time) >= end
        ? "expired"
        : "live";
}
export function restriction(
  a: Action,
  p: Project | undefined,
  d: PowersResponse,
) {
  if (!p) return;
  if (
    p.additional &&
    ["acceptWork", "confirmUsage", "additionalVolume"].includes(a)
  )
    return "mustLead";
  if (a === "acceptWork" && p.acceptDenied) return "noInspect";
  if (
    d.rules.some(
      (r) =>
        r.action === a &&
        r.subject === "scope" &&
        r.effect === "deny" &&
        period(r, d.at) === "live",
    )
  )
    return "prohibited";
}
export const levels = [
  "ordinary",
  "conditional",
  "readOnly",
  "otherPerson",
] as const;
export function level(a: Action, p: Project | undefined, d: PowersResponse) {
  if (restriction(a, p, d) || matrix[a][1] === "denied") return "otherPerson";
  if (
    ["approveDemand", "acceptWork", "confirmUsage", "manageDefects"].includes(a)
  )
    return "conditional";
  const cell = matrix[a][1];
  if (cell === "execute") return "ordinary";
  if (cell === "policy" || cell === "requestPolicy" || cell === "recipient")
    return "conditional";
  return "readOnly";
}

export function target(t: string, p: string, a: Action, doc?: Doc) {
  const filter = doc ? "&document=" + doc.id : "";
  const inbox = "/inbox?tenant=" + t + "&role=ENG";
  switch (a) {
    case "acceptWork":
    case "submitWork":
    case "resubmitWork":
      return workHref(t, "acceptance") + (doc ? "#inspect-" + doc.id : "");
    case "manageDefects":
      return workHref(t, "defects");
    case "assignCrews":
    case "additionalVolume":
      return "/brigades?tenant=" + t + "&project=" + p;
    case "confirmUsage":
    case "reportUsage":
    case "reviewVariance":
      return (
        supplyHref(t, "expense") +
        filter +
        (doc?.status === "CLARIFY" ? "#clarify" : "#verify")
      );
    case "approveDemand":
    case "materialRequest":
      return supplyHref(t, "materials") + filter + "#requests";
    case "closeProject":
    case "approveException":
      return inbox;
    case "transfer":
    case "extendReturn":
    case "crossProject":
      return supplyHref(t, "materials") + filter + "#movements";
    case "auditExport":
      return "/reports?tenant=" + t + "&role=ENG";
    case "manageOrganization":
      return "/login";
    case "planWork":
    case "approveStructure":
      return workHref(t, "sites");
    case "deletePosted":
    case "writeOffOwnLoss":
      return;
    default:
      return supplyHref(t, "materials");
  }
}
