"use client";
import { useState, useRef, type FormEvent } from "react";
import { Button } from "@build-control/ui";
import {
  actions,
  scopeActions,
  type ScopePolicy,
  assignmentSchema,
  type Assignment,
  type Directory,
  type Delegation,
} from "@build-control/contracts/access";
import type { AccessLabels } from "@build-control/i18n/messages";
type Member = Directory["members"][number];
const dates = ["from", "until", "periodStart", "periodEnd"] as const;
const fields = ["basis", "material", "unit", "absolute", "percent"] as const;
const emptyPolicy = (): Delegation => ({
  action: "approveDemand",
  effect: "allow",
  subject: "material",
  material: "",
  basis: "",
  unit: "",
  absolute: "",
  percent: "",
  from: "",
  until: "",
  periodStart: "",
  periodEnd: "",
  crossProject: false,
});
export function Editor({
  member,
  data,
  labels: l,
  tenant,
  save,
  close,
}: {
  member: Member;
  data: Directory;
  labels: AccessLabels;
  tenant: string;
  save: (command: Assignment) => Promise<void>;
  close: () => void;
}) {
  const resources = data.resources.filter(
    (s) =>
      member.role === "DIR" ||
      { ENG: "project", BRG: "crew", WH: "warehouse" }[member.role] === s.kind,
  );
  const [selection, select] = useState("");
  const resource = resources.find((r) => r.kind + ":" + r.id === selection);
  const current = data.assignments.find(
    (a) =>
      a.membershipId === member.id &&
      a.role === member.role &&
      a.kind === resource?.kind &&
      a.resourceId === resource.id,
  );
  const [policies, setPolicies] = useState<Delegation[]>([]);
  const [scopeRules, setScopeRules] = useState<ScopePolicy[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const last = useRef({ payload: "", key: "" });
  function selectResource(value: string) {
    select(value);
    const old = data.assignments.find(
      (a) =>
        a.membershipId === member.id &&
        a.role === member.role &&
        a.kind + ":" + a.resourceId === value,
    );
    setPolicies(old?.policies.filter((p) => p.subject !== "scope") ?? []);
    setScopeRules(old?.policies.filter((p) => p.subject === "scope") ?? []);
    setReason("");
    setInvalid(false);
  }
  function edit(index: number, change: Partial<Delegation>) {
    setPolicies((previous) =>
      previous.map((p, i) => (i === index ? { ...p, ...change } : p)),
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resource || busy) return;
    const active =
      new FormData(
        event.currentTarget,
        (event.nativeEvent as SubmitEvent).submitter,
      ).get("operation") !== "revoke";
    const payload = {
      tenantId: tenant,
      membershipId: member.id,
      role: member.role,
      kind: resource.kind,
      resourceId: resource.id,
      expectedVersion: current?.version ?? 0,
      generation: current?.generation ?? null,
      active,
      reason,
      policies: active ? [...policies, ...scopeRules] : [],
    };
    const canonical = JSON.stringify(payload);
    if (last.current.payload !== canonical)
      last.current = { payload: canonical, key: crypto.randomUUID() };
    const parsed = assignmentSchema.safeParse({
      ...payload,
      commandKey: last.current.key,
    });
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setBusy(true);
    try {
      await save(parsed.data);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>
          {member.label} · {l[member.role]}
        </legend>
        <label>
          {l.scope}
          <select
            required
            aria-label={l.scope}
            value={selection}
            onChange={(e) => selectResource(e.target.value)}
          >
            <option value="">—</option>
            {resources.map((r) => (
              <option key={r.kind + r.id} value={r.kind + ":" + r.id}>
                {l[r.kind]} · {r.label}
              </option>
            ))}
          </select>
        </label>
        {!resources.length && <p role="status">{l.noResources}</p>}
        {resource && (
          <>
            <p>
              {l.version} {current?.version ?? 0} ·{" "}
              {current?.active ? l.active : l.inactive}
            </p>
            {scopeRules.map((p, i) => {
              function change(update: Partial<ScopePolicy>) {
                setScopeRules((previous) =>
                  previous.map((rule, j) =>
                    j === i ? { ...rule, ...update } : rule,
                  ),
                );
              }
              return (
                <fieldset key={i}>
                  <legend>{l.scopePolicy}</legend>
                  <label>
                    {l.action}
                    <select
                      value={p.action}
                      onChange={(e) => {
                        const action = scopeActions.find(
                          (a) => a === e.target.value,
                        );
                        if (action) change({ action });
                      }}
                    >
                      {scopeActions.map((a) => (
                        <option key={a} value={a}>
                          {l[a]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l.effect}
                    <select
                      value={p.effect}
                      onChange={(e) =>
                        change({
                          effect: e.target.value === "allow" ? "allow" : "deny",
                        })
                      }
                    >
                      <option value="allow">{l.execute}</option>
                      <option value="deny">{l.deny}</option>
                    </select>
                  </label>
                  {(["from", "until"] as const).map((k) => (
                    <label key={k}>
                      {l[k]}
                      <input
                        type="datetime-local"
                        step="1"
                        required
                        value={p[k].replace(/Z$/, "")}
                        onChange={(e) =>
                          change({
                            [k]: e.target.value
                              ? new Date(e.target.value + "Z").toISOString()
                              : "",
                          })
                        }
                      />
                    </label>
                  ))}
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setScopeRules(scopeRules.filter((_, j) => j !== i))
                    }
                  >
                    {l.remove}
                  </Button>
                </fieldset>
              );
            })}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                setScopeRules([
                  ...scopeRules,
                  {
                    subject: "scope",
                    action: "approveStructure",
                    effect: "allow",
                    from: "",
                    until: "",
                  },
                ])
              }
            >
              {l.scopePolicy}
            </Button>
            {policies.map((p, i) => (
              <fieldset key={i}>
                <legend>
                  {l.policyTitle} {i + 1}
                </legend>
                <label>
                  {l.action}
                  <select
                    value={p.action}
                    onChange={(e) => {
                      const a = actions.find((a) => a === e.target.value);
                      if (a) edit(i, { action: a });
                    }}
                  >
                    {actions
                      .filter(
                        (a) =>
                          a !== "finance" &&
                          a !== "deletePosted" &&
                          a !== "writeOffOwnLoss",
                      )
                      .map((a) => (
                        <option key={a} value={a}>
                          {l[a]}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {l.effect}
                  <select
                    value={p.effect}
                    onChange={(e) =>
                      edit(i, {
                        effect: e.target.value === "deny" ? "deny" : "allow",
                      })
                    }
                  >
                    <option value="allow">{l.allow}</option>
                    <option value="deny">{l.deny}</option>
                  </select>
                </label>
                <label>
                  {l.subject}
                  <select
                    value={p.subject}
                    onChange={(e) =>
                      edit(i, {
                        subject:
                          e.target.value === "category"
                            ? "category"
                            : "material",
                      })
                    }
                  >
                    <option value="material">{l.material}</option>
                    <option value="category">{l.category}</option>
                  </select>
                </label>
                {fields.map((k) => (
                  <label key={k}>
                    {l[k]}
                    <input
                      required
                      value={p[k]}
                      onChange={(e) => edit(i, { [k]: e.target.value })}
                    />
                  </label>
                ))}
                {dates.map((k) => (
                  <label key={k}>
                    {l[k]}
                    <input
                      required
                      type="datetime-local"
                      step="1"
                      value={p[k].replace(/Z$/, "")}
                      onChange={(e) =>
                        edit(i, {
                          [k]: e.target.value
                            ? new Date(e.target.value + "Z").toISOString()
                            : "",
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={p.crossProject}
                    onChange={(e) =>
                      edit(i, { crossProject: e.target.checked })
                    }
                  />
                  {l.crossProjectFlag}
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    setPolicies(policies.filter((_, j) => j !== i))
                  }
                >
                  {l.remove}
                </Button>
              </fieldset>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPolicies([...policies, emptyPolicy()])}
            >
              {l.add}
            </Button>
            <label>
              {l.reason}
              <input
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <Button type="submit" name="operation" value="save">
              {current?.active ? l.save : l.grant}
            </Button>
            {current?.active && (
              <Button
                type="submit"
                name="operation"
                value="revoke"
                variant="secondary"
              >
                {l.revoke}
              </Button>
            )}
          </>
        )}
        {invalid && <p role="alert">{l.invalid}</p>}
        <Button variant="secondary" type="button" onClick={close}>
          {l.close}
        </Button>
      </fieldset>
    </form>
  );
}
