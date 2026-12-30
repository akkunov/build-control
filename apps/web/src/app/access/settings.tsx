import { useEffect, useState, useMemo } from "react";
import type { Delegation } from "@build-control/contracts/access";
import {
  directoryPeople,
  sameScope,
  type Binding,
  type Records,
  type Member,
  type Person,
} from "./access-model";
import type { Copy } from "./labels";
import {
  Steps,
  Top,
  Hint,
  PolicySummary,
  location,
  type Context,
} from "./parts";
import { People, Profile } from "./people";
import { Journal } from "./history";
import { Delegations, Calculator } from "./delegation";
import { Rights, Comparison } from "./rights";
import { Editor } from "./editor";
import type { Save, Change } from "./panel";
import s from "./panel.module.css";
type Tab = "people" | "roleTitle" | "policyTitle" | "logTitle";
type View =
  | { kind: "index" | "admin" | "decision" | "receipt" | "conflict" }
  | { kind: "pick"; rule: boolean }
  | { kind: "profile"; person: Person }
  | {
      kind: "edit";
      person: Person;
      role: Member["role"];
      target?: Binding | undefined;
      rule: boolean;
    }
  | { kind: "rights"; role: Member["role"] | "all" }
  | { kind: "calculator"; policy?: Delegation | undefined };

