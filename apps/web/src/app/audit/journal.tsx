import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import {
  icon_search,
  icon_chevron_right,
  icon_chevron_left,
  icon_chevron_up,
} from "@build-control/ui/icons";
import {
  auditSections,
  auditPageSize,
  type AuditEvent,
} from "@build-control/contracts/audit";
import { Top, Avatar, Hint, Row } from "../access/parts";
import { copy, textFor, name, type Language } from "./document-labels";
import {
  type Context,
  caption,
  join,
  shortDate,
  timeAt,
  conditions,
  period,
} from "./model";
import s from "../access/panel.module.css";
import a from "./documents.module.css";

function EventRow({
  lang,
  e,
  open,
}: {
  lang: Language;
  e: AuditEvent;
  open: () => void;
}) {
  const date = shortDate(lang, e.time),
    time = timeAt(lang, e.time),
    actor = e.actor.name || name(lang, e.role);
  const section = name(lang, e.section);
  const tone = e.deviation
    ? "unassigned"
    : ["APPROVED", "ACTIVE", "CLOSED", "RESOLVED", "ACCEPT", "GOOD"].includes(
          e.outcome,
        )
      ? "enabled"
      : "normal";
  return (
    <li>
      <button data-event={e.id} className={a.event} onClick={open}>
        <time dateTime={e.time}>
          <b>{time}</b>
          <span>{date}</span>
        </time>
        <span className={a.what}>
          <b>{textFor(lang, e.action)}</b>
          <span>{caption(lang, e)}</span>
        </span>
        <span className={a.where}>
          <b>{e.project?.name ?? e.brigade?.name ?? section}</b>
          <span>
            {e.document ??
              (e.section === "SETTINGS"
                ? copy[lang].permissions
                : e.sourceId.slice(0, 8))}
          </span>
        </span>
        <span className={a.who}>
          <Avatar name={actor} />
          <span>
            <b>{actor}</b>
            <span>{section}</span>
          </span>
        </span>
        <span className={s.badge + " " + a.badge} data-tone={tone}>
          {textFor(lang, e.outcome)}
        </span>
        <Icon decorative icon={icon_chevron_right} />
      </button>
    </li>
  );
}
export function Journal({ ctx }: { ctx: Context }) {
  const {
    lang,
    data,
    view: { query: q, screen },
    go,
    back,
    refresh,
    tenant,
  } = ctx;
  const l = copy[lang],
    sections = screen === "sections",
    chronology = !!q.historyOf;
  const [search, input] = useState(q.search ?? "");
  const ref = useRef<HTMLInputElement>(null);
  const page = q.page ?? 1,
    pages = Math.ceil(data.total / auditPageSize),
    offset = (page - 1) * auditPageSize;
  const summary = conditions(ctx),
    filtered = !!(summary || q.from || q.through);
  const tab = q.deviations
    ? "deviations"
    : sections || q.section
      ? "sections"
      : "log";
  const title = q.section
    ? name(lang, q.section)
    : sections
      ? l.sections
      : q.deviations
        ? l.deviations
        : l.all;
  const pick = (action: "log" | "deviations" | "sections") =>
    go(
      {
        ...q,
        section: undefined,
        deviations: action === "deviations",
        page: 1,
      },
      action === "sections" ? "sections" : "log",
    );
  const find = () =>
    go({ ...q, page: 1, search: search.trim() || undefined }, screen, true);
  useEffect(() => {
    if (q.search) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [q.search]);
  const prev = () => go({ ...q, page: page - 1 }),
    next = () => go({ ...q, page: page + 1 });
  const download = (
    <button
      data-primary=""
      data-export=""
      disabled={!data.total}
      onClick={() => go(q, "export")}
    >
      {l.download}
    </button>
  );
  return (
    <>
      {chronology ? (
        <Top back={l.back} go={back} title={l.history} subtitle={l.oldFirst}>
          {download}
        </Top>
      ) : (
        <div className={s.top}>
          <div className={s.head + " " + a.title}>
            <div>
              <h1>{l.title}</h1>
              <p>
                {l.sub} · <a href="#events">{l.eventsView}</a>
              </p>
            </div>
            {download}
          </div>
        </div>
      )}
      {!chronology && (
        <>
          <div
            className={s.tabs + " " + a.tabs}
            role="group"
            aria-label={l.title}
          >
            <button
              data-view="log"
              aria-pressed={tab === "log"}
              onClick={() => pick("log")}
            >
              <span>{l.log}</span>
              <span className={s.mini}>{l.brief}</span>
            </button>
            <button
              data-view="deviations"
              aria-pressed={tab === "deviations"}
              onClick={() => pick("deviations")}
            >
              {l.deviations}
            </button>
            <button
              data-view="sections"
              aria-pressed={tab === "sections"}
              onClick={() => pick("sections")}
            >
              {l.sections}
            </button>
          </div>
          <div className={a.controls}>
            <form
              role="search"
              className={a.search}
              onSubmit={(e) => {
                e.preventDefault();
                find();
              }}
            >
              <button type="submit" aria-label={l.search}>
                <Icon decorative icon={icon_search} />
              </button>
              <input
                ref={ref}
                type="search"
                maxLength={120}
                aria-label={l.search}
                placeholder={l.search}
                value={search}
                onChange={(e) => {
                  const v = e.target.value;
                  input(v);
                  if (!v && q.search)
                    go({ ...q, search: undefined, page: 1 }, screen, true);
                }}
              />
              <span className={a.short} aria-hidden="true">
                {l.mobileSearch}
              </span>
            </form>
            <button
              className={a.drop}
              data-period=""
              onClick={() => go(q, "period")}
            >
              <span>{period(lang, q)}</span>
              <Icon decorative icon={icon_chevron_up} />
            </button>
            <button
              className={a.drop}
              data-filters=""
              onClick={() => go(q, "filters")}
            >
              <span>{l.filters}</span>
              <Icon decorative icon={icon_chevron_up} />
            </button>
          </div>
          {data.hasNew && (
            <div className={s.result}>
              <span>{l.newerData}</span>
              <button onClick={refresh}>{l.refresh}</button>
            </div>
          )}
          {filtered && (
            <div className={s.result}>
              <small>{summary}</small>
              <button className={s.link} onClick={() => go({})}>
                {l.reset}
              </button>
            </div>
          )}
        </>
      )}
      <div className={s.result}>
        <h2>
          {chronology ? join(data.events[0]?.document, l.entries) : title}
        </h2>
        <small data-total="" aria-live="polite">
          {data.events.length
            ? [offset + 1, offset + data.events.length].join("–") +
              " " +
              l.of +
              " " +
              data.total
            : data.total}
        </small>
      </div>
      {sections ? (
        <div className={a.block}>
          {auditSections.map((section) => (
            <Row
              key={section}
              title={name(lang, section)}
              go={() => go({ ...q, section, page: 1 })}
            >
              <span className={s.badge}>
                {data.sections.find((r) => r.section === section)?.count ?? 0}
              </span>
            </Row>
          ))}
        </div>
      ) : !data.events.length ? (
        <div className={s.card} role="status">
          <h2>{filtered ? l.noMatch : l.empty}</h2>
          <button onClick={refresh}>{l.refresh}</button>
        </div>
      ) : (
        <div className={a.list}>
          <div className={a.columns} aria-hidden="true">
            <span>{l.time}</span>
            <span>{l.what}</span>
            <span>{l.where}</span>
            <span>{l.who}</span>
            <span>{l.outcome}</span>
          </div>
          <ol start={offset + 1}>
            {data.events.map((e) => (
              <EventRow
                key={e.id}
                e={e}
                lang={lang}
                open={() => go({ entryId: e.id, asOf: data.asOf })}
              />
            ))}
          </ol>
        </div>
      )}
      {!sections && pages > 1 && (
        <div className={a.paging}>
          {page > 1 && (
            <button data-prev="" onClick={prev}>
              <Icon decorative icon={icon_chevron_left} />
              {chronology ? l.back : l.newer}
            </button>
          )}
          <small>
            <span>{l.page} </span>
            {page} {l.of} {pages}
          </small>
          {page < pages && (
            <button data-next="" onClick={next}>
              {chronology ? l.next : l.older}
              <Icon decorative icon={icon_chevron_right} />
            </button>
          )}
        </div>
      )}
      {q.deviations && (
        <Hint title={l.deviations}>
          <p>{l.findings}</p>
          <Link prefetch={false} href={"/requests?tenant=" + tenant}>
            {l.checks}
          </Link>
        </Hint>
      )}
    </>
  );
}
