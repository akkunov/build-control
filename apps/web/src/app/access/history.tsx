import { useState, useMemo } from "react";
import type { Directory } from "@build-control/contracts/access";
import { type Context, Search, PolicySummary, Top } from "./parts";
import s from "./panel.module.css";
type Entry = Directory["history"][number];
function revisionKey(h: Entry, version: number) {
  return [h.membershipId, h.role, h.resourceId, version].join(":");
}
function operation(
  h: Entry,
  old: Entry | undefined,
): "revoked" | "changed" | "issued" {
  return !h.active ? "revoked" : old?.active ? "changed" : "issued";
}
export function Journal({
  ctx,
  subject,
  reset,
  filter,
}: {
  ctx: Context;
  subject: string;
  reset: () => void;
  filter: (id: string) => void;
}) {
  const { data, l, people, language } = ctx;
  const [query, set] = useState(""),
    [type, select] = useState("");
  const entries = useMemo(() => {
    const names = new Map(people.map((p) => [p.id, p.label]));
    const places = new Map(data.resources.map((r) => [r.id, r.label]));
    const versions = new Map(
      data.history.map((h) => [revisionKey(h, h.version), h]),
    );
    return data.history.map((h) => {
      const old = versions.get(revisionKey(h, h.version - 1));
      return {
        h,
        old,
        name: names.get(h.membershipId) ?? l.limited,
        place: places.get(h.resourceId) ?? l.limited,
        event: operation(h, old),
      };
    });
  }, [data, people, l.limited]);
  const all = entries.filter(({ h }) => !subject || h.membershipId === subject);
  const term = query.trim().toLocaleLowerCase();
  const rows = all.filter(
    ({ h, name, place, event }) =>
      (!type || event === type) &&
      [name, place, h.reason, l[h.role]].some((v) =>
        v.toLocaleLowerCase().includes(term),
      ),
  );
  const date = new Intl.DateTimeFormat(language === "ru" ? "ru-KG" : "ky-KG", {
    timeZone: "Asia/Bishkek",
    dateStyle: "medium",
    timeStyle: "short",
  });
  if (subject && !all.length)
    return (
      <>
        <Top title={l.limited} back={l.logTitle} go={reset} />
        <div className={s.warning}>
          <p role="status">{l.notVisible}</p>
          <p>
            {l.events} · {data.history.length}
          </p>
        </div>
        <button onClick={reset}>{l.backLog}</button>
      </>
    );
  return (
    <>
      {subject && (
        <button className={s.link} onClick={reset}>
          {l.backLog}
        </button>
      )}
      <div className={s.pair}>
        <Search label={l.query} placeholder={l.query} value={query} set={set} />
        <select
          aria-label={l.event}
          value={type}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{l.allEvents}</option>
          {(["issued", "changed", "revoked"] as const).map((x) => (
            <option key={x} value={x}>
              {l[x]}
            </option>
          ))}
        </select>
      </div>
      <h2>
        {l.found} · {rows.length}
      </h2>
      {rows.length ? (
        <div className={s.box}>
          {rows.map(({ h, old, name, place, event }, i) => {
            return (
              <details
                data-log-entry=""
                className={s.event}
                key={h.at + h.membershipId + i}
              >
                <summary>
                  <span>
                    <b>
                      {l[event]} · {name}
                    </b>
                    <small>
                      {l[h.role]} · {place}
                    </small>
                    <span>{h.reason}</span>
                  </span>
                  <time dateTime={h.at}>{date.format(new Date(h.at))}</time>
                </summary>
                <div className={s.card}>
                  <div className={s.pair}>
                    {old && (
                      <div>
                        <h3>
                          {l.previous} · {l.version} {old.version}
                        </h3>
                        {old.active ? l.active : l.inactive}
                        {old.policies.map((p, j) => (
                          <PolicySummary key={j} p={p} l={l} />
                        ))}
                      </div>
                    )}
                    <div>
                      <h3>
                        {l.result} · {l.version} {h.version}
                      </h3>
                      {h.active ? l.active : l.inactive}
                      {h.policies.map((p, j) => (
                        <PolicySummary key={j} p={p} l={l} />
                      ))}
                    </div>
                  </div>
                  {!subject && (
                    <button
                      className={s.link}
                      onClick={() => filter(h.membershipId)}
                    >
                      {l.logTitle} · {name}
                    </button>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <p className={s.card}>{l.empty}</p>
      )}
    </>
  );
}
