import type { ShellRole, Section } from "./navigation";
export const supplyViews = {
  warehouse: { role: "DIR", section: "warehouses" },
  materials: { role: "ENG", section: "materials" },
  expense: { role: "ENG", section: "materials" },
  supplies: { role: "BRG", section: "materials" },
  stock: { role: "WH", section: "stock" },
  catalog: { role: "WH", section: "catalog" },
  receipts: { role: "WH", section: "receipts" },
  reserve: { role: "WH", section: "requests" },
  issue: { role: "WH", section: "issue" },
} as const satisfies Record<string, { role: ShellRole; section: Section }>;
export type SupplyView = keyof typeof supplyViews;
export function isSupplyView(value: unknown): value is SupplyView {
  return typeof value === "string" && Object.hasOwn(supplyViews, value);
}
export const supplyHref = (tenant: string, view: SupplyView) =>
  "/storage?" +
  (tenant ? "tenant=" + encodeURIComponent(tenant) + "&" : "") +
  "view=" +
  view;
const captions = {
  ru: {
    warehouse: "Склад",
    materials: "Материалы",
    supplies: "Материалы",
    expense: "Расход",
    stock: "Остатки",
    catalog: "Каталог",
    receipts: "Поступления",
    reserve: "Заявки и резерв",
    issue: "Выдача и приём",
  },
  ky: {
    warehouse: "Кампа",
    materials: "Материалдар",
    supplies: "Материалдар",
    expense: "Чыгым",
    stock: "Калдыктар",
    catalog: "Каталог",
    receipts: "Кириштер",
    reserve: "Өтүнмөлөр жана резерв",
    issue: "Берүү жана кабыл алуу",
  },
} satisfies Record<"ru" | "ky", Record<SupplyView, string>>;
export const supplyTitle = (
  language: keyof typeof captions,
  view: SupplyView,
) => captions[language][view];
export function supplySections(
  role: ShellRole,
  tenant: string,
  language: keyof typeof captions,
) {
  return Object.keys(supplyViews)
    .filter(isSupplyView)
    .filter((view) => view !== "expense" && supplyViews[view].role === role)
    .map((view) => ({
      key: supplyViews[view].section,
      href: supplyHref(tenant, view),
      label: supplyTitle(language, view),
    }));
}
