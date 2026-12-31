import { readSheet } from "./sheet";
import { useState } from "react";
import { Dialog } from "../supply/dialog";
import { Receipt, pendingKey } from "./receipt";
import { amount } from "../supply/use-supply";
import { Form } from "./form";
import { Timeline } from "./records";
import {
  displayDay,
  modes,
  type Context,
  type Place,
  type Popup,
  type Show,
} from "./model";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";
import styles from "./inventory.module.css";

type Props = { m: Context; show: Show; close: () => void };
function Drafts({ m, show, close }: Props) {
  const [missing, mark] = useState(false);
  const [removing, ask] = useState(false),
    [error, tell] = useState("");
  const { l, t } = m;
  let draft;
  try {
    draft = readSheet(m);
  } catch {
    return <p role="alert">{t.noDraft}</p>;
  }
  if (!draft) return <p>{l.noDraft}</p>;
  const pending = pendingKey(m);
  return (
    <>
      {draft === "stale" ? (
        <>
          {pending && !missing && !removing ? (
            <Receipt
              m={m}
              commandKey={pending}
              done={() => window.location.reload()}
              absent={() => mark(true)}
            />
          ) : (
            <p>{l.stale}</p>
          )}
        </>
      ) : (
        <>
          <strong>
            {m.active?.name} · {draft.doc}
          </strong>
          <p>
            {l.filled} ·{" "}
            {m.progress(
              [...draft.values, ...draft.extra.map((x) => x.actual)].filter(
                (x) => x.trim(),
              ).length,
              draft.values.length + draft.extra.length,
            )}
          </p>
          {pending && <p role="status">{l.awaitingReply}</p>}
          <small>{l.local}</small>
          {!removing && (
            <button onClick={() => show("COUNT_ZONE", m.active)}>
              {pending ? l.lookup : l.open}
            </button>
          )}
        </>
      )}
      {removing ? (
        <>
          <p>{l.askRemove}</p>
          <div className={s.actions}>
            <button onClick={() => ask(false)}>{l.back}</button>
            <button
              onClick={() => {
                try {
                  sessionStorage.removeItem(m.key);
                  close();
                } catch {
                  tell(t.noDraft);
                }
              }}
            >
              {l.remove}
            </button>
          </div>
        </>
      ) : (
        <button onClick={() => ask(true)}>{l.remove}</button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Schedule({ m, show }: Props) {
  const { count, l, c, language } = m;
  return (
    <>
      <strong>{m.house.name}</strong>
      {count.due ? (
        <div className={styles.note}>
          <strong>
            {c.due} · {displayDay(count.due, language)}
          </strong>
          <span>
            {c.cycle} · {count.intervalDays}
          </span>
        </div>
      ) : (
        <p>{l.noPlan}</p>
      )}
      {m.canPlan ? (
        <button onClick={() => show("PLAN_COUNT")} className={s.primary}>
          {c.PLAN_COUNT}
        </button>
      ) : (
        <p>
          {!count.details?.active
            ? l.inactive
            : !count.details.places
              ? l.noPlaces
              : m.d.role === "WH"
                ? l.setByDirector
                : l.noChanges}
        </p>
      )}
    </>
  );
}
export function PopupView(
  props: Props & {
    action: Popup;
    zone: Place | undefined;
    done: () => void;
    saved: () => void;
  },
) {
  const { m, show, close, action, zone } = props;
  const { count, house, current, pending, l, c, progress } = m;
  const content = () => {
    switch (action) {
      case "changes": {
        const changes = (count.details?.changes ?? []).filter(
          (row) => !zone || row.locationId === zone.locationId,
        );
        return (
          <>
            <strong>
              {[count.document, zone?.name].filter(Boolean).join(" · ")}
            </strong>
            <p>{l.changesHint}</p>
            {changes.length === 0 ? (
              <p>{l.noMovements}</p>
            ) : (
              <ol className={styles.timeline}>
                {changes.map((x, index) => (
                  <li key={index}>
                    <strong>
                      {[x.document, x.material, x.number]
                        .filter(Boolean)
                        .join(" · ")}
                    </strong>
                    <small>
                      {x.at} · {x.location}
                    </small>
                    <p>
                      {l.physical} · {amount(x.physical, x.unit)}
                    </p>
                    {x.held !== "0" && (
                      <span>
                        {l.held} · {amount(x.held, x.unit)}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <p className={styles.note}>{l.newSnapshot}</p>
          </>
        );
      }
      case "schedule":
        return <Schedule {...props} />;
      case "drafts":
        return <Drafts {...props} />;
      case "kinds":
        return (
          <>
            {modes.map((k) => (
              <div key={k} className={styles.line}>
                <strong>{c[k]}</strong>
                <p>{l[k]}</p>
              </div>
            ))}
          </>
        );
      case "events": {
        const events = zone
          ? current.filter((e) => e.locationId === zone.locationId)
          : current;
        return (
          <>
            <strong>{zone?.name ?? count.document}</strong>
            <Timeline
              events={events}
              m={m}
              opening={count.mode === "OPENING"}
            />
          </>
        );
      }
      case "participants":
        return (
          <>
            <strong>{house.name}</strong>
            <p>
              {l.manager} · {house.manager}
            </p>
            <p>
              {l.places} · {count.details?.places}
            </p>
            <p>
              {l.team} ·{" "}
              {Array.from(new Set(current.map((e) => e.actor))).join(", ") ||
                "—"}
            </p>
            <p>{l.independent}</p>
            <small>{l.startHint}</small>
          </>
        );
      case "blockers":
        return (
          <>
            <strong>
              {count.document} · {progress(m.completed, count.zones.length)}
            </strong>
            {pending.map((x) => (
              <p key={x.locationId}>
                {x.name} · {m.stage(x.stage)}
              </p>
            ))}
            {!!count.details?.unresolved && (
              <strong>
                {l.pendingCases} · {count.details.unresolved}
              </strong>
            )}
            {count.details?.cases.map((x, i) => (
              <div className={styles.line} key={i}>
                <strong>
                  {l[x.category]} · {x.document}
                </strong>
                <span>
                  {x.location} · {x.material}
                </span>
              </div>
            ))}
            <button onClick={() => show("changes")}>{l.afterLock}</button>
            {m.ready && <p>{l.noBlockers}</p>}
            <p>{l.independent}</p>
            {m.canConfirm && (
              <button
                className={s.primary}
                onClick={() => show("CONFIRM_COUNT")}
              >
                {c.CONFIRM_COUNT}
              </button>
            )}
          </>
        );
      default:
        return null;
    }
  };
  const body = content();
  const title =
    action === "changes"
      ? l.afterLock
      : action === "schedule"
        ? l.schedule
        : action === "participants"
          ? l.scope
          : action === "events"
            ? l.events
            : action === "kinds"
              ? l.kinds
              : action === "drafts"
                ? l.drafts
                : action === "blockers"
                  ? l.blockers
                  : action === "COUNT_ZONE"
                    ? l.input
                    : c[action];
  return (
    <Dialog title={title} close={close}>
      {body ? (
        <div className={css.editor}>
          <div className={styles.dialogTitle}>
            <h2>{title}</h2>
            <button onClick={close}>{m.t.close}</button>
          </div>
          {body}
        </div>
      ) : (
        action !== "changes" &&
        action !== "schedule" &&
        action !== "participants" &&
        action !== "kinds" &&
        action !== "drafts" &&
        action !== "events" &&
        action !== "blockers" && <Form {...props} action={action} />
      )}
    </Dialog>
  );
}
