import { Hint } from "../access/parts";
import { Calculator } from "../access/delegation";
import { stamp, period, type Context, type Rule } from "./model";
import { HelpRows } from "./help-rows";
import s from "../access/panel.module.css";
import css from "./powers.module.css";

export function Rules({
  ctx,
  rules,
  historical = false,
}: {
  ctx: Context;
  rules: Rule[];
  historical?: boolean;
}) {
  const { l, data, language } = ctx;
  return rules.length ? (
    <div className={s.box}>
      {rules.map((r, i) => {
        const limit = r.limit,
          state = period(r, data.at);
        const active = r.effect === "allow" && state === "live";
        return (
          <details key={i} className={css.detail}>
            <summary>
              <b>{l[r.action]}</b>
              <small>
                {r.effect === "allow" ? l.allowed : l.prohibited}
                {historical ? "" : " · " + l[state]}
              </small>
            </summary>
            <div className={s.group}>
              <div>
                <small>
                  {l.valid} · {l.city}
                </small>
                {stamp(r.from, language)} — {stamp(r.until, language)}
              </div>
              {limit && (
                <>
                  <div>
                    <small>{l.period}</small>
                    {stamp(limit.periodStart, language)} —{" "}
                    {stamp(limit.periodEnd, language)}
                  </div>
                  <div>
                    <small>
                      {r.subject === "material" ? l.materialName : l.category}
                    </small>
                    {limit.absolute} {limit.unit} · {limit.percent} %
                  </div>
                  <span>
                    {l.crossProjectFlag} ·{" "}
                    {limit.crossProject ? l.allowed : l.prohibited}
                  </span>
                  {!historical && active && r.action === "approveDemand" && (
                    <Calculator l={l} rule={limit} showUsage />
                  )}
                </>
              )}
              {!historical && !active && <p>{l.noDelegation}</p>}
            </div>
          </details>
        );
      })}
    </div>
  ) : (
    <Hint>{l.noRule}</Hint>
  );
}

const kinds = [
  "RESPONSIBLE",
  "REPLACED",
  "GRANTED",
  "CHANGED",
  "REVOKED",
] as const;
export function History({ ctx }: { ctx: Context }) {
  const { data, view, l, language, go } = ctx;
  const last = data.history.at(-1);
  return (
    <div className={s.split}>
      <section>
        <div className={s.fields}>
          <label>
            {l.bySite}
            <select
              value={view.projectId ?? ""}
              onChange={(e) =>
                go({
                  ...view,
                  projectId: e.target.value || undefined,
                  before: undefined,
                })
              }
            >
              <option value="">{l.allSites}</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l.chooseKind}
            <select
              value={view.kind ?? ""}
              onChange={(e) =>
                go({
                  ...view,
                  kind: kinds.find((k) => k === e.target.value),
                  before: undefined,
                })
              }
            >
              <option value="">{l.allEvents}</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {l[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!data.history.length && <Hint>{l.empty}</Hint>}
        {data.history.map((e, i) => {
          const project = data.projects.find((p) => p.id === e.projectId);
          const date = stamp(e.at, language, "date"),
            previous = data.history[i - 1];
          return (
            <div key={e.id} className={s.group}>
              {(!previous || stamp(previous.at, language, "date") !== date) && (
                <h2>{date}</h2>
              )}
              <details className={s.box + " " + css.detail}>
                <summary>
                  <b>
                    {l[e.kind]} · {project?.name ?? l.closedSite}
                  </b>
                  <small>
                    {stamp(e.at, language, "time")} · {l.version} {e.version}
                  </small>
                </summary>
                <div className={s.group}>
                  {e.reason && (
                    <div>
                      <small>{l.reason}</small>
                      {e.reason}
                    </div>
                  )}
                  {e.rules.length > 0 && (
                    <Rules ctx={ctx} rules={e.rules} historical />
                  )}
                  {project ? (
                    <button
                      onClick={() =>
                        go({ screen: "site", projectId: project.id })
                      }
                    >
                      {l.checkAgain}
                    </button>
                  ) : (
                    <Hint>{l.gone}</Hint>
                  )}
                </div>
              </details>
            </div>
          );
        })}
        {data.more && last && (
          <button
            onClick={() =>
              go({ ...view, before: { id: last.id, at: last.at } })
            }
          >
            {l.moreRows}
          </button>
        )}
      </section>
      <section>
        <h2>{l.checkAgain}</h2>
        <button onClick={() => go({ screen: "projects" })}>
          {l.fromOthers}
        </button>
        <button
          onClick={() =>
            go(
              view.projectId
                ? {
                    screen: "action",
                    projectId: view.projectId,
                    action: "approveDemand",
                  }
                : { screen: "check", action: "approveDemand" },
            )
          }
        >
          {l.approveDemand}
        </button>
        <h2>{l.help}</h2>
        <HelpRows ctx={ctx} keys={["historyHelp", "refresh"]} />
      </section>
    </div>
  );
}
