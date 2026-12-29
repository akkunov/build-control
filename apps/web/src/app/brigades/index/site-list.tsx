import { useState } from "react";
import Link from "next/link";
import { Empty } from "../../work/controls";
import { join, matches, ratio } from "../../work/labels";
import { Assign, RowLink } from "./chooser";
import { columns, DirectorQueue, Heading, Reviews, useSearch } from "./panels";
import { taskStatus, waiting, type Model } from "./model";
import type { Site } from "./use-work-index";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

function ProjectCard({ m, site }: { m: Model; site: Site }) {
  const { l, links } = m;
  const tasks = m.byProject.get(site.id) ?? [];
  const open = tasks.filter((t) => !t.completed);
  const done = tasks.length - open.length;
  const percent = tasks.length ? Math.floor((100 * done) / tasks.length) : 0;
  const next = open.find(m.problem) ?? open.find(waiting) ?? open[0];
  const details = links.project(site.id);
  return (
    <article className={s.box}>
      <div className={s.spread}>
        <div>
          <h2>
            <Link href={details} prefetch={false}>
              {site.name}
            </Link>
          </h2>
          <small>
            {join(
              site.address,
              site.blocks + " " + l.blocks,
              site.floors + " " + l.floors,
            )}
          </small>
        </div>
        <Link href={details} prefetch={false}>
          {join(l.jobs, String(open.length))} ›
        </Link>
      </div>
      <div className={c.progress}>
        <span className={s.spread}>
          <small>{l.acceptedTasks}</small>
          <strong>
            {join(
              ratio(done, tasks.length, l),
              tasks.length ? percent + " %" : null,
            )}
          </strong>
        </span>
        <span className={s.bar}>
          <span style={{ width: percent + "%" }} />
        </span>
      </div>
      <div className={s.spread}>
        <Link href={details + "#matrix"} prefetch={false}>
          {l.matrix}
        </Link>
        {next && (
          <Link href={links.task(next, waiting(next))} prefetch={false}>
            {taskStatus(next, l, m.today).text} ›
          </Link>
        )}
      </div>
    </article>
  );
}

export function SiteList({ m }: { m: Model }) {
  const { l, data } = m;
  const f = useSearch(m, l.areaSearch);
  const [busyOnly, busy] = useState(false);
  const sites = data.sites.filter((p) => {
    const tasks = m.byProject.get(p.id) ?? [];
    return (
      (!f.site || p.id === f.site) &&
      (!busyOnly || tasks.some((t) => !t.completed)) &&
      (!f.crew || tasks.some((t) => t.crewId === f.crew)) &&
      (matches(f.q, p.name, p.address) ||
        tasks.some((t) => matches(f.q, t.zone, t.segment)) ||
        data.plans.some((r) => r.projectId === p.id && matches(f.q, r.zone)))
    );
  });
  const time = new Intl.DateTimeFormat(m.language + "-KG", {
    timeZone: "Asia/Bishkek",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(data.asOf));
  return (
    <>
      <Heading
        title={l.sites}
        subtitle={join(m.stamp, time + ", " + l.city)}
        action={<Assign m={m} />}
      />
      {columns(
        <>
          {f.controls}
          {[false, true].map((additional) => {
            const group = sites.filter((p) => p.additional === additional);
            if (additional && !group.length) return null;
            return (
              <section className={c.list} key={String(additional)}>
                <div className={s.spread}>
                  <h2>
                    {join(
                      additional ? l.extra : l.mySites,
                      String(group.length),
                    )}
                  </h2>
                  {!additional && (
                    <label className={c.switch}>
                      <input
                        type="checkbox"
                        checked={busyOnly}
                        onChange={(e) => busy(e.target.checked)}
                      />
                      {l.onlyBusy}
                    </label>
                  )}
                </div>
                {group.map((p) =>
                  additional ? (
                    <div className={s.box} key={p.id}>
                      <RowLink
                        title={p.name}
                        description={p.address ?? ""}
                        href={m.links.project(p.id)}
                        value={l.open}
                      />
                    </div>
                  ) : (
                    <ProjectCard m={m} site={p} key={p.id} />
                  ),
                )}
              </section>
            );
          })}
          {!sites.length && (
            <Empty
              l={l}
              reset={() => {
                f.reset();
                busy(false);
              }}
            >
              {data.sites.length ? l.noResults : l.empty}
            </Empty>
          )}
        </>,
        <>
          <Reviews m={m} />
          <DirectorQueue m={m} />
        </>,
      )}
    </>
  );
}
