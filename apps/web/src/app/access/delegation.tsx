import { useState, useEffect } from "react";
import {
  icon_settings,
  icon_clipboard_list,
  icon_building_2,
  icon_warehouse,
} from "@build-control/ui/icons";
import type { Delegation } from "@build-control/contracts/access";
import {
  periodState,
  previewLimit,
  committedShare,
  type Binding,
  type Policy,
  type Estimate,
} from "./access-model";
import { Hint, Row, location, type Context } from "./parts";
import type { Copy } from "./labels";
import s from "./panel.module.css";
export function Delegations({
  ctx,
  edit,
  calculate,
  explain,
}: {
  ctx: Context;
  edit: (a: Binding) => void;
  calculate: (p?: Delegation) => void;
  explain: () => void;
}) {
  const { data, l, people } = ctx;
  const [now, set] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const rules = data.assignments.flatMap((a) =>
    a.active && people.some((p) => p.id === a.membershipId && p.active)
      ? a.policies.map((p, i) => ({ a, p, i, state: periodState(p, now) }))
      : [],
  );
  return (
    <div className={s.split}>
      <section>
        {(["ongoing", "later", "finished"] as const).map((g) => {
          const list = rules.filter((r) =>
            g === "ongoing"
              ? r.state === "live"
              : g === "later"
                ? r.state === "later"
                : r.state === "expired" || r.state === "noOverlap",
          );
          if (!list.length && g !== "ongoing") return null;
          return (
            <div key={g} className={s.group}>
              <h2>{l[g]}</h2>
              {list.length ? (
                <div className={s.box}>
                  {list.map(({ a, p, i, state }) => (
                    <div key={a.generation + i}>
                      <Row
                        icon={
                          a.kind === "warehouse"
                            ? icon_warehouse
                            : a.kind === "project"
                              ? icon_building_2
                              : icon_clipboard_list
                        }
                        title={l[p.action]}
                        detail={
                          people.find((m) => m.id === a.membershipId)?.label +
                          " · " +
                          l[a.role] +
                          " · " +
                          location(data, a, l.limited)
                        }
                        go={() => edit(a)}
                      >
                        <span
                          className={s.badge}
                          data-tone={p.effect === "deny" ? "unassigned" : state}
                        >
                          {p.effect === "deny" ? l.ban : l[state]}
                        </span>
                      </Row>
                      {p.subject !== "scope" &&
                        p.effect === "allow" &&
                        state === "live" && (
                          <button
                            className={s.link}
                            onClick={() => calculate(p)}
                          >
                            {l.check} · {p.absolute} {p.unit} · {p.percent}%
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className={s.card}>{l.empty}</p>
              )}
            </div>
          );
        })}
      </section>
      <section>
        <h2>{l.checking}</h2>
        <Row
          icon={icon_clipboard_list}
          title={l.check}
          detail={l.checkHintRule}
          go={() => calculate()}
        />
        <Row
          icon={icon_settings}
          title={l.decision}
          detail={l.decisionHint}
          go={explain}
        />
        <Hint title={l.directorWhen}>{l.directorHelp}</Hint>
      </section>
    </div>
  );
}
export function Calculator({
  l,
  rule,
  source,
  showUsage = false,
}: {
  l: Copy;
  source?: Pick<Estimate, "used" | "baseline" | "quantity">;
  showUsage?: boolean;
  rule?: Pick<Delegation, "absolute" | "percent" | "unit"> | undefined;
}) {
  const [values, set] = useState<Estimate>({
    baseline: source?.baseline ?? "",
    absolute: rule?.absolute ?? "",
    percent: rule?.percent ?? "",
    used: source?.used ?? "",
    quantity: source?.quantity ?? "",
  });
  const [show, calculate] = useState(false);
  const result = previewLimit(values);
  return (
    <form
      data-calculator=""
      className={s.group}
      onSubmit={(e) => {
        e.preventDefault();
        calculate(true);
      }}
    >
      <div className={s.card}>
        <h2>
          {l.preview}
          {rule?.unit && " · " + rule.unit}
        </h2>
        <div className={s.fields}>
          {(
            ["baseline", "absolute", "percent", "used", "quantity"] as const
          ).map((k) => (
            <label key={k}>
              {l[k]}
              <input
                required
                inputMode="decimal"
                name={k}
                readOnly={
                  (!!rule && (k === "absolute" || k === "percent")) ||
                  (!!source && k !== "quantity")
                }
                value={values[k]}
                onChange={(e) => {
                  calculate(false);
                  set({ ...values, [k]: e.target.value });
                }}
              />
            </label>
          ))}
        </div>
        <button type="submit" data-primary="">
          {l.run}
        </button>
      </div>
      {show &&
        (result ? (
          <div
            className={result.outcome === "within" ? s.success : s.warning}
            role="status"
          >
            <h2>{l[result.outcome]}</h2>
            {showUsage && (
              <>
                <div className={s.usage} aria-hidden="true">
                  <div
                    style={{
                      width: committedShare(values.used, result.cap) ?? "100%",
                    }}
                  />
                </div>
                <div className={s.pair}>
                  <div>
                    {l.baseline}
                    <b>
                      {values.baseline} + {values.percent} %
                    </b>
                  </div>
                  <div>
                    {l.absolute}
                    <b>{values.absolute}</b>
                  </div>
                  <div>
                    {l.used}
                    <b>{values.used}</b>
                  </div>
                  <div>
                    {l.quantity}
                    <b>{values.quantity}</b>
                  </div>
                </div>
              </>
            )}
            <div className={s.pair}>
              <div>
                {l.cap}
                <b data-cap="">{result.cap}</b>
              </div>
              <div>
                {l.left}
                <b data-left="">{result.left}</b>
              </div>
            </div>
          </div>
        ) : (
          <p role="alert">{l.badNumber}</p>
        ))}
      <Hint>{l.previewHint}</Hint>
    </form>
  );
}
export function policyWarning(p: Policy, l: Copy) {
  if (p.action === "writeOffOwnLoss") return l.independent;
  if (
    p.subject !== "scope" &&
    (p.crossProject || p.action === "transfer" || p.action === "crossProject")
  )
    return l.rulesHelp;
  return p.subject === "scope" ? l.only : l.ruleNotice;
}
