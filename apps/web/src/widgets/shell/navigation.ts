import type { Key } from "@build-control/i18n/messages";

export type ShellRole = "DIR" | "ENG" | "BRG" | "WH";
export type Section = Exclude<Key<"navigation">, ShellRole>;

// BUS-05 §14. Presentation only. A menu never grants access to a resource.
const sections = {
  DIR: [
    "home",
    "projects",
    "teams",
    "exceptions",
    "warehouses",
    "reports",
    "settings",
    "audit",
  ],
  ENG: [
    "home",
    "projects",
    "work",
    "acceptance",
    "defects",
    "materials",
    "teams",
    "reports",
    "powers",
  ],
  BRG: [
    "home",
    "tasks",
    "submissions",
    "materials",
    "tools",
    "results",
    "notifications",
    "profile",
  ],
  WH: [
    "home",
    "catalog",
    "stock",
    "receipts",
    "requests",
    "issue",
    "transfers",
    "quarantine",
    "equipment",
    "inventory",
    "reports",
  ],
} as const satisfies Record<ShellRole, readonly Section[]>;

export function isShellRole(value: unknown): value is ShellRole {
  return typeof value === "string" && Object.hasOwn(sections, value);
}

// Resolve only entries granted by the server, in the role's canonical order.
export function visibleNavigation(role: unknown, allowed: ReadonlySet<string>) {
  if (!isShellRole(role)) return [];
  const entries: readonly Section[] = sections[role];
  const base = "/" + role.toLowerCase();
  return entries
    .filter((key) => allowed.has(key))
    .map((key) => ({
      key,
      href: key === "home" ? base : base + "/" + key,
    }));
}
