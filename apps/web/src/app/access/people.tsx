import Link from "next/link";
import { useState } from "react";
import { Icon } from "@build-control/ui";
import {
  icon_chevron_right,
  icon_history,
  icon_shield_check,
} from "@build-control/ui/icons";
import { role } from "@build-control/contracts/access";
import {
  Avatar,
  Hint,
  Row,
  Search,
  Top,
  location,
  type Context,
} from "./parts";
import type { Person, Member, Binding } from "./access-model";
import s from "./panel.module.css";

export function People({
  ctx,
  pick,
  select,
  admin,
}: {
  ctx: Context;
  pick: boolean;
  select: (p: Person) => void;
  admin: () => void;
}) {
  const { l, people, data } = ctx;
  const [query, search] = useState(""),
    [filter, setFilter] = useState(""),
    [status, setStatus] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const rows = people.flatMap((p) => {
    if ((filter && !p.roles.some((r) => r === filter)) || (pick && !p.active))
      return [];
    const roles = p.roles.map((r) => l[r]).join(", ");
    const locations = [
      ...new Set([
        ...(p.roles.includes("DIR") ? [l.organizationWide] : []),
        ...p.responsible.map((r) => r.label),
        ...p.grants.map((a) => location(data, a, l.limited)),
      ]),
    ];
    const state = !p.active
      ? "locked"
      : !locations.length
        ? "unassigned"
        : "enabled";
    if (status && (status === "enabled" ? !p.active : status !== state))
      return [];
    if (
      term &&
      ![p.label, roles, ...locations].some((x) =>
        x.toLocaleLowerCase().includes(term),
      )
    )
      return [];
    return [
      {
        person: p,
        roles,
        where: locations.join(", ") || l.noAccess,
        state,
      } as const,
    ];
  });
  return (
    <>
      <div className={s.filters}>
        <Search
          label={l.search}
          placeholder={l.find}
          value={query}
          set={search}
        />
        <select
          aria-label={l.role}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">{l.allRoles}</option>
          {role.options.map((r) => (
            <option key={r} value={r}>
              {l[r]}
            </option>
          ))}
        </select>
        <select
          aria-label={l.status}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{l.allStates}</option>
          <option value="enabled">{l.enabled}</option>
          <option value="unassigned">{l.unassigned}</option>
          {!pick && <option value="locked">{l.locked}</option>}
        </select>
      </div>
      <div className={s.result}>
        <h2 aria-live="polite">
          {l.found} · {rows.length}
        </h2>
        {(query || filter || status) && (
          <button
            className={s.link}
            onClick={() => {
              search("");
              setFilter("");
              setStatus("");
            }}
          >
            {l.reset}
          </button>
        )}
      </div>
      {rows.length ? (
        <div className={s.box}>
          <div className={s.columns} aria-hidden="true">
            <span>{l.employee}</span>
            <span>{l.role}</span>
            <span>{l.locations}</span>
            <span>{l.status}</span>
          </div>
          <ul data-people="">
            {rows.map(({ person: p, roles, where, state }) => (
              <li key={p.id}>
                <button
                  className={s.person}
                  onClick={() => select(p)}
                  data-state={state}
                  aria-label={
                    l.open +
                    " · " +
                    p.label +
                    " · " +
                    roles +
                    " · " +
                    where +
                    " · " +
                    l[state]
                  }
                >
                  <span className={s.name}>
                    <Avatar name={p.label} />
                    <b>{p.label}</b>
                  </span>
                  <span className={s.role}>{roles}</span>
                  <span className={s.where}>{where}</span>
                  <span className={s.mini}>
                    {roles} · {where}
                  </span>
                  <span className={s.badge} data-tone={state}>
                    {l[state]}
                  </span>
                  <Icon decorative icon={icon_chevron_right} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={s.card}>{l.noMatch}</p>
      )}
      <button className={s.link} data-admin="" onClick={admin}>
        {l.missing}
      </button>
    </>
  );
}
export function Profile({
  ctx,
  person: p,
  go,
  edit,
  rights,
  history,
}: {
  ctx: Context;
  person: Person;
  go: () => void;
  edit: (r: Member["role"], a?: Binding) => void;
  rights: (r: Member["role"]) => void;
  history: () => void;
}) {
  const { l, data, tenant } = ctx;
  const [role, set] = useState(p.roles[0]!);
  const current = p.grants.filter((a) => a.role === role);
  return (
    <>
      <Top
        title={p.label}
        subtitle={p.roles.map((r) => l[r]).join(" · ")}
        back={l.people}
        go={go}
      />
      {p.roles.length > 1 && (
        <div className={s.tabs} aria-label={l.roles} role="group">
          {p.roles.map((r) => (
            <button aria-pressed={r === role} key={r} onClick={() => set(r)}>
              {l[r]}
            </button>
          ))}
        </div>
      )}
      {!p.active && <Hint title={l.locked}>{l.admin}</Hint>}
      <div className={s.split}>
        <section>
          <h2>{l.direct}</h2>
          {current.length ? (
            <div className={s.box}>
              {current.map((a) =>
                p.active ? (
                  <Row
                    key={a.generation}
                    title={location(data, a, l.limited)}
                    detail={
                      l[a.kind] +
                      " · " +
                      l.policyTitle +
                      " · " +
                      a.policies.length
                    }
                    go={() => edit(role, a)}
                  >
                    <span className={s.badge} data-tone="enabled">
                      {l.active}
                    </span>
                  </Row>
                ) : (
                  <p className={s.card} key={a.generation}>
                    {location(data, a, l.limited)}
                  </p>
                ),
              )}
            </div>
          ) : (
            <div className={s.card}>
              {role === "DIR" ? l.organizationWide : l.unassigned}
            </div>
          )}
          {role === "ENG" && p.responsible.length > 0 && (
            <>
              <h2>{l.responsible}</h2>
              <div className={s.card}>
                {p.responsible.map((r) => (
                  <Link
                    key={r.id}
                    prefetch={false}
                    href={"/projects?tenant=" + tenant + "&project=" + r.id}
                  >
                    {r.label}
                  </Link>
                ))}
                <p>{l.retained}</p>
              </div>
            </>
          )}
          {p.active && (
            <button data-primary="" onClick={() => edit(role)}>
              {l.grantAccess}
            </button>
          )}
        </section>
        <section>
          <h2>{l.checking}</h2>
          <Row
            icon={icon_shield_check}
            title={l.roleTitle}
            detail={l[role]}
            go={() => rights(role)}
          />
          <Row
            icon={icon_history}
            title={l.logTitle}
            detail={p.label}
            go={history}
          />
          <Hint title={l.protection}>{l.explanation}</Hint>
        </section>
      </div>
    </>
  );
}
