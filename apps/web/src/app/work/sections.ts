import {
  workHref,
  workViews,
  type WorkView,
} from "../../widgets/shell/work-routes";
import { workLabels, type Language } from "./labels";

const sections = {
  DIR: ["work", "teams"],
  ENG: ["sites", "jobs", "crews", "acceptance", "defects"],
  BRG: ["mine", "submissions", "results"],
  WH: [],
} as const satisfies Record<string, readonly WorkView[]>;
export function workSections(
  role: keyof typeof sections,
  tenant: string,
  language: Language,
) {
  const entries = sections[role].map((view) => ({
    key: workViews[view].section,
    href: workHref(tenant, view),
    label: workLabels[language][view],
  }));
  return role === "ENG"
    ? [
        ...entries,
        {
          key: "powers" as const,
          href: profileHref(role, tenant),
          label: powersTitle[language],
        },
      ]
    : entries;
}
export const powersTitle = {
  ru: "Мои полномочия",
  ky: "Менин ыйгарым укуктарым",
};
export const profileHref = (role: string | undefined, tenant: string) =>
  role === "ENG"
    ? "/powers?tenant=" + encodeURIComponent(tenant)
    : accountHref(role, tenant);

export const accountHref = (role: string | undefined, tenant: string) =>
  tenant && (role === "BRG" || role === "WH")
    ? "/profile?tenant=" + encodeURIComponent(tenant) + "&role=" + role
    : "/login";
