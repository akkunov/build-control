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
  icon_search,
  icon_settings,
  icon_triangle_alert,
  icon_user_round,
  icon_users,
  icon_warehouse,
  icon_wrench,
} from "@build-control/ui/icons";
import type { Section } from "./navigation";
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
type Labels = {
  brand: string;
  navigation: string;
  more: string;
  collapse: string;
  expand: string;
  skip: string;
  search: string;
  noResults: string;
  brandDescription: string;
  workspace: string;
  collapseShort: string;
  expandShort: string;
};

export function ApplicationShell({
  entries,
  active,
  roleLabel,
  labels,
  preferences,
  children,
}: {
  entries: readonly Entry[];
  active: Section;
  roleLabel: string;
  labels: Labels;
  preferences: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const navigationId = useId();
  const searchId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const matches = entries.filter((entry) =>
    entry.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const notifications = entries.find((entry) => entry.key === "notifications");
  const more = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const primary = entries.slice(0, 3);
  const secondary = entries.slice(3);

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

  return (
    <div className={styles.shell} data-collapsed={collapsed}>
      <a className={styles.skip} href="#shell-content">
        {labels.skip}
      </a>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.mark}>
            <Icon icon={icon_building_2} size={20} decorative />
          </span>
          <div className={styles.brandText}>
            <strong>{labels.brand}</strong>
            <span>{labels.brandDescription}</span>
          </div>
        </div>
        <div className={styles.navigationLabel} aria-hidden="true">
          {labels.workspace}
        </div>
        <nav id={navigationId} aria-label={labels.navigation}>
          {entries.map(item)}
        </nav>
        <div className={styles.sidebarFooter}>
          <div className={styles.account}>
            <span className={styles.avatar} aria-hidden="true">
              {roleLabel.slice(0, 1)}
            </span>
            <div className={styles.accountRole}>
              <strong>{roleLabel}</strong>
              <span>{labels.brand}</span>
            </div>
          </div>
          <button
            type="button"
            className={styles.footerToggle}
            aria-label={collapsed ? labels.expand : labels.collapse}
            aria-expanded={!collapsed}
            aria-controls={navigationId}
            title={collapsed ? labels.expand : labels.collapse}
            onClick={() => setCollapsed((value) => !value)}
          >
            <Icon icon={icon_panel_left} size={20} decorative />
            <span>{collapsed ? labels.expandShort : labels.collapseShort}</span>
          </button>
        </div>
      </aside>
      <header className={styles.header}>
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
        <div
          className={styles.search}
          onBlur={(event) => {
            if (
              !(event.relatedTarget instanceof Node) ||
              !event.currentTarget.contains(event.relatedTarget)
            ) {
              setSearchOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              searchInput.current?.focus();
              setSearchOpen(false);
            }
          }}
        >
          <Icon icon={icon_search} size={20} decorative />
          <input
            ref={searchInput}
            type="search"
            aria-label={labels.search}
            placeholder={labels.search}
            value={query}
            aria-controls={searchOpen && query.trim() ? searchId : undefined}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setSearchOpen(true);
            }}
          />
          {searchOpen && query.trim() && (
            <div id={searchId} className={styles.searchResults}>
              {matches.length ? (
                matches.map((entry) => (
                  <a key={entry.key} href={entry.href} className={styles.link}>
                    <Icon icon={icons[entry.key]} size={20} decorative />
                    <span>{entry.label}</span>
                  </a>
                ))
              ) : (
                <p role="status">{labels.noResults}</p>
              )}
            </div>
          )}
        </div>
        <div className={styles.headerAccount}>
          <div className={styles.preferences}>{preferences}</div>
          <strong>{roleLabel}</strong>
          {notifications && (
            <a
              className={styles.headerAction}
              href={notifications.href}
              aria-label={notifications.label}
              title={notifications.label}
            >
              <Icon icon={icon_bell} size={20} decorative />
            </a>
          )}
          <span className={styles.avatar} aria-hidden="true">
            {roleLabel.slice(0, 1)}
          </span>
        </div>
      </header>
      <main id="shell-content" className={styles.content} tabIndex={-1}>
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
