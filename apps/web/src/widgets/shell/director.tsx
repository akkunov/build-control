import { Icon } from "@build-control/ui";
import {
  icon_bell,
  icon_chart_column,
  icon_building_2,
  icon_panel_left,
  icon_layout_dashboard,
  icon_clipboard_list,
  icon_users,
  icon_warehouse,
  icon_settings,
  icon_history,
} from "@build-control/ui/icons";
import type { ShellLabels } from "./shell";
import d from "./director.module.css";

const copy = {
  ru: {
    subtitle: "Управление строительством",
    section: "РАБОЧЕЕ ПРОСТРАНСТВО",
    home: "Главная",
    work: "Работы",
    teams: "Бригады",
    approval: "Согласования",
    warehouse: "Склад",
    reports: "Отчёты",
    audit: "Аудит",
    collapse: "Свернуть",
    search: "Поиск объекта...",
    bell: "Уведомления",
    pending: "Раздел пока недоступен",
  },
  ky: {
    subtitle: "Курулушту башкаруу",
    section: "ИШ МЕЙКИНДИГИ",
    home: "Башкы бет",
    work: "Иштер",
    teams: "Бригадалар",
    approval: "Макулдашуулар",
    warehouse: "Кампа",
    reports: "Отчёттор",
    audit: "Аудит",
    collapse: "Жыйноо",
    search: "Объектти издөө...",
    bell: "Билдирмелер",
    pending: "Бөлүм азырынча жеткиликсиз",
  },
};
export function warehouseEntry(language: keyof typeof copy) {
  return {
    key: "warehouses",
    label: copy[language].warehouse,
    href: "/catalog",
  } as const;
}
export type DirectorConfig = {
  language: keyof typeof copy;
  nav: { DIR: string; projects: string; settings: string; account: string };
};
export function DirectorNavigation({
  config,
  active,
  labels,
  collapsed,
  toggle,
  id,
}: {
  config: DirectorConfig;
  active: string;
  labels: ShellLabels;
  collapsed: boolean;
  toggle: () => void;
  id: string;
}) {
  const { language, nav } = config,
    l = copy[language];
  const rows = [
    ["home", l.home, icon_layout_dashboard, null],
    ["projects", nav.projects, icon_building_2, "/projects"],
    ["work", l.work, icon_clipboard_list, null],
    ["teams", l.teams, icon_users, "/brigades"],
    ["exceptions", l.approval, null, "/requests"],
    ["warehouses", l.warehouse, icon_warehouse, warehouseEntry(language).href],
    ["reports", l.reports, icon_chart_column, "/reports"],
    ["settings", nav.settings, icon_settings, "/access"],
    ["audit", l.audit, icon_history, "/access?view=history"],
  ] as const;
  const avatar = (
    <span aria-hidden="true" className={d.avatar}>
      {nav.DIR.slice(0, 1)}
    </span>
  );
  const controls = {
    "aria-label": collapsed ? labels.expand : labels.collapse,
    "aria-expanded": !collapsed,
    "aria-controls": id,
    onClick: toggle,
  };
  return (
    <>
      <aside className={d.side} data-mini={collapsed}>
        <div className={d.brand}>
          <span className={d.mark}>
            <Icon icon={icon_building_2} size={24} decorative />
          </span>
          <div>
            <strong>{labels.brand}</strong>
            <small>{l.subtitle}</small>
          </div>
        </div>
        <nav id={id} aria-label={labels.navigation}>
          <small>{l.section}</small>
          {rows.map(([key, label, icon, href]) => {
            const content = (
              <>
                {icon ? (
                  <Icon icon={icon} size={20} decorative />
                ) : (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {key === "exceptions" ? (
                      <>
                        <circle cx="12" cy="12" r="10" />
                        <path d="m9 12 2 2 4-4" />
                      </>
                    ) : (
                      <path d="M4 18v3m4-5v5m4-7v7m4-9v9m4-13v13M2 13l7-7 4 4 9-9" />
                    )}
                  </svg>
                )}
                <span>{label}</span>
              </>
            );
            return href ? (
              <a
                className={d.row}
                key={key}
                href={href}
                aria-label={label}
                title={label}
                aria-current={active === key ? "page" : undefined}
              >
                {content}
              </a>
            ) : (
              <span
                className={d.row}
                key={key}
                role="link"
                aria-disabled="true"
                aria-label={label + " · " + l.pending}
                title={label + " · " + l.pending}
              >
                {content}
              </span>
            );
          })}
          <a className={d.account} href="/login">
            {avatar}
            <div>
              <strong>{nav.DIR}</strong>
              <small>{labels.brand}</small>
            </div>
            <span className={d.accountLabel}>{nav.account}</span>
          </a>
        </nav>
        <button className={d.row} {...controls}>
          <Icon icon={icon_panel_left} size={20} decorative />
          <span>{l.collapse}</span>
        </button>
      </aside>
      <header className={d.header}>
        <button className={d.control} {...controls}>
          <Icon icon={icon_panel_left} size={20} decorative />
        </button>
        <form role="search" action="/projects" className={d.search}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="search"
            required
            name="q"
            maxLength={160}
            aria-label={l.search}
            placeholder={l.search}
          />
        </form>
        <span>{nav.DIR}</span>
        <button
          className={d.control}
          disabled
          title={l.pending}
          aria-label={l.bell + " · " + l.pending}
        >
          <Icon icon={icon_bell} size={20} decorative />
        </button>
        <a href="/login" aria-label={nav.account}>
          {avatar}
        </a>
      </header>
    </>
  );
}
