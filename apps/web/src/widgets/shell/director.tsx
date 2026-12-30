import Form from "next/form";
import { supplyHref } from "./supply-routes";
import { workHref } from "./work-routes";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_bell,
  icon_search,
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
    decisions: "Решения",
    sections: "Разделы",
    subtitleMore: "Кабинет директора",
    plan: "План и приёмка",
    assignments: "Назначения",
    inventory: "Материалы и учёт",
    permissions: "Нормы и доступ",
    history: "История операций",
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
    decisions: "Чечимдер",
    sections: "Бөлүмдөр",
    subtitleMore: "Директордун кабинети",
    plan: "План жана кабыл алуу",
    assignments: "Тапшырмалар",
    inventory: "Материалдар жана эсеп",
    permissions: "Ченемдер жана жеткиликтүүлүк",
    history: "Операциялардын тарыхы",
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
export function directorLabels(language: keyof typeof copy) {
  return copy[language];
}
export function warehouseEntry(language: keyof typeof copy) {
  return {
    key: "warehouses",
    label: copy[language].warehouse,
    href: supplyHref("", "warehouse"),
  } as const;
}
export type DirectorConfig = {
  decisions?: number;
  tenant?: string;
  projectFilter?: { value: string; change: (value: string) => void };
  language: keyof typeof copy;
  nav: { DIR: string; projects: string; settings: string; account: string };
};
function ProjectSearch({ config }: { config: DirectorConfig }) {
  const l = copy[config.language];
  return (
    <Form
      prefetch={false}
      role="search"
      action="/projects"
      className={d.search}
    >
      <Icon icon={icon_search} size={20} decorative />
      {config.tenant && (
        <input type="hidden" name="tenant" value={config.tenant} />
      )}
      <input
        key={config.projectFilter ? "filter" : "search"}
        type="search"
        required
        name="q"
        maxLength={160}
        aria-label={l.search}
        placeholder={l.search}
        {...(config.projectFilter && {
          value: config.projectFilter.value,
          onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            config.projectFilter?.change(event.target.value),
        })}
      />
    </Form>
  );
}

export function DirectorMobileTools({ config }: { config: DirectorConfig }) {
  const l = copy[config.language];
  return (
    <div className={d.mobileTools} data-director-tools="">
      <details
        onToggle={(event) => {
          if (event.currentTarget.open)
            event.currentTarget
              .querySelector<HTMLInputElement>("input[type=search]")
              ?.focus();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            event.currentTarget.open = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}
      >
        <summary aria-label={l.search}>
          <Icon icon={icon_search} size={20} decorative />
        </summary>
        <ProjectSearch config={config} />
      </details>
      <Link
        prefetch={false}
        href={
          config.tenant
            ? "/inbox?tenant=" + encodeURIComponent(config.tenant)
            : "/inbox"
        }
        aria-label={l.bell}
      >
        <Icon icon={icon_bell} size={20} decorative />
      </Link>
      <Link prefetch={false} href="/login" aria-label={config.nav.account}>
        <span aria-hidden="true">{config.nav.DIR.slice(0, 1)}</span>
      </Link>
    </div>
  );
}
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
    ["home", l.home, icon_layout_dashboard, "/home"],
    ["projects", nav.projects, icon_building_2, "/projects"],
    ["work", l.work, icon_clipboard_list, "/brigades"],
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
                {key === "exceptions" && !!config.decisions && (
                  <b aria-hidden="true" className={d.badge}>
                    {config.decisions}
                  </b>
                )}
              </>
            );
            return href ? (
              <Link
                prefetch={false}
                className={d.row}
                key={key}
                href={
                  key === "warehouses"
                    ? supplyHref(config.tenant ?? "", "warehouse")
                    : key === "work" || key === "teams"
                      ? workHref(config.tenant ?? "", key)
                      : config.tenant
                        ? href +
                          (href.includes("?") ? "&" : "?") +
                          "tenant=" +
                          encodeURIComponent(config.tenant)
                        : href
                }
                aria-label={label}
                title={label}
                aria-current={active === key ? "page" : undefined}
              >
                {content}
              </Link>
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
          <Link prefetch={false} className={d.account} href="/login">
            {avatar}
            <div>
              <strong>{nav.DIR}</strong>
              <small>{labels.brand}</small>
            </div>
            <span className={d.accountLabel}>{nav.account}</span>
          </Link>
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
        <ProjectSearch config={config} />
        <span>{nav.DIR}</span>
        <Link
          prefetch={false}
          href={
            config.tenant
              ? "/inbox?tenant=" + encodeURIComponent(config.tenant)
              : "/inbox"
          }
          className={d.control}
          aria-label={l.bell}
        >
          <Icon icon={icon_bell} size={20} decorative />
        </Link>
        <Link prefetch={false} href="/login" aria-label={nav.account}>
          {avatar}
        </Link>
      </header>
    </>
  );
}
