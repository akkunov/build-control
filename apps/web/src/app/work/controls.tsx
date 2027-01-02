import type { ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_left,
  icon_chevron_right,
  icon_search,
  icon_sliders_horizontal,
} from "@build-control/ui/icons";
import { ratio, type Copy } from "./labels";
import s from "./work.module.css";

export function Search({
  value,
  label,
  placeholder = label,
  onChange,
}: {
  value: string;
  label: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className={s.search}>
      <Icon icon={icon_search} size={20} decorative />
      <input
        aria-label={label}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export type Tab = { key: string; label: string; count?: number };
export function Tabs({
  tabs,
  value,
  onChange,
  compact = false,
}: {
  tabs: Tab[];
  value: string;
  onChange: (v: string) => void;
  compact?: boolean;
}) {
  return (
    <div data-tabs="" className={compact ? s.segmented : s.tabs}>
      {tabs.map((t) => (
        <button
          key={t.key}
          data-filter={t.key}
          aria-pressed={value === t.key}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {t.count !== undefined && <span>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Picker({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: Iterable<[string, string]>;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{label}</option>
      {Array.from(items, ([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
export function Filters({
  l,
  shown,
  toggle,
}: {
  l: Copy;
  shown: boolean;
  toggle: () => void;
}) {
  return (
    <button
      className={s.filters}
      aria-label={l.filters}
      aria-expanded={shown}
      onClick={toggle}
    >
      <Icon icon={icon_sliders_horizontal} size={16} decorative />
      <span>{l.filters}</span>
    </button>
  );
}
export function Badge({
  tone = "plain",
  children,
}: {
  tone?: "ok" | "error" | "warn" | "blue" | "plain";
  children: ReactNode;
}) {
  return (
    <span className={s.badge} data-tone={tone}>
      {children}
    </span>
  );
}
export function avatarInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((v) => Array.from(v)[0])
    .join("")
    .toUpperCase();
}
export function avatarLinkLabel(label: string, name: string) {
  return [label, avatarInitials(name)].filter(Boolean).join(" · ");
}
export function Avatar({ name }: { name: string }) {
  const letters = avatarInitials(name);
  return (
    <span className={s.avatar} aria-hidden>
      {letters}
    </span>
  );
}
export function Pager({
  offset,
  size,
  total,
  go,
  l,
}: {
  offset: number;
  size: number;
  total: number;
  go: (v: number) => void;
  l: Copy;
}) {
  if (total <= size) return null;
  return (
    <div className={s.pager}>
      <small role="status">
        {ratio(offset + 1 + "–" + Math.min(offset + size, total), total, l)}
      </small>
      <button disabled={!offset} onClick={() => go(Math.max(0, offset - size))}>
        <Icon icon={icon_chevron_left} size={16} decorative />
        {l.prev}
      </button>
      <button
        disabled={offset + size >= total}
        onClick={() => go(offset + size)}
      >
        {l.next}
        <Icon icon={icon_chevron_right} size={16} decorative />
      </button>
    </div>
  );
}
export function Empty({
  children,
  reset,
  l,
}: {
  children: ReactNode;
  reset?: () => void;
  l: Copy;
}) {
  return (
    <div className={s.blank}>
      <p role="status">{children}</p>
      {reset && <button onClick={reset}>{l.reset}</button>}
    </div>
  );
}
