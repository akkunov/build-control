"use client";

import { usePathname } from "next/navigation";
import { workHref } from "./work-routes";
import Link from "next/link";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
  icon_menu,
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
  icon_circle_check,
  icon_user_round,
  icon_users,
  icon_warehouse,
  icon_wrench,
} from "@build-control/ui/icons";
import type { Section } from "./navigation";
import {
  directorLabels,
  DirectorNavigation,
  DirectorMobileTools,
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
  powers: icon_settings,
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

type Entry = {
  description?: string | undefined;
  key: Section;
  href: string;
  label: string;
};
export type ShellLabels = {
  brand: string;
  navigation: string;
  more: string;
  collapse: string;
  expand: string;
  skip: string;
};

function directorMenu(config: DirectorConfig, entries: readonly Entry[]) {
  const l = directorLabels(config.language);
  const tenant = config.tenant ? encodeURIComponent(config.tenant) : "";
  const entry = (
    key: Section,
    label: string,
    path: string,
    description?: string,
  ): Entry => {
    const existing = entries.find((e) => e.key === key);
    const href =
      key === "work" || key === "teams"
        ? workHref(config.tenant ?? "", key)
        : (existing?.href ?? path);
    return {
      key,
      label,
      description,
      href:
        tenant && !href.includes("tenant=") && href !== "/login"
          ? href + (href.includes("?") ? "&" : "?") + "tenant=" + tenant
          : href,
    };
  };
  const primary = [
    entry("home", l.home, "/home"),
    entry("projects", config.nav.projects, "/projects"),
    entry("exceptions", l.decisions, "/requests"),
  ];
  const secondary = [
    entry("work", l.work, "/brigades", l.plan),
    entry("teams", l.teams, "/brigades", l.assignments),
    entry("warehouses", l.warehouse, "/storage?view=warehouse", l.inventory),
    entry("reports", l.reports, "/reports", "R01–R06"),
    entry("settings", config.nav.settings, "/access", l.permissions),
    entry("audit", l.audit, "/audit", l.history),
    entry("notifications", l.bell, "/inbox"),
    entry("profile", config.nav.account, "/login"),
  ];
  const used = new Set([...primary, ...secondary].map((e) => e.key));
  return {
    primary,
    secondary: [...secondary, ...entries.filter((e) => !used.has(e.key))],
  };
}
type ShellProps = {
  pending?: boolean;
  extraMenu?: ReactNode;
  director?: DirectorConfig | undefined;
  workspace?: { search: string; empty: string; account: string };
  entries: readonly Entry[];
  active: Section;
  roleLabel: ReactNode;
  labels: ShellLabels;
  preferences: ReactNode;
  children: ReactNode;
};
type Navigation = Omit<ShellProps, "children">;
const Register = createContext<((props: Navigation) => void) | null>(null);
const routes = new Set([
  "/home",
  "/inbox",
  "/projects",
  "/requests",
  "/catalog",
  "/storage",
  "/reports",
  "/access",
  "/audit",
  "/powers",
  "/brigades",
]);

export function CabinetLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  return routes.has(path) ? (
    <PersistentShell>{children}</PersistentShell>
  ) : (
    children
  );
}

function PersistentShell({ children }: { children: ReactNode }) {
  const [navigation, setNavigation] = useState<Navigation>({
    entries: [],
    active: "home",
    roleLabel: null,
    preferences: null,
    labels: {
      brand: "",
      navigation: "",
      more: "",
      collapse: "",
      expand: "",
      skip: "",
    },
  });
  const [register] = useState(
    () => (next: Navigation) =>
      setNavigation((previous) => {
        // Keep only the translated menu during loading, never the previous page's handlers or scope.
        if (next.pending && !next.director && previous.director) {
          const { language, nav } = previous.director;
          return { ...next, director: { language, nav } };
        }
        return next;
      }),
  );
  return (
    <Register.Provider value={register}>
      <ShellFrame {...navigation}>{children}</ShellFrame>
    </Register.Provider>
  );
}

export function ApplicationShell({ children, ...navigation }: ShellProps) {
  const register = useContext(Register);
  useLayoutEffect(() => {
    register?.(navigation);
  }, [register, navigation]);
  return register ? (
    children
  ) : (
    <ShellFrame {...navigation}>{children}</ShellFrame>
  );
}

function ShellFrame({
  director,
  extraMenu,
  workspace,
  entries,
  active,
  roleLabel,
  labels,
  preferences,
  children,
}: ShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const navigationId = useId();
  const account = entries.find((entry) => entry.key === "profile");
  const more = useRef<HTMLDetailsElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const summary = useRef<HTMLElement>(null);
  const { primary, secondary } = director
    ? directorMenu(director, entries)
    : { primary: entries.slice(0, 3), secondary: entries.slice(3) };
  const menuLabels = director && directorLabels(director.language);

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
      <Link
        prefetch={false}
        key={entry.key}
        href={entry.href}
        onNavigate={() => {
          if (more.current) more.current.open = false;
        }}
        className={styles.link}
        aria-current={entry.key === active ? "page" : undefined}
        aria-label={entry.description ? entry.label : undefined}
        title={entry.label}
      >
        <Icon
          icon={
            director && entry.key === "exceptions"
              ? icon_circle_check
              : icons[entry.key]
          }
          size={20}
          decorative
        />
        <span>{entry.label}</span>
        {entry.description && <small>{entry.description}</small>}
      </Link>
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
            {(workspace
              ? matches.filter((e) => e.key !== "profile")
              : entries
            ).map(item)}
            {workspace && !matches.some((e) => e.key !== "profile") && (
              <small role="status">{workspace.empty}</small>
            )}
          </nav>
          {workspace && (
            <Link
              prefetch={false}
              className={styles.account}
              aria-current={active === "profile" ? "page" : undefined}
              href={account?.href ?? "/login"}
              aria-label={workspace.account}
            >
              <Icon icon={icon_user_round} size={20} decorative />
              <span>{workspace.account}</span>
            </Link>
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
        {director ? (
          <>
            <div className={styles.mobileTitle}>
              <strong>{menuOpen ? labels.more : roleLabel}</strong>
              <small>{director.nav.DIR}</small>
            </div>
            <DirectorMobileTools config={director} />
          </>
        ) : (
          <>
            <strong>{roleLabel}</strong>
            <div className={styles.preferences}>{preferences}</div>
          </>
        )}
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
            onToggle={(e) => setMenuOpen(e.currentTarget.open)}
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
              <Icon
                icon={director ? icon_menu : icon_ellipsis}
                size={20}
                decorative
              />
              <span>{labels.more}</span>
            </summary>
            <div className={styles.morePanel}>
              {menuLabels && (
                <div className={styles.menuTitle}>
                  <strong>{labels.more}</strong>
                  <small>{menuLabels.subtitleMore}</small>
                </div>
              )}
              <div className={styles.menuLinks}>
                {menuLabels && <strong>{menuLabels.sections}</strong>}
                {secondary.map(item)}
              </div>
              {extraMenu}
            </div>
          </details>
        )}
      </nav>
    </div>
  );
}
