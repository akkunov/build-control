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
  return sections[role].map((view) => ({
    key: workViews[view].section,
    href: workHref(tenant, view),
    label: workLabels[language][view],
  }));
}
