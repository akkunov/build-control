"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  assignmentSchema,
  type Assignment,
} from "@build-control/contracts/access";
import { AuthInterruption } from "../login/auth-request";
import { loadChoices, type Choices } from "./records";
import {
  supports,
  sameScope,
  periodState,
  type Binding,
  type Member,
  type Person,
  type Policy,
  type Resource,
} from "./access-model";
import {
  Top,
  Steps,
  Hint,
  PolicySummary,
  type Context,
  location,
} from "./parts";
import { PolicyFields, blankPolicy } from "./policy-fields";
import type { Save } from "./panel";
import s from "./panel.module.css";

type Props = {
  ctx: Context;
  person: Person;
  initialRole: Member["role"];
  target: Binding | undefined;
  rule: boolean;
  save: Save;
  denied: () => void;
  reload: () => void;
  close: () => void;
  backList: () => void;
};
function key(r: Resource) {
  return r.kind + ":" + r.id;
}
export function Editor({
  ctx,
  person,
  initialRole: role,
  target,
  rule,
  save,
  close,
  denied,
  reload,
  backList,
}: Props) {
  const { data, l, tenant } = ctx;
  const resources = data.resources.filter((r) => supports(role, r.kind));
  const [selected, select] = useState(
    target ? target.kind + ":" + target.resourceId : "",
  );
  const resource = resources.find((r) => key(r) === selected);
  const current =
    resource &&
    data.assignments.find((a) =>
      sameScope(a, {
        membershipId: person.id,
        role,
        kind: resource.kind,
        resourceId: resource.id,
      }),
    );
  const [policies, set] = useState<Policy[]>(target?.policies ?? []);
  const [reason, note] = useState("");
  const [review, confirm] = useState<Assignment>();
  const [error, fail] = useState<
    "invalid" | "dateError" | "retryCommand" | "unavailable"
  >();
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const [choices, update] = useState<Choices>();
  const [failed, retry] = useState(false);
  const [request, refresh] = useState(0);
  const needCatalog = policies.some((p) => p.subject !== "scope");
  const onDeny = useRef(denied);
  useEffect(() => {
    onDeny.current = denied;
  }, [denied]);
  useEffect(() => {
    if (!needCatalog || choices) return;
    const c = new AbortController();
    void loadChoices(tenant, c.signal)
      .then((items) => {
        if (!c.signal.aborted) update(items);
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if (
          e instanceof AuthInterruption &&
          (e.state === "denied" || e.state === "expired")
        )
          onDeny.current();
        else retry(true);
      });
    return () => c.abort();
  }, [tenant, choices, needCatalog, request]);
  const responsible =
    role === "ENG" &&
    resource?.kind === "project" &&
    data.foremen.get(resource.id) === person.id;
  const others = person.grants.filter((a) => a !== current);
  const subtitle = person.label + " · " + l[role];
  function change(value: string) {
    const binding = data.assignments.find(
      (a) =>
        a.membershipId === person.id &&
        a.role === role &&
        a.kind + ":" + a.resourceId === value,
    );
    select(value);
    set(binding?.active ? binding.policies : []);
    note("");
    fail(undefined);
  }
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resource || busy) return;
    const active =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !==
      "revoke";
    if (
      active &&
      policies.some(
        (p) =>
          Date.parse(p.from) >= Date.parse(p.until) ||
          periodState(p, Date.now()) === "noOverlap",
      )
    ) {
      fail("dateError");
      return;
    }
    const parsed = assignmentSchema.safeParse({
      tenantId: tenant,
      membershipId: person.id,
      role,
      kind: resource.kind,
      resourceId: resource.id,
      expectedVersion: current?.version ?? 0,
      generation: current?.generation ?? null,
      commandKey: crypto.randomUUID(),
      active,
      reason,
      policies: active ? policies : [],
    });
    if (!parsed.success) {
      fail("invalid");
      return;
    }
    fail(undefined);
    confirm(parsed.data);
  }
  async function submit(command: Assignment) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const result = await save(command);
      if (result) fail(result);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  if (review && resource) {
    const uncertain = error === "retryCommand";
    const back = () => {
      if (!busy) {
        fail(undefined);
        confirm(undefined);
      }
    };
    return (
      <>
        <Top
          title={review.active ? l.confirm : l.revokeTitle}
          subtitle={subtitle}
          back={uncertain ? l.retry : l.place}
          go={uncertain ? reload : back}
        />
        <Steps step={2} l={l} />
        <div className={s.split}>
          <section>
            <h2>{l.direct}</h2>
            <div className={s.card}>
              <div>
                <small>{l[resource.kind]}</small>
                <b>{resource.label}</b>
              </div>
              <div>
                <small>
                  {l.before} · {l.version} {review.expectedVersion}
                </small>
                <b>{current?.active ? l.active : l.noAccess}</b>
                {current?.policies.map((p, i) => (
                  <PolicySummary
                    key={i}
                    p={p}
                    l={l}
                    choices={choices}
                    language={ctx.language}
                  />
                ))}
              </div>
              <div>
                <small>{l.after}</small>
                <b>{review.active ? l.active : l.inactive}</b>
                {review.policies.map((p, i) => (
                  <PolicySummary
                    key={i}
                    p={p}
                    l={l}
                    choices={choices}
                    language={ctx.language}
                  />
                ))}
              </div>
            </div>
            <div className={s.card}>
              <small>{l.reason}</small>
              <b>{review.reason}</b>
            </div>
          </section>
          <section>
            <h2>{l.summary}</h2>
            {responsible && <div className={s.warning}>{l.retained}</div>}
            {!review.active && <div className={s.warning}>{l.removal}</div>}
            <Hint>{l.only}</Hint>
            {others.length > 0 && (
              <div className={s.card}>
                {others.map((a) => (
                  <span key={a.generation}>
                    {l[a.role]} · {location(data, a, l.limited)}
                  </span>
                ))}
              </div>
            )}
            {current?.policies.length && review.active ? (
              <Hint>{l.keep}</Hint>
            ) : null}
            {error && <p role="alert">{l[error]}</p>}
            {(!error || uncertain) && (
              <button
                disabled={busy}
                data-confirm=""
                data-primary=""
                data-danger={!review.active}
                onClick={() => void submit(review)}
              >
                {busy
                  ? l.saving
                  : uncertain
                    ? l.confirmAction
                    : !review.active
                      ? l.revoke
                      : current?.active
                        ? l.save
                        : l.grantAccess}
              </button>
            )}
            {uncertain || error === "unavailable" ? (
              <button disabled={busy} onClick={reload}>
                {l.retry}
              </button>
            ) : (
              <>
                <button disabled={busy} onClick={close}>
                  {l.cancel}
                </button>
                <button disabled={busy} className={s.link} onClick={back}>
                  {l.edit}
                </button>
              </>
            )}
          </section>
        </div>
      </>
    );
  }
  return (
    <>
      <Top
        title={rule ? l.newRule : target ? l.change : l.place}
        subtitle={subtitle}
        back={person.label}
        go={close}
      />
      <Steps l={l} step={1} />
      <form
        className={s.group}
        onSubmit={prepare}
        onChange={() => fail(undefined)}
        data-editor=""
      >
        <div className={s.card}>
          <label>
            {l.scope}
            <select
              required
              aria-label={l.scope}
              value={selected}
              onChange={(e) => change(e.target.value)}
            >
              <option value="">{l.choose}</option>
              {resources.map((r) => (
                <option key={key(r)} value={key(r)}>
                  {l[r.kind]} · {r.label}
                </option>
              ))}
            </select>
          </label>
          {!resources.length && <p role="status">{l.noResources}</p>}
          {resource && (
            <small>
              {l.version} {current?.version ?? 0} ·{" "}
              {current?.active ? l.active : l.noAccess}
            </small>
          )}
        </div>
        {responsible && <div className={s.warning}>{l.retained}</div>}
        {resource && (
          <>
            <h2>{l.accessRules}</h2>
            {needCatalog &&
              !choices &&
              (failed ? (
                <>
                  <p role="alert">{l.error}</p>
                  <button
                    type="button"
                    onClick={() => {
                      retry(false);
                      refresh(request + 1);
                    }}
                  >
                    {l.retry}
                  </button>
                </>
              ) : (
                <p role="status">{l.loading}</p>
              ))}
            {policies.map((p, i) => (
              <PolicyFields
                key={selected + p.subject + i}
                resource={resource}
                choices={choices}
                p={p}
                ctx={ctx}
                index={i}
                update={(value) =>
                  set(policies.map((x, j) => (j === i ? value : x)))
                }
                remove={() => set(policies.filter((_, j) => j !== i))}
              />
            ))}
            <div className={s.pair}>
              <button
                type="button"
                disabled={policies.length >= 64}
                onClick={() => set([...policies, blankPolicy(true)])}
              >
                {l.scopePolicy}
              </button>
              <button
                type="button"
                disabled={policies.length >= 64}
                onClick={() => set([...policies, blankPolicy(false)])}
              >
                {l.add}
              </button>
            </div>
            {current?.policies.length &&
            current.policies.length > policies.length ? (
              <Hint>{l.keep}</Hint>
            ) : null}
            <label>
              {l.reason}
              <input
                required
                maxLength={500}
                placeholder={l.reasonHint}
                value={reason}
                onChange={(e) => note(e.target.value)}
              />
            </label>
            {error && <p role="alert">{l[error]}</p>}
            <button
              data-primary=""
              type="submit"
              value="save"
              disabled={(needCatalog && !choices) || (rule && !policies.length)}
            >
              {l.next}
            </button>
            {current?.active && (
              <button type="submit" value="revoke" data-revoke="">
                {l.revoke}
              </button>
            )}
          </>
        )}
        <div className={s.pair}>
          <button type="button" onClick={close}>
            {l.cancel}
          </button>
          <button className={s.link} type="button" onClick={backList}>
            {l.close}
          </button>
        </div>
      </form>
    </>
  );
}
