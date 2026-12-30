import { useEffect, useRef, useState, type FormEvent } from "react";
import { access } from "../../login/auth-request";
import { readDraft } from "../supply/editor";
import type { Fields } from "../supply/commands";
import { amount, positive, ref } from "../supply/use-supply";
import { Numbers } from "../supply/lists";
import styles from "./desk.module.css";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";
import {
  positions,
  extensionDraftKey,
  formatDay,
  positionId,
  destinationId,
  resolutions,
  serviceTargets,
  type Operation,
  type Model,
} from "./model";
import { buildCommand } from "./submit";

type Option = { id: string; name: string };
export function OperationForm({
  m,
  op,
  close,
  done,
}: {
  m: Model;
  op: Operation;
  close: () => void;
  done: () => void;
}) {
  const { l, d, s: t, data } = m,
    { kind } = op;
  const choices = positions(d, op);
  const loan = op.kind === "PREPARE" ? op.loan : undefined;
  const fixed = loan || (op.kind === "REPORT_CASE" && op.position);
  const draft =
    !fixed &&
    (kind === "PREPARE" ||
      kind === "REPORT_CASE" ||
      kind === "REQUEST_EXTENSION");
  const draftKey =
    op.kind === "REQUEST_EXTENSION"
      ? extensionDraftKey(d, op.loan)
      : d.draftKey +
        ":" +
        (op.kind === "REPORT_CASE" && op.missing ? "MISSING" : kind);
  const [v, set] = useState<Fields>(() => {
    if (op.kind === "REPORT_CASE" && op.missing)
      return {
        ...readDraft(draftKey),
        category: "SHORTAGE",
        confirmed: "false",
      };
    if (fixed && choices[0])
      return { source: positionId(choices[0]), loan: loan?.id ?? "" };
    if (draft) return { ...readDraft(draftKey), confirmed: "false" };
    return {};
  });
  const [busy, wait] = useState(false),
    [error, tell] = useState("");
  const controller = useRef<AbortController | null>(null),
    key = useRef("");
  useEffect(() => () => controller.current?.abort(), []);
  const p = choices.find((x) => positionId(x) === v.source);
  const target = p?.targets.find((x) => destinationId(x) === v.target);
  const loans = data.loans.filter(
    (x) =>
      x.materialId === p?.materialId &&
      x.locationId === p.locationId &&
      x.assetId === p.assetId &&
      positive(x.remaining) &&
      (!loan || x.id === loan.id),
  );
  function change(name: string, value: string) {
    if (name !== "confirmed") key.current = "";
    tell("");
    const reset =
      name === "source"
        ? {
            target: "",
            transit: "",
            loan: "",
            quantity: "",
            category: op.kind === "REPORT_CASE" && op.missing ? "SHORTAGE" : "",
            due: "",
          }
        : name === "target"
          ? { transit: "", due: "" }
          : name === "resolution"
            ? { target: "", original: "" }
            : {};
    set({ ...v, ...reset, confirmed: "false", [name]: value });
  }
  function field(name: string, label: string, type = "text") {
    return (
      <label>
        {label}
        <input
          required
          name={name}
          type={type}
          inputMode={name === "quantity" ? "decimal" : undefined}
          maxLength={["document", "number"].includes(name) ? 160 : 500}
          value={v[name] ?? ""}
          onChange={(e) => change(name, e.target.value)}
        />
      </label>
    );
  }
  function pick(name: string, label: string, rows: Option[]) {
    return (
      <label>
        {label}
        <select
          required
          name={name}
          value={v[name] ?? ""}
          onChange={(e) => change(name, e.target.value)}
        >
          <option value="">{rows.length ? t.select : l.none}</option>
          {rows.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function save() {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ ...v, confirmed: "false" }),
      );
      close();
    } catch {
      tell(t.noDraft);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || v.confirmed !== "true") return;
    if (!navigator.onLine) {
      tell(l.offline);
      return;
    }
    if (
      (op.kind === "REQUEST_EXTENSION" || op.kind === "EXTEND_LOAN") &&
      (!v.due || v.due <= op.loan.due)
    ) {
      tell(l.laterDate);
      return;
    }
    wait(true);
    tell("");
    const abort = new AbortController();
    controller.current = abort;
    try {
      key.current ||= crypto.randomUUID();
      const cmd = buildCommand(d, op, v, key.current);
      const result = await access.writeTransfers(cmd, abort.signal);
      if (abort.signal.aborted) return;
      if (!result.ok) {
        tell(
          result.status === 403 || result.status === 401
            ? l.denied
            : result.status === 409
              ? l.stale
              : result.status >= 500
                ? t.failed
                : l.invalid,
        );
        return;
      }
      if (draft)
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* Server confirmed the write. */
        }
      if (
        op.kind === "REQUEST_EXTENSION" &&
        d.view === "tools" &&
        location.hash !== "#extensions"
      )
        window.history.pushState(null, "", "#extensions");
      done();
    } catch {
      if (!abort.signal.aborted) tell(navigator.onLine ? t.failed : l.offline);
    } finally {
      if (!abort.signal.aborted) wait(false);
    }
  }
  const missing =
    (kind === "PREPARE" || kind === "REPORT_CASE") && !choices.length;
  const categories = ["DAMAGE", "SHORTAGE", "DOCUMENT", "SURPLUS"] as const;
  return (
    <form data-transfer-form={kind} className={css.editor} onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className={s.spread}>
          <h2>{l[kind]}</h2>
          <button type="button" onClick={close}>
            {t.close}
          </button>
        </div>
        {missing ? (
          <p>{l.none}</p>
        ) : (
          <>
            {(kind === "PREPARE" || kind === "REPORT_CASE") && (
              <>
                {pick(
                  "source",
                  l.position,
                  choices.map((x) => ({
                    id: positionId(x),
                    name: [
                      x.name,
                      x.number,
                      x.location,
                      amount(
                        kind === "PREPARE" ? x.available : x.physical,
                        x.unit,
                      ),
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  })),
                )}
                {p &&
                  kind === "PREPARE" &&
                  p.assetId &&
                  data.equipment.some(
                    (x) => x.assetId === p.assetId && x.blocked,
                  ) && <p>{l.returnOnly}</p>}
                {p && kind === "PREPARE" && (
                  <>
                    {p.returnable &&
                      p.kind === "BRIGADE" &&
                      pick(
                        "loan",
                        l.loan,
                        loans.map((x) => ({
                          id: x.id,
                          name:
                            x.document + " · " + amount(x.remaining, x.unit),
                        })),
                      )}
                    {pick(
                      "target",
                      l.to,
                      p.targets.map((x) => ({
                        id: destinationId(x),
                        name: x.lineId
                          ? x.name + " · " + ref(x.lineId)
                          : x.name,
                      })),
                    )}
                    {target && pick("transit", l.transit, target.transit)}
                    {target?.brigade &&
                      p.kind !== "BRIGADE" &&
                      p.returnable &&
                      field("due", t.returnDue, "date")}
                  </>
                )}
                {op.kind === "REPORT_CASE" && (
                  <>
                    <p>{l.explain}</p>
                    {pick(
                      "category",
                      l.type,
                      categories
                        .filter((x) =>
                          op.missing
                            ? x === "SHORTAGE"
                            : p?.kind !== "QUARANTINE" || x === "DAMAGE",
                        )
                        .map((id) => ({ id, name: l[id] })),
                    )}
                  </>
                )}
                {field(
                  "quantity",
                  [t.qty, p?.unit].filter(Boolean).join(" · "),
                )}
              </>
            )}
            {"move" in op && (
              <>
                <p>
                  {op.move.document} · {op.move.material} · {op.move.from} →{" "}
                  {op.move.to} · {amount(op.move.remaining, op.move.unit)}
                </p>
                {kind === "ISOLATE" &&
                  pick("target", l.QUARANTINE, op.move.isolation)}
                {(kind === "ISOLATE" || kind === "ACCEPT") &&
                  field("quantity", t.qty + " · " + op.move.unit)}
              </>
            )}
            {"record" in op && (
              <>
                <p>
                  {op.record.document} · {op.record.material} ·{" "}
                  {amount(op.record.quantity, op.record.unit)} ·{" "}
                  {l[op.record.category]}
                </p>
                {kind === "ASSIGN_REVIEWER" &&
                  pick("reviewer", l.reviewer, op.record.reviewers)}
                {kind === "INVESTIGATE" && (
                  <>
                    {pick(
                      "resolution",
                      l.resolution,
                      resolutions(op.record).map((id) => ({ id, name: l[id] })),
                    )}
                    {(v.resolution === "RELOCATE" ||
                      v.resolution === "QUARANTINE") &&
                      pick("target", l.to, op.record.destinations)}
                    {v.resolution === "REVERSE" &&
                      field("original", l.original)}
                  </>
                )}
              </>
            )}
            {(kind === "REPORT_CASE" || kind === "INVESTIGATE") &&
              field("evidence", l.evidence)}
            {"tool" in op && (
              <>
                <p>
                  {[op.tool.name, op.tool.number, op.tool.location, op.tool.kit]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {kind === "REGISTER_ASSET" && (
                  <>
                    {field("number", l.number)}
                    {field("kit", t.kit)}
                  </>
                )}
                {kind === "SCHEDULE_INSPECTION" && (
                  <>
                    {pick("inspector", l.inspector, op.tool.inspectors)}
                    {field("qualification", l.qualification)}
                    {field("due", l.inspectDue, "date")}
                  </>
                )}
                {kind === "INSPECT_ASSET" && (
                  <>
                    {pick("result", l.inspection, [
                      { id: "passed", name: l.passed },
                      { id: "failed", name: l.failed },
                    ])}
                    {v.result === "passed" && field("due", l.nextDue, "date")}
                  </>
                )}
                {[
                  "SEND_SERVICE",
                  "RESTORE_ASSET",
                  "RETURN_SERVICE",
                  "QUARANTINE_ASSET",
                ].includes(kind) &&
                  pick("target", l.to, serviceTargets(d, op.tool, kind))}
              </>
            )}
            {"loan" in op && op.kind !== "PREPARE" && (
              <>
                <div className={styles.loan}>
                  <h3>
                    {[op.loan.name, op.loan.number].filter(Boolean).join(" · ")}
                  </h3>
                  <small>
                    {op.loan.document} · {op.loan.location} · {op.loan.holder}
                  </small>
                  <Numbers
                    items={[
                      [l.deadline, formatDay(op.loan.due, m.language)],
                      [
                        l.requested,
                        "request" in op
                          ? formatDay(op.request.requestedDue, m.language)
                          : v.due
                            ? formatDay(v.due, m.language)
                            : "—",
                      ],
                    ]}
                  />
                </div>
                {"request" in op ? (
                  <p>
                    {op.request.actor} · {op.request.reason}
                  </p>
                ) : (
                  <>
                    {field("due", l.extension, "date")}
                    {op.kind === "REQUEST_EXTENSION" && (
                      <small>
                        {l.extensionHelp} {l.reviewDate}
                      </small>
                    )}
                  </>
                )}
              </>
            )}
            {op.kind !== "REQUEST_EXTENSION" &&
              !("request" in op) &&
              field("document", t.document)}
            {field(
              "reason",
              op.kind === "REQUEST_EXTENSION"
                ? l.extensionReason
                : "request" in op
                  ? l.decisionReason
                  : t.reason,
            )}
            <label className={css.confirm}>
              <input
                type="checkbox"
                required
                name="confirmed"
                checked={v.confirmed === "true"}
                onChange={(e) => change("confirmed", String(e.target.checked))}
              />
              {t.confirm}
            </label>
            {error && <p role="alert">{error}</p>}
            <div className={s.actions}>
              {draft && (
                <button type="button" onClick={save}>
                  {t.save}
                </button>
              )}
              <button type="submit" className={s.primary}>
                {l[kind]}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </form>
  );
}
