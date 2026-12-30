import Link from "next/link";
import { Hint } from "../access/parts";
import { Calculator } from "../access/delegation";
import { previewLimit } from "../access/access-model";
import {
  stamp,
  target,
  type Context,
  type Doc,
  type Action,
  type Project,
} from "./model";
import { Rules } from "./history";
import s from "../access/panel.module.css";
import css from "./powers.module.css";

export function Document({
  ctx,
  doc,
  project,
  action,
}: {
  ctx: Context;
  doc: Doc;
  project: Project;
  action: Action;
}) {
  const { l, data, tenant, refresh, language, go } = ctx;
  const supply = action === "approveDemand",
    ready = doc.status === "READY" || doc.status === "AVAILABLE";
  const link = target(tenant, project.id, action, doc);
  const note =
    action === "assignCrews"
      ? l.planHint
      : doc.status === "REVIEW"
        ? l.otherReview
        : ["APPROVED", "CANCELED_REMAINDER", "REJECTED"].includes(doc.status)
          ? l.closedDoc
          : doc.status === "INDEPENDENT"
            ? l.separate
            : action === "extendReturn"
              ? l.loans
              : !supply
                ? l.separate
                : ready
                  ? l.oneDoc
                  : doc.status === "CLARIFY"
                    ? l.noCommand
                    : l.blocked;
  return (
    <div className={s.split} data-document={doc.status}>
      <section>
        <div className={ready ? s.success : s.warning}>
          <h2>{supply && ready ? l.readyDemand : l[doc.status]}</h2>
          <p>{note}</p>
        </div>
        <div className={s.card}>
          <h2>{(language === "ky" && doc.nameKy) || doc.name}</h2>
          <span>
            {doc.detail}
            {doc.amount && " · " + doc.amount + " " + doc.unit}
          </span>
          {doc.own && <b>{l.mine}</b>}
          <small>
            {l.document} · {doc.id}
            {doc.version && " · " + l.version + " " + doc.version}
          </small>
          {doc.due && (
            <small>
              {l.deadline} · {stamp(doc.due, language, "date")}
            </small>
          )}
          <small>
            {l.currentTime} · {stamp(data.at, language)} · {l.city}
          </small>
        </div>
        {doc.lines.length > 1 && <Hint>{l.partial}</Hint>}
        {doc.lines.map((line, i) => (
          <div className={s.card} key={i}>
            <h2>
              {line.name} · {line.quantity} {line.unit}
            </h2>
            <div className={s.pair}>
              {(["planned", "covered", "remaining", "extra"] as const).map(
                (k, j) => (
                  <div key={k}>
                    <small>
                      {[l.baseline, l.covered, l.remaining, l.over][j]}
                    </small>
                    <b>
                      {line[k]} {line.unit}
                    </b>
                  </div>
                ),
              )}
            </div>
            {!line.current && <b>{l.NEEDS_REVISION}</b>}
            {!line.limits.length && <p>{l.noMatchRule}</p>}
            {line.limits.map(({ rule, used, within }) => {
              const r = data.rules[rule];
              if (!r?.limit) return null;
              const result = previewLimit({
                ...r.limit,
                quantity: line.quantity,
                used,
                baseline: line.planned,
              });
              return (
                <div key={rule} className={s.group}>
                  <b>
                    {l.limitDetail} · {within ? l.within : l.blocked}
                  </b>
                  <div className={s.pair}>
                    <span>
                      {l.used} · {used} {line.unit}
                    </span>
                    {result && (
                      <span>
                        {l.left} · {result.left} {line.unit}
                      </span>
                    )}
                  </div>
                  <Rules ctx={ctx} rules={[r]} historical />
                  {r.effect === "allow" && line.current && (
                    <details className={css.detail}>
                      <summary>{l.calc}</summary>
                      <Calculator
                        showUsage
                        l={l}
                        rule={r.limit}
                        source={{
                          used,
                          baseline: line.planned,
                          quantity: line.quantity,
                        }}
                      />
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </section>
      <section>
        {link && (
          <Link href={link} prefetch={false} className={css.primary}>
            {l.toWork}
          </Link>
        )}
        <button onClick={refresh}>{l.checkLimit}</button>
        <Hint title={l.noSend}>{l.laterCheck}</Hint>
        <button
          onClick={() => go({ screen: "actions", projectId: project.id })}
        >
          {l.another}
        </button>
        <button onClick={() => go({ screen: "projects" })}>{l.title}</button>
      </section>
    </div>
  );
}
