import { useEffect, useRef, useState, type FormEvent } from "react";
import { access } from "../../login/auth-request";
import { Dialog } from "../supply/dialog";
import { amount, positive } from "../supply/use-supply";
import type { Context, Line, Place } from "./model";
import styles from "./inventory.module.css";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";

export function Discrepancy({
  m,
  zone,
  line,
}: {
  m: Context;
  zone: Place;
  line: Line;
}) {
  const [visible, show] = useState(false);
  const { l } = m;
  if (
    !m.canWork ||
    zone.stage !== "RECONCILING" ||
    !zone.measurementId ||
    !["ZONE", "TEMP", "BRIGADE"].includes(zone.type) ||
    line.caseDocument ||
    !line.difference ||
    !/[1-9]/.test(line.difference) ||
    line.stockVersion === null
  )
    return null;
  if (line.difference.startsWith("-") && line.pending && positive(line.pending))
    return <p className={styles.note}>{l.expenseHint}</p>;
  const close = () => show(false);
  return (
    <>
      <button
        type="button"
        data-report-difference=""
        onClick={() => show(true)}
      >
        {l.createAct}
      </button>
      {visible && (
        <Dialog title={l.createAct} close={close}>
          <Act
            m={m}
            zone={zone}
            line={line}
            difference={line.difference}
            measurementId={zone.measurementId}
            version={line.stockVersion}
            close={close}
          />
        </Dialog>
      )}
    </>
  );
}

function Act({
  m,
  zone,
  line,
  measurementId,
  version,
  difference,
  close,
}: {
  m: Context;
  zone: Place;
  line: Line;
  measurementId: string;
  version: number;
  difference: string;
  close: () => void;
}) {
  const { l, c, d } = m;
  const category = difference.startsWith("-") ? "SHORTAGE" : "SURPLUS";
  const quantity = difference.replace(/^-/, "");
  const [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [blocked, stop] = useState(false),
    [confirmed, confirm] = useState(false);
  const key = useRef(""),
    request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function edit() {
    key.current = "";
    confirm(false);
    tell("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || busy || blocked) return;
    if (!navigator.onLine) {
      tell(l.offline);
      return;
    }
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const document = value("document"),
      reason = value("reason"),
      evidence = value("evidence");
    if (!document || !reason || !evidence) {
      tell(l.rejected);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    tell("");
    try {
      const result = await access.writeTransfers(
        {
          tenantId: d.tenantId,
          kind: "REPORT_CASE",
          measurementId,
          expectedVersion: version,
          commandKey: (key.current ||= crypto.randomUUID()),
          category,
          quantity,
          locationId: zone.locationId,
          materialId: line.materialId,
          assetId: line.assetId,
          document,
          reason,
          evidence,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (result.ok) {
        window.location.reload();
        return;
      }
      const denied = result.status === 403 || result.status === 401;
      stop(denied || result.status === 409);
      tell(
        denied
          ? l.denied
          : result.status === 409
            ? l.conflict
            : result.status >= 500
              ? l.unknown
              : l.rejected,
      );
    } catch {
      if (!controller.signal.aborted) tell(l.unknown);
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  return (
    <form data-inventory-act="" className={css.editor} onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className={styles.dialogTitle}>
          <h2>{l.createAct}</h2>
          <button type="button" onClick={close}>
            {m.t.close}
          </button>
        </div>
        <p>{[m.house.name, zone.name, m.count.document].join(" · ")}</p>
        <div className={styles.note}>
          <strong>
            {[line.name, line.number, l[category], amount(quantity, line.unit)]
              .filter(Boolean)
              .join(" · ")}
          </strong>
          <p>{l.caseHint}</p>
        </div>
        <label>
          {l.caseNumber}
          <input name="document" maxLength={160} required onChange={edit} />
        </label>
        <label>
          {c.reason}
          <input name="reason" maxLength={500} required onChange={edit} />
        </label>
        <label>
          {l.caseSource}
          <input name="evidence" maxLength={500} required onChange={edit} />
        </label>
        <label className={css.confirm}>
          <input
            type="checkbox"
            name="confirmed"
            required
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          {c.confirm}
        </label>
        {error && <p role="alert">{error}</p>}
        <div className={s.actions}>
          <button type="button" onClick={close}>
            {l.cancel}
          </button>
          {blocked ? (
            <button type="button" onClick={() => window.location.reload()}>
              {l.retry}
            </button>
          ) : (
            <button type="submit" className={s.primary}>
              {l.caseSend}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
