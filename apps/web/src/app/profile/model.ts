import type { ThemePreference } from "@build-control/ui/theme";
import type { ShellLabels } from "../../widgets/shell/shell";
import {
  supplyHref,
  supplyTitle,
  type SupplyView,
} from "../../widgets/shell/supply-routes";
import { workHref } from "../../widgets/shell/work-routes";
import { workLabels, type Language } from "../work/labels";
import { stamp } from "../local-stamp";
import type { access } from "../login/auth-request";
import { labels } from "./labels";
import type { Draft } from "./drafts";

type Result = Awaited<ReturnType<typeof access.delivery>>;
export type Profile = Extract<
  Extract<Result, { ok: true }>["data"],
  { action: "PROFILE" }
>;
export type Task = Profile["home"]["tasks"][number];
export type Item = Profile["home"]["supply"][number];
export type Role = Profile["home"]["role"];
export type View =
  | "quick"
  | "overview"
  | "work"
  | "settings"
  | "security"
  | "data"
  | "correct"
  | "crews"
  | "projects"
  | "contact"
  | "identity"
  | "foreman"
  | "storekeeper"
  | "director"
  | "role"
  | "events"
  | "powers"
  | "rule"
  | "visibility"
  | "documents"
  | "custody"
  | "requests"
  | "shift"
  | "handover"
  | "display"
  | "language"
  | "date"
  | "notifications"
  | "device"
  | "connection"
  | "help"
  | "drafts"
  | "draft"
  | "delete"
  | "password"
  | "forgot"
  | "lost"
  | "logout"
  | "all"
  | "resource"
  | "project"
  | "change"
  | "types";
export type Place = { view: View; id?: string };
export type Props = {
  language: Language;
  shell: ShellLabels;
  initial: ThemePreference;
  theme: Record<ThemePreference, string>;
  strings: Record<
    | "showPassword"
    | "hidePassword"
    | "changePassword"
    | "currentPassword"
    | "newPassword"
    | "confirmPassword"
    | "passwordChangeNotice"
    | "passwordChanged"
    | "invalidCurrent"
    | "limited"
    | "passwordMismatch"
    | "languageError",
    string
  >;
};
export type ResultState =
  | "logoutOk"
  | "allOk"
  | "passwordChanged"
  | "unknown"
  | "different"
  | "expired"
  | "denied";
export type Actions = {
  go: (view: View, id?: string) => void;
  back: () => void;
  refresh: () => void;
  finish: (result: ResultState) => void;
  lock: (value: boolean) => void;
  changeTheme: (theme: ThemePreference) => void;
  deleted: () => void;
};
export const taskLink = (tenant: string, t: Task) =>
  "/brigades?tenant=" +
  encodeURIComponent(tenant) +
  "&crew=" +
  encodeURIComponent(t.crewId) +
  "#task-" +
  encodeURIComponent(t.id);
export function model(
  props: Props,
  profile: Profile,
  place: Place,
  actions: Actions,
  drafts: Draft[] | null,
  preference: ThemePreference,
) {
  const { language } = props,
    l = labels[language],
    w = workLabels[language];
  const {
    tenantId: tenant,
    home: { role, resources, tasks, supply, asOf },
  } = profile;
  const wh = role === "WH",
    roleName = wh ? l.wh : l.brg;
  const suffix = "?tenant=" + encodeURIComponent(tenant) + "&role=" + role;
  const sites = new Map<string, string>();
  for (const r of [
    ...resources,
    ...tasks,
    ...supply,
    ...(profile.warehouseEvents ?? []),
  ])
    if (r.projectId && r.project) sites.set(r.projectId, r.project);
  const totals = new Map(profile.assignments.map((a) => [a.id, a]));
  const stock = (view: SupplyView) => supplyHref(tenant, view);
  const supplyLink = (item: Item) =>
    !wh
      ? stock("supplies") +
        (item.kind === "TRANSIT" || item.kind === "RECEIVE"
          ? "#deliveries"
          : "#orders")
      : item.kind === "RECEIVE"
        ? stock("transfers") + "#moves"
        : item.kind === "ISSUE"
          ? stock("reserve") + "#requests"
          : item.kind === "TRANSIT"
            ? stock("issue") + "#transit"
            : stock("quarantine");
  const assigned =
    resources.length === 1 && resources[0]
      ? resources[0].name
      : resources.length
        ? (wh ? l.assigned : l.crews) + " · " + resources.length
        : wh
          ? l.noStock
          : l.noCrew;
  const since = stamp(asOf, language);
  return {
    ...props,
    ...actions,
    place,
    profile,
    l,
    w,
    wh,
    role,
    roleName,
    assigned,
    resources,
    tasks,
    supply,
    sites,
    totals,
    tenant,
    drafts,
    preference,
    since,
    inbox: "/inbox" + suffix,
    home: "/home" + suffix,
    reports: "/reports" + suffix,
    stock,
    supplyLink,
    caption: (view: SupplyView) => supplyTitle(language, view),
    work: (view: "mine" | "results" | "submissions") => workHref(tenant, view),
    accepted: tasks.filter((t) => t.completed).length,
    names: [...sites.values()].slice(0, 2).join(" · ") || l.noSite,
    unread: l.unread + " · " + profile.unread,
    draftLabel: drafts
      ? drafts.length
        ? w.drafts + " · " + drafts.length
        : w.workDrafts
      : l.draftUnavailable,
  };
}
export type Context = ReturnType<typeof model>;
