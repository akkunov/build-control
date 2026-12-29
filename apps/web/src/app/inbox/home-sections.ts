import type { Section, ShellRole } from "../../widgets/shell/navigation";

type Destination = {
  key: Section;
  path: "reports" | "inbox";
  label: "reports" | "notice";
};
const reports = { key: "reports", path: "reports", label: "reports" } as const;
const notices = {
  key: "notifications",
  path: "inbox",
  label: "notice",
} as const;

export const operationalSections = {
  ENG: [notices, reports],
  BRG: [notices, reports],
  WH: [notices, reports],
} as const satisfies Record<Exclude<ShellRole, "DIR">, readonly Destination[]>;
