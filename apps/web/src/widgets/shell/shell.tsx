"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_arrow_left_right,
  icon_ban,
  icon_bell,
  icon_boxes,
  icon_building_2,
  icon_camera,
  icon_chart_column,
  icon_clipboard_check,
  icon_clipboard_list,
  icon_ellipsis,
  icon_file_text,
  icon_hammer,
  icon_history,
  icon_layout_dashboard,
  icon_list_checks,
  icon_package,
  icon_package_minus,
  icon_package_plus,
  icon_panel_left,
  icon_settings,
  icon_triangle_alert,
  icon_user_round,
  icon_users,
  icon_warehouse,
  icon_wrench,
} from "@build-control/ui/icons";
import type { Section } from "./navigation";
import {
  warehouseEntry,
  DirectorNavigation,
  type DirectorConfig,
} from "./director";
import styles from "./shell.module.css";

const icons = {
  home: icon_layout_dashboard,
  projects: icon_building_2,
  teams: icon_users,
  exceptions: icon_triangle_alert,
  warehouses: icon_warehouse,
  reports: icon_chart_column,
  settings: icon_settings,
  audit: icon_history,
  work: icon_clipboard_list,
  acceptance: icon_clipboard_check,
  defects: icon_camera,
  materials: icon_package,
  tasks: icon_list_checks,
  submissions: icon_file_text,
  tools: icon_wrench,
  results: icon_chart_column,
  notifications: icon_bell,
  profile: icon_user_round,
  catalog: icon_boxes,
  stock: icon_package,
  receipts: icon_package_plus,
  requests: icon_clipboard_list,
  issue: icon_package_minus,
  transfers: icon_arrow_left_right,
  quarantine: icon_ban,
  equipment: icon_hammer,
  inventory: icon_clipboard_check,
} satisfies Record<Section, Parameters<typeof Icon>[0]["icon"]>;

type Entry = { key: Section; href: string; label: string };
export type ShellLabels = {
  brand: string;
  navigation: string;
  more: string;
  collapse: string;
  expand: string;
  skip: string;
};

export function ApplicationShell({
  director,
  workspace,
  entries,
  active,
  roleLabel,
  labels,
  preferences,
  children,
}: {
  director?: DirectorConfig | undefined;
  workspace?: { search: string; empty: string; account: string };
  entries: readonly Entry[];
  active: Section;
  roleLabel: ReactNode;
  labels: ShellLabels;
  preferences: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const navigationId = useId();
  const more = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const primary = entries.slice(0, 3);
  const secondary = entries.slice(3);
  if (director && !entries.some((e) => e.key === "home"))
    secondary.push({
      key: "home",
      href: "/home",
      label: director.language === "ru" ? "Главная" : "Башкы бет",
    });
  if (director && !entries.some((e) => e.key === "notifications"))
    secondary.push({
      key: "notifications",
      href: "/inbox",
      label: director.language === "ky" ? "Билдирмелер" : "Уведомления",
    });
  if (director && !entries.some((e) => e.key === "reports"))
    secondary.push({
      key: "reports",
      href: "/reports",
      label: director.language === "ru" ? "Отчёты" : "Отчёттор",
    });
  if (director && !entries.some((entry) => entry.key === "warehouses"))
    secondary.unshift(warehouseEntry(director.language));
  if (
    director &&
    ![...primary, ...secondary].some((x) => x.key === "exceptions")
  )
    secondary.push({
      key: "exceptions",
      href: "/requests",
      label: director.language === "ru" ? "Согласования" : "Макулдашуулар",
    });

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    function closeOnDesktop() {
      if (desktop.matches && more.current) more.current.open = false;
    }
    function closeOutside(event: PointerEvent) {
      const menu = more.current;
      if (
        menu?.open &&
        event.target instanceof Node &&
        !menu.contains(event.target)
      ) {
        menu.open = false;
      }
    }
    desktop.addEventListener("change", closeOnDesktop);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, []);

  function item(entry: Entry) {
    return (
      <a
        key={entry.key}
        href={entry.href}
        className={styles.link}
        aria-current={entry.key === active ? "page" : undefined}
        title={entry.label}
      >
        <Icon icon={icons[entry.key]} size={20} decorative />
        <span>{entry.label}</span>
      </a>
    );
  }

  const [query, setQuery] = useState("");
  const matches = entries.filter((e) =>
    e.label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const toggle = (
    <button
      type="button"
      className={styles.toggle}
      aria-label={collapsed ? labels.expand : labels.collapse}
      aria-expanded={!collapsed}
      aria-controls={navigationId}
      onClick={() => setCollapsed((value) => !value)}
    >
      <Icon icon={icon_panel_left} size={20} decorative />
    </button>
  );
  return (
    <div
      data-director={director ? "true" : undefined}
      data-workspace={workspace ? "true" : undefined}
      className={styles.shell}
      data-collapsed={collapsed}
    >
      <a className={styles.skip} href="#shell-content">
        {labels.skip}
      </a>
      {director ? (
        <DirectorNavigation
          config={director}
          labels={labels}
          active={active}
          collapsed={collapsed}
          toggle={() => setCollapsed((v) => !v)}
          id={navigationId}
        />
      ) : (
        <aside className={styles.sidebar}>
          <div className={styles.brand}>
            <span className={styles.mark}>
              <Icon icon={icon_building_2} size={20} decorative />
            </span>
            <strong>{labels.brand}</strong>
          </div>
          {!workspace && toggle}
          <nav id={navigationId} aria-label={labels.navigation}>
            {(workspace ? matches : entries).map(item)}
            {workspace && !matches.length && (
              <small role="status">{workspace.empty}</small>
            )}
          </nav>
          {workspace && (
            <a
              className={styles.account}
              href="/login"
              aria-label={workspace.account}
            >
              <Icon icon={icon_user_round} size={20} decorative />
              <span>{preferences}</span>
            </a>
          )}
        </aside>
      )}
      <header className={styles.header}>
        {workspace && !director && (
          <div className={styles.tools}>
            {toggle}
            <input
              type="search"
              aria-label={workspace.search}
              placeholder={workspace.search}
              value={query}
              onChange={(e) => {
                setCollapsed(false);
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
            />
          </div>
        )}
        <strong>{roleLabel}</strong>
        <div className={styles.preferences}>{preferences}</div>
      </header>
      <main
        id="shell-content"
        className={styles.content}
        tabIndex={workspace ? 0 : -1}
      >
        {children}
      </main>
      <nav className={styles.bottom} aria-label={labels.navigation}>
        {primary.map(item)}
        {secondary.length > 0 && (
          <details
            ref={more}
            className={styles.more}
            onBlur={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                !event.currentTarget.contains(event.relatedTarget)
              ) {
                event.currentTarget.open = false;
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && more.current?.open) {
                event.preventDefault();
                more.current.open = false;
                summary.current?.focus();
              }
            }}
          >
            <summary
              ref={summary}
              className={styles.moreTrigger}
              data-active={secondary.some((entry) => entry.key === active)}
            >
              <Icon icon={icon_ellipsis} size={20} decorative />
              <span>{labels.more}</span>
            </summary>
            <div className={styles.morePanel}>{secondary.map(item)}</div>
          </details>
        )}
      </nav>
    </div>
  );
}
