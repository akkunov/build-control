import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_left,
  icon_chevron_right,
  icon_info,
  icon_search,
} from "@build-control/ui/icons";
import type { Choices } from "./records";
import type { Copy } from "./labels";
import type { Records, Person, Binding, Policy } from "./access-model";
import { displayDate } from "../date-field";
import s from "./panel.module.css";

export type Context = {
  l: Copy;
  language: "ru" | "ky";
  data: Records;
  tenant: string;
  people: Person[];
};
export function Top({
  title,
  subtitle,
  back,
  go,
  children,
}: {
  title: string;
  subtitle?: string;
  back: string;
  go: () => void;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.closest("main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <div className={s.top}>
      <button className={s.back} onClick={go}>
        <Icon decorative icon={icon_chevron_left} />
        {back}
      </button>
      <div className={s.head}>
        <div>
          <h1 tabIndex={-1} ref={ref}>
            {title}
          </h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
export function Hint({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={s.hint}>
      <Icon decorative icon={icon_info} />
      <div>
        {title && <b>{title}</b>}
        {children}
      </div>
    </div>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className={s.avatar} aria-hidden="true">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x) =>
          x.startsWith("№") ? x.slice(-1) : x.charAt(0).toLocaleUpperCase(),
        )
        .join("")}
    </span>
  );
}
export function Row({
  title,
  detail,
  go,
  icon,
  children,
}: {
  title: string;
  detail?: string;
  go: () => void;
  icon?: ComponentProps<typeof Icon>["icon"];
  children?: ReactNode;
}) {
  return (
    <button type="button" className={s.row} onClick={go}>
      {icon && (
        <span className={s.square}>
          <Icon decorative icon={icon} />
        </span>
      )}
      <span className={s.grow}>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      {children}
      <Icon decorative icon={icon_chevron_right} />
    </button>
  );
}
export function Search({
  label,
  placeholder,
  value,
  set,
}: {
  label: string;
  placeholder: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <label className={s.search}>
      <Icon decorative icon={icon_search} />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function location(
  data: Records,
  a: Pick<Binding, "resourceId"> & Partial<Pick<Binding, "kind">>,
  fallback: string,
) {
  return (
    data.resources.find(
      (r) => r.id === a.resourceId && (!a.kind || r.kind === a.kind),
    )?.label ?? fallback
  );
}
export function PolicySummary({
  p,
  l,
  choices,
  language,
}: {
  p: Policy;
  l: Copy;
  choices?: Choices | undefined;
  language?: "ru" | "ky";
}) {
  const material =
    p.subject !== "scope" && choices
      ? (p.subject === "category"
          ? choices.catalog.categories
          : choices.catalog.materials
        ).find((x) => x.id === p.material)
      : undefined;
  const basis =
    p.subject !== "scope" && choices
      ? (choices.tasks.find((x) => x.id === p.basis) ??
        choices.plans.find((x) => x.id === p.basis))
      : undefined;
  return (
    <div className={s.policy}>
      <b>
        {l[p.action]} ·{" "}
        {p.effect === "deny"
          ? l.ban
          : p.subject === "scope"
            ? l.execute
            : l.allow}
      </b>
      <small>
        {displayDate(p.from)} — {displayDate(p.until)}
      </small>
      {p.subject !== "scope" && (
        <>
          <span>
            {p.absolute} {p.unit} · {p.percent}%{" "}
            {p.crossProject && l.crossProjectFlag}
          </span>
          <small>
            {l.period} · {displayDate(p.periodStart)} —{" "}
            {displayDate(p.periodEnd)}
          </small>
          <small>
            {p.subject === "material" ? l.materialName : l.category} ·{" "}
            {material?.name ?? p.material}
          </small>
          <small>
            {l.base} ·{" "}
            {basis
              ? [
                  (language === "ky" && basis.workKy) || basis.work,
                  basis.zone,
                  "segment" in basis ? basis.segment : "",
                  p.basis.slice(0, 8),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : p.basis}
          </small>
        </>
      )}
    </div>
  );
}

export function Steps({ l, step }: { l: Copy; step: number }) {
  return (
    <ol className={s.steps}>
      {l.steps.map((name, i) => (
        <li
          key={name}
          aria-current={i === step ? "step" : undefined}
          data-done={i < step}
        >
          {i < step ? "✓ " : ""}
          {name}
        </li>
      ))}
    </ol>
  );
}
