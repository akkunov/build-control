import type { Section, ShellRole } from "../../widgets/shell/navigation";

type Destination = {
  key: Section;
  path: "storage" | "reports" | "inbox";
  label: "supplies" | "stock" | "reports" | "notice";
};
const reports = { key: "reports", path: "reports", label: "reports" } as const;
const notices = {
  key: "notifications",
  path: "inbox",
  label: "notice",
} as const;

export const operationalSections = {
  ENG: [notices, reports],
  BRG: [
    { key: "materials", path: "storage", label: "supplies" },
    notices,
    reports,
  ],
  WH: [{ key: "stock", path: "storage", label: "stock" }, notices, reports],
} as const satisfies Record<Exclude<ShellRole, "DIR">, readonly Destination[]>;
