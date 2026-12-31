import { useState, type ReactNode } from "react";
import Link from "next/link";
import { join } from "../../work/labels";
import { Pager, Search, Filters, Picker } from "../../work/controls";
import { available, extra, quantity, type Model } from "./model";
import { RowLink } from "./chooser";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

export function Heading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className={c.heading}>
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
}
export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={c.group}>
      <div className={s.spread}>
        <h2>{title}</h2>
        {action}
      </div>
      <div className={c.panel}>{children}</div>
    </section>
  );
}
export function columns(main: ReactNode, side: ReactNode) {
  return (
    <div className={c.columns}>
      <div className={c.list}>{main}</div>
      <aside className={c.list}>{side}</aside>
    </div>
  );
}

export function useSearch(m: Model, label: string) {
  const [shown, toggle] = useState(false);
  const initial = { q: "", site: "", crew: "", offset: 0 };
  const [filters, set] = useState(initial);
  function change(key: "q" | "site" | "crew") {
    return (v: string) =>
      set((previous) => ({ ...previous, [key]: v, offset: 0 }));
  }
  const reset = () => set(initial);
  const { q, site, crew, offset } = filters;
  const { l } = m;
  const controls = (
    <>
      <div className={c.search}>
        <Search value={q} label={label} onChange={change("q")} />
        <Filters l={l} shown={shown} toggle={() => toggle(!shown)} />
      </div>
      {(shown || site || crew) && (
        <div className={s.row}>
          <Picker
            label={l.allSites}
            items={m.sites}
            value={site}
            onChange={change("site")}
          />
          <Picker
            label={l.allCrews}
            items={m.crews}
            value={crew}
            onChange={change("crew")}
          />
          <button onClick={reset}>{l.reset}</button>
        </div>
      )}
    </>
  );
  return {
    q,
    site,
    crew,
    controls,
    reset,
    pickSite: change("site"),
    page: (total: number, size = 7) => ({
      offset: offset < total ? offset : 0,
      size,
      total,
      l,
      go: (n: number) => set((v) => ({ ...v, offset: n })),
    }),
  };
}

export function AvailablePlans({ m, site }: { m: Model; site: string }) {
  const [index, go] = useState(0);
  const { links, data, l, work, sites } = m;
  const plans = data.plans.filter(
    (p) => available(p) && (!site || site === p.projectId),
  );
  if (!plans.length) return null;
  const start = index < plans.length ? index : 0;
  return (
    <Panel title={l.available}>
      {plans.slice(start, start + 3).map((p) => (
        <RowLink
          key={p.id}
          title={work(p)}
          description={join(sites.get(p.projectId), p.zone)}
          value={quantity(p.remaining, p.unit)}
          href={links.assign(p)}
        />
      ))}
      <Pager l={l} size={3} offset={start} total={plans.length} go={go} />
    </Panel>
  );
}

export function Reviews({ m, crews = false }: { m: Model; crews?: boolean }) {
  const { links, l, tasks } = m;
  // An expense may still need review after technical acceptance.
  const items = tasks.flatMap((t) =>
    t.checks.filter((k) => k.kind !== "EXTRA").map((check) => ({ t, check })),
  );
  return (
    <Panel
      title={join(crews ? l.myQueue : l.tasks, String(items.length))}
      action={
        <Link prefetch={false} href={crews ? links.home : links.view("jobs")}>
          {crews ? l.toHome : l.all}
        </Link>
      }
    >
      {items.slice(0, 4).map(({ t, check }) => (
        <RowLink
          key={check.kind + check.id}
          title={
            check.kind === "ACCEPT"
              ? l.accept
              : check.kind === "EXPENSE"
                ? l.expense
                : l.answered
          }
          description={join(
            crews ? t.crew : null,
            t.project,
            check.name ?? m.work(t),
          )}
          href={links.check(t, check)}
          value={quantity(check.quantity, check.unit)}
        />
      ))}
      {!items.length && <small>{l.empty}</small>}
    </Panel>
  );
}
export function DirectorQueue({ m }: { m: Model }) {
  const { l, links } = m;
  const rows = m.active.filter(extra);
  return (
    <Panel
      title={l.director}
      action={
        <Link href={links.inbox} prefetch={false}>
          {l.requests}
        </Link>
      }
    >
      {rows.slice(0, 4).map((t) => (
        <RowLink
          key={t.id}
          href={links.task(t)}
          title={m.work(t)}
          description={join(t.project, t.segment)}
        />
      ))}
      {!rows.length && <small>{l.empty}</small>}
    </Panel>
  );
}
