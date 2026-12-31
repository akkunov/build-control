import { inspectionFor } from "../../work/review-links";
import { useState } from "react";
import Link from "next/link";
import { Avatar, Badge, Empty, Pager, Tabs } from "../../work/controls";
import { join, matches } from "../../work/labels";
import { Assign, Chooser, RowLink } from "./chooser";
import {
  AvailablePlans,
  columns,
  Heading,
  Panel,
  Reviews,
  useSearch,
} from "./panels";
import { quantity, waiting, type Model } from "./model";
import type { Crew, Task } from "./use-work-index";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

function CrewCard({ m, crew, tasks }: { m: Model; crew: Crew; tasks: Task[] }) {
  const { links, l } = m;
  const current = tasks.filter((t) => !t.completed);
  const target = current.find(waiting) ?? current.find(m.problem) ?? current[0];
  const check = target && inspectionFor(target);
  const sites = Array.from(new Set(tasks.map((t) => t.project)));
  return (
    <article className={s.box}>
      <div className={c.crewName}>
        <Avatar name={crew.label} />
        <div className={c.details}>
          <div className={s.spread}>
            <h2>{crew.label}</h2>
            <Badge tone={crew.enabled ? "blue" : "error"}>
              {crew.enabled ? join(l.jobs, String(current.length)) : l.access}
            </Badge>
          </div>
          <p className={c.description}>{crew.leader}</p>
          <small title={sites.join(", ")}>
            {sites.slice(0, 2).join(", ")}
            {sites.length > 2 ? " +" + (sites.length - 2) : ""}
          </small>
        </div>
      </div>
      <div className={c.cardAction}>
        <Chooser title={crew.label} label={l.crewCard} l={l}>
          <p>{join(l.leader, crew.leader)}</p>
          {tasks.map((t) => (
            <RowLink
              key={t.id}
              title={m.work(t)}
              description={join(t.project, t.segment)}
              href={links.task(t)}
              value={m.day(t.deadline)}
            />
          ))}
        </Chooser>
        {target && (
          <Link
            href={check ? links.check(target, check) : links.task(target)}
            prefetch={false}
          >
            {check
              ? l.check + " " + quantity(check.quantity, check.unit)
              : (target.obstacle ?? m.work(target))}{" "}
            ›
          </Link>
        )}
      </div>
    </article>
  );
}

export function CrewList({ m }: { m: Model }) {
  const { l, links, data } = m;
  const [tab, choose] = useState("all");
  const f = useSearch(m, l.crewSearch);
  const teams = data.crews
    .filter(
      (t) => (!f.crew || f.crew === t.id) && matches(f.q, t.label, t.leader),
    )
    .map((crew) => {
      const tasks = (m.byCrew.get(crew.id) ?? []).filter(
        (t) => !f.site || t.projectId === f.site,
      );
      const next = tasks.find((t) => !t.completed);
      return {
        crew,
        tasks,
        date: next?.deadline ?? "9999",
        site: next?.project ?? tasks[0]?.project ?? "",
      };
    })
    .filter((t) => !f.site || t.tasks.length)
    .sort(
      (a, b) =>
        (tab === "date"
          ? a.date.localeCompare(b.date)
          : tab === "site"
            ? a.site.localeCompare(b.site, m.language)
            : 0) ||
        a.crew.label.localeCompare(b.crew.label, m.language, { numeric: true }),
    );
  const page = f.page(teams.length);
  return (
    <>
      <Heading
        title={l.crews}
        subtitle={join(
          m.stamp,
          l.projects + " " + m.sites.size,
          l.openTasks + " " + m.active.length,
        )}
        action={<Assign m={m} />}
      />
      <div className={c.tabs}>
        <Tabs
          compact
          value={tab}
          onChange={(v) => {
            choose(v);
            page.go(0);
          }}
          tabs={[
            { key: "all", label: join(l.all, String(teams.length)) },
            { key: "site", label: l.bySite },
            { key: "date", label: l.byDate },
          ]}
        />
      </div>
      {columns(
        <>
          {f.controls}
          {teams.slice(page.offset, page.offset + page.size).map((row) => (
            <div className={c.list} key={row.crew.id}>
              {tab !== "all" && (
                <h2>
                  {tab === "date"
                    ? row.date === "9999"
                      ? l.withoutJobs
                      : m.day(row.date)
                    : row.site}
                </h2>
              )}
              <CrewCard m={m} crew={row.crew} tasks={row.tasks} />
            </div>
          ))}
          {!teams.length && (
            <Empty l={l} reset={f.reset}>
              {data.crews.length ? l.noResults : l.empty}
            </Empty>
          )}
          <Pager {...page} />
          <AvailablePlans m={m} site={f.site} />
        </>,
        <>
          <Reviews crews m={m} />
          <Panel title={l.shortcuts}>
            <RowLink href={links.view("jobs")} title={l.crewJobs} />
            <RowLink href={links.view("sites")} title={l.sites} />
            <RowLink href={links.home} title={l.toHome} />
          </Panel>
        </>,
      )}
    </>
  );
}