export function Settings({
  data,
  language,
  tenant,
  l,
  historyView,
  change,
  save,
  reload,
  denied,
}: {
  data: Records;
  language: "ru" | "ky";
  tenant: string;
  l: Copy;
  historyView: boolean;
  change?: Change;
  save: Save;
  reload: () => void;
  denied: () => void;
}) {
  const [tab, pick] = useState<Tab>(historyView ? "logTitle" : "people");
  const [view, set] = useState<View>({
    kind: change ? (change.conflict ? "conflict" : "receipt") : "index",
  });
  const [subject, filter] = useState("");
  const people = useMemo(() => directoryPeople(data), [data]);
  const ctx: Context = { l, language, tenant, data, people };
  useEffect(() => {
    if (!historyView) return;
    function sync() {
      filter(
        window.location.hash.startsWith("#member-")
          ? window.location.hash.slice(8)
          : "",
      );
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [historyView]);
  function log(id: string) {
    if (historyView)
      window.history.replaceState(
        window.history.state,
        "",
        "/access?view=history&tenant=" +
          tenant +
          (id ? "#member-" + encodeURIComponent(id) : ""),
      );
    pick("logTitle");
    filter(id);
    set({ kind: "index" });
  }
  function go(t: Tab) {
    if (t === "logTitle") {
      log("");
      return;
    }
    if (historyView && window.location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    filter("");
    pick(t);
    set({ kind: "index" });
  }
  const back = () => set({ kind: "index" });
  const profile = (person: Person) => set({ kind: "profile", person });
  const choose = (role: Member["role"] | "all") =>
    set({ kind: "rights", role });
  const users = () => go("people");
  const admin = () => set({ kind: "admin" });
  const showEditor = (
    person: Person,
    role: Member["role"],
    target?: Binding,
    rule = false,
  ) => set({ kind: "edit", person, role, target, rule });
  if (change && (view.kind === "receipt" || view.kind === "conflict")) {
    const c = change.command,
      p = people.find((x) => x.id === c.membershipId),
      a = data.assignments.find((x) => sameScope(x, c));
    const conflict = view.kind === "conflict";
    const label = location(data, c, l.limited);
    const updated = data.history.find(
      (h) =>
        h.membershipId === c.membershipId &&
        h.role === c.role &&
        h.resourceId === c.resourceId &&
        h.version === a?.version,
    );
    return (
      <>
        <Top
          title={
            conflict
              ? l.operation
              : !c.active
                ? l.revoked
                : change.wasActive
                  ? l.changed
                  : l.issued
          }
          subtitle={(p?.label ?? l.limited) + " · " + l[c.role]}
          back={l.people}
          go={users}
        />
        {conflict ? (
          <>
            <div role="alert" className={s.warning}>
              <b>{l.conflict}</b>
              {l.checkingVersion}
            </div>
            <div className={s.pair}>
              <div className={s.card}>
                <h2>
                  {l.attempt} · {l.version} {c.expectedVersion}
                </h2>
                <b>
                  {label} · {c.active ? l.active : l.inactive}
                </b>
                <p>{c.reason}</p>
                {c.policies.map((x, i) => (
                  <PolicySummary key={i} p={x} l={l} />
                ))}
              </div>
              <div className={s.card}>
                <h2>
                  {l.actual} · {l.version} {a?.version ?? 0}
                </h2>
                <b>
                  {label} · {a?.active ? l.active : l.inactive}
                </b>
                <p>{updated?.reason}</p>
                {a?.policies.map((x, i) => (
                  <PolicySummary key={i} p={x} l={l} />
                ))}
              </div>
            </div>
            {p?.active && a && (
              <button data-primary="" onClick={() => showEditor(p, c.role, a)}>
                {l.again}
              </button>
            )}
            <button onClick={reload}>{l.retry}</button>
          </>
        ) : (
          <>
            <div className={s.success} role="status">
              <b>{label}</b>
              <p>{l.saved}</p>
            </div>
            <div className={s.card}>
              <h2>{l.details}</h2>
              <b>
                {l[c.kind]} · {label}
              </b>
              <span>
                {l.reason} · {c.reason}
              </span>
              {c.policies.map((x, i) => (
                <PolicySummary key={i} p={x} l={l} />
              ))}
            </div>
            {p && (
              <div className={s.pair}>
                <button onClick={() => profile(p)}>{l.toCard}</button>
                {p.active && a?.active && (
                  <button onClick={() => showEditor(p, c.role, a)}>
                    {l.change}
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <button onClick={() => log(c.membershipId)}>{l.logTitle}</button>
        <button data-primary="" onClick={users}>
          {l.back}
        </button>
      </>
    );
  }
  if (view.kind === "admin")
    return (
      <>
        <Top title={l.missing} back={l.people} go={users} />
        <Hint title={l.accounts}>{l.admin}</Hint>
        <button data-primary="" onClick={reload}>
          {l.retry}
        </button>
      </>
    );
  if (view.kind === "profile")
    return (
      <Profile
        ctx={ctx}
        person={view.person}
        go={users}
        edit={(role, a) =>
          showEditor(view.person, role, a, tab === "policyTitle")
        }
        rights={choose}
        history={() => log(view.person.id)}
      />
    );
  if (view.kind === "edit")
    return (
      <Editor
        ctx={ctx}
        person={view.person}
        initialRole={view.role}
        target={view.target}
        rule={view.rule}
        save={save}
        denied={denied}
        reload={reload}
        close={() => profile(view.person)}
        backList={back}
      />
    );
  if (view.kind === "pick")
    return (
      <>
        <Top title={view.rule ? l.newRule : l.who} back={l[tab]} go={back} />
        <Steps l={l} step={0} />
        <People
          ctx={ctx}
          pick
          select={(p) =>
            p.roles.length > 1
              ? profile(p)
              : showEditor(p, p.roles[0]!, undefined, view.rule)
          }
          admin={admin}
        />
      </>
    );
  if (view.kind === "rights")
    return (
      <>
        <Top
          title={view.role === "all" ? l.compareAll : l[view.role]}
          subtitle={
            view.role === "all" ? l.compareHint : l[`scope${view.role}`]
          }
          back={l.roleTitle}
          go={() => go("roleTitle")}
        />
        <Comparison
          ctx={ctx}
          selected={view.role}
          choose={choose}
          users={users}
        />
      </>
    );
  if (view.kind === "calculator")
    return (
      <>
        <Top title={l.check} back={l.policyTitle} go={back} />
        <Calculator l={l} rule={view.policy} />
      </>
    );
  if (view.kind === "decision")
    return (
      <>
        <Top title={l.decision} back={l.policyTitle} go={back} />
        <Hint title={l.independent}>{l.rulesHelp}</Hint>
        <div className={s.card}>{l.ruleNotice}</div>
        <button onClick={() => go("roleTitle")}>{l.roleTitle}</button>
      </>
    );
  const tabs = {
    people: [l.compact, l.peopleHint],
    roleTitle: [l.roleShort, l.roleHint],
    policyTitle: [l.policyTitle, l.rulesHint],
    logTitle: [l.history, l.logHint],
  } as const;
  const limited =
    tab === "logTitle" &&
    subject &&
    !data.history.some((h) => h.membershipId === subject);
  return (
    <>
      {!limited && (
        <>
          <Top
            title={l[tab]}
            subtitle={tabs[tab][1]}
            back={l.settings}
            go={
              tab === "people"
                ? () => {
                    window.location.assign("/home?tenant=" + tenant);
                  }
                : users
            }
          >
            {(tab === "people" || tab === "policyTitle") && (
              <button
                data-primary=""
                data-pick=""
                onClick={() =>
                  set({ kind: "pick", rule: tab === "policyTitle" })
                }
              >
                {tab === "people" ? l.grantAccess : l.newRule}
              </button>
            )}
          </Top>
          <nav className={s.tabs} data-tabs="" aria-label={l.title}>
            {(Object.keys(tabs) as Tab[]).map((t) => (
              <button
                key={t}
                data-tab={t}
                aria-pressed={t === tab}
                onClick={() => go(t)}
              >
                <span>{l[t]}</span>
                <span className={s.mini}>{tabs[t][0]}</span>
              </button>
            ))}
          </nav>
        </>
      )}
      {tab === "people" && (
        <People ctx={ctx} pick={false} select={profile} admin={admin} />
      )}
      {tab === "roleTitle" && (
        <Rights ctx={ctx} choose={choose} users={users} />
      )}
      {tab === "policyTitle" && (
        <Delegations
          ctx={ctx}
          edit={(a) => {
            const p = people.find((x) => x.id === a.membershipId);
            if (p?.active) showEditor(p, a.role, a);
          }}
          calculate={(policy) => set({ kind: "calculator", policy })}
          explain={() => set({ kind: "decision" })}
        />
      )}
      {tab === "logTitle" && (
        <Journal
          ctx={ctx}
          subject={subject}
          reset={() => log("")}
          filter={log}
        />
      )}
    </>
  );
}
