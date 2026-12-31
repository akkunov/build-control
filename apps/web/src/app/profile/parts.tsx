import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_users,
  icon_building_2,
  icon_clipboard_list,
  icon_bell,
  icon_chart_no_axes_combined,
  icon_file_text,
  icon_circle_check,
  icon_panel_left,
  icon_warehouse,
  icon_user_check,
  icon_id_card,
  icon_globe,
  icon_lock,
  icon_log_out,
  icon_circle_alert,
  icon_layers,
  icon_sun,
  icon_moon,
  icon_wifi,
  icon_save,
  icon_clock,
  icon_shield_check,
  icon_triangle_alert,
  icon_package_plus,
  icon_arrow_left_right,
  icon_clipboard_check,
  icon_chart_column,
  icon_message_circle,
  icon_user_minus,
  icon_list_checks,
  icon_history,
  icon_house,
  icon_wrench,
  icon_package,
  icon_trash_2,
  icon_user,
} from "@build-control/ui/icons";
import type { Context, View } from "./model";
import s from "./profile.module.css";

const icons = {
  users: icon_users,
  sites: icon_building_2,
  task: icon_clipboard_list,
  bell: icon_bell,
  chart: icon_chart_no_axes_combined,
  doc: icon_file_text,
  check: icon_circle_check,
  settings: icon_panel_left,
  warehouse: icon_warehouse,
  rights: icon_user_check,
  id: icon_id_card,
  language: icon_globe,
  lock: icon_lock,
  exit: icon_log_out,
  help: icon_circle_alert,
  layers: icon_layers,
  sun: icon_sun,
  moon: icon_moon,
  wifi: icon_wifi,
  save: icon_save,
  clock: icon_clock,
  shield: icon_shield_check,
  warn: icon_triangle_alert,
  receive: icon_package_plus,
  moves: icon_arrow_left_right,
  count: icon_clipboard_check,
  logs: icon_chart_column,
  contact: icon_message_circle,
  all: icon_user_minus,
  shift: icon_list_checks,
  journal: icon_history,
  home: icon_house,
  tools: icon_wrench,
  box: icon_package,
  trash: icon_trash_2,
  user: icon_user,
} satisfies Record<string, ComponentProps<typeof Icon>["icon"]>;
export type Glyph = keyof typeof icons;
export function Group({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className={s.group}>
      {title && <h2>{title}</h2>}
      <div className={s.card}>{children}</div>
    </section>
  );
}
export function Note({
  title,
  children,
  warn = false,
}: {
  title: string;
  children: ReactNode;
  warn?: boolean;
}) {
  return (
    <div className={s.note} data-warn={warn}>
      <Icon icon={warn ? icons.warn : icons.help} size={20} decorative />
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}
export function Pair({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={s.pair}>
      <span>{title}</span>
      <b>{children}</b>
    </div>
  );
}
export function Row({
  title,
  detail,
  tag,
  icon,
  to,
}: {
  title: string;
  detail?: string;
  tag?: string;
  icon: Glyph;
  to: string | (() => void);
}) {
  const body = (
    <>
      <span className={s.glyph} data-profile-icon={icons[icon].name}>
        <Icon icon={icons[icon]} size={20} decorative />
      </span>
      <span className={s.words}>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      {tag && <span className={s.tag}>{tag}</span>}
      <span className={s.arrow} aria-hidden>
        ›
      </span>
    </>
  );
  return typeof to === "string" ? (
    <Link className={s.row} data-detail={!!detail} prefetch={false} href={to}>
      {body}
    </Link>
  ) : (
    <button type="button" className={s.row} data-detail={!!detail} onClick={to}>
      {body}
    </button>
  );
}
export function Tabs({ c }: { c: Context }) {
  const { wh, l, go, place } = c;
  const tabs: View[] = wh
    ? ["overview", "work", "settings", "security"]
    : ["overview", "work", "settings"];
  return (
    <div role="group" aria-label={l.title} data-tabs="" className={s.tabs}>
      {tabs.map((v) => (
        <button
          type="button"
          key={v}
          data-tab={v}
          aria-pressed={place.view === v}
          onClick={() => go(v)}
        >
          {v === "overview"
            ? wh
              ? l.overview
              : l.title
            : v === "work"
              ? wh
                ? l.warehouse
                : l.work
              : v === "settings"
                ? l.settings
                : l.security}
        </button>
      ))}
    </div>
  );
}
export function Columns({
  c,
  main,
  side,
}: {
  c: Context;
  main: ReactNode;
  side: ReactNode;
}) {
  const tabs =
    c.place.view === "overview" ||
    c.place.view === "work" ||
    c.place.view === "settings" ||
    (c.wh && c.place.view === "security");
  return (
    <>
      {tabs && !c.wh && <Tabs c={c} />}
      <div className={s.columns}>
        <div className={s.stack}>
          {tabs && c.wh && <Tabs c={c} />}
          {main}
        </div>
        <div className={s.stack}>{side}</div>
      </div>
    </>
  );
}
export function Account({ c }: { c: Context }) {
  const { l, go, wh, strings } = c;
  return (
    <Group title={l.me}>
      <Row
        title={l.personal}
        icon={wh ? "id" : "users"}
        to={() => go("data")}
      />
      <Row title={l.preferences} icon="language" to={() => go("settings")} />
      <Row
        title={strings.changePassword}
        icon={wh ? "lock" : "check"}
        to={() => go("password")}
      />
      <Row
        title={wh ? l.logoutAccount : l.logout}
        icon="exit"
        to={() => go("logout")}
      />
    </Group>
  );
}
export function Identity({ c }: { c: Context }) {
  const {
    profile: p,
    wh,
    l,
    roleName,
    assigned,
    accepted,
    tasks,
    resources,
    sites,
    go,
    work,
  } = c;
  const initials = p.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => Array.from(v)[0])
    .join("")
    .toUpperCase();
  return (
    <div className={s.card}>
      <button type="button" className={s.identity} onClick={() => go("data")}>
        <span className={s.avatar} aria-hidden>
          {initials}
        </span>
        <span className={s.words}>
          <b>{p.name}</b>
          <small>
            {wh
              ? p.maskedEmail + " · " + l.city
              : roleName +
                " · " +
                (resources.length ? assigned : p.organization)}
          </small>
        </span>
        {wh && <span className={s.ok}>{l.checked}</span>}
        <span className={s.arrow} aria-hidden>
          ›
        </span>
      </button>
      {!wh && (
        <div className={s.stats}>
          <button onClick={() => go("crews")}>
            <b>{resources.length}</b>
            {l.crews}
          </button>
          <button onClick={() => go("projects")}>
            <b>{sites.size}</b>
            {l.sites}
          </button>
          <Link href={work("results")} prefetch={false}>
            <b>
              {accepted} / {tasks.length}
            </b>
            {l.accepted}
          </Link>
        </div>
      )}
    </div>
  );
}
