import { useEffect, useRef, useState, type FormEvent } from "react";
import { access, AuthInterruption } from "../../login/auth-request";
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
import { handover } from "../supply/handover-labels";
import { quarantineLabels } from "./quarantine-labels";
import {
  inspectPosition,
  InspectionPreview,
  DecisionPreview,
} from "./inspection";
import { normalizeInventoryNumber } from "@build-control/contracts/access";
import { equipmentLabels } from "./equipment-labels";
import { movementKey, equipmentKey } from "./draft-keys";
import { checkAmount, inspection } from "../supply/quantities";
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
  done: (notice?: string) => void;
}) {
  const { l, d, s: t, data } = m,
    { kind } = op;
  const choices = positions(d, op);
  const h = handover[m.language],
    warehouse = d.role === "WH";
  const inspect = d.view === "quarantine" && kind === "REPORT_CASE";
  const q = quarantineLabels[m.language];
  const [pending, recheck] = useState(false);
  const eq = equipmentLabels[m.language],
    equipmentDraft = equipmentKey(d, op);
  const early = op.kind === "REQUEST_RETURN";
  const returning =
    "move" in op &&
    op.move.direction === "RETURN" &&
    op.move.number &&
    (kind === "ACCEPT" || kind === "ISOLATE" || kind === "REPORT_MISMATCH")
      ? op.move
      : null;
  const step =
    warehouse &&
    "move" in op &&
    (op.kind === "ACCEPT" ||
      op.kind === "SHIP" ||
      op.kind === "ISOLATE" ||
      op.kind === "REPORT_MISMATCH");
  const retryable =
    step ||
    !!equipmentDraft ||
    inspect ||
    ("record" in op && d.view === "quarantine");
  const loan = op.kind === "PREPARE" ? op.loan : undefined;
  const fixed = loan || (op.kind === "REPORT_CASE" && op.position);
  const draft =
    !!equipmentDraft ||
    inspect ||
    (!fixed &&
      (kind === "PREPARE" ||
        kind === "REPORT_CASE" ||
        kind === "REQUEST_EXTENSION" ||
        step));
  const draftKey =
    equipmentDraft ??
    (inspect && op.kind === "REPORT_CASE" && op.position
      ? d.draftKey + ":REPORT_CASE:" + positionId(op.position)
      : step
        ? movementKey(d, op)
        : op.kind === "REQUEST_EXTENSION"
          ? extensionDraftKey(d, op.loan)
          : d.draftKey +
            ":" +
            (op.kind === "REPORT_CASE" && op.missing ? "MISSING" : kind));
  const [v, set] = useState<Fields>(() => {
    if (op.kind === "REPORT_CASE" && op.missing)
      return {
        ...readDraft(draftKey),
        category: "SHORTAGE",
        confirmed: "false",
      };
    if (inspect) {
      const position = op.kind === "REPORT_CASE" ? op.position : undefined;
      return {
        category: "DAMAGE",
        ...readDraft(draftKey),
        ...(position ? { source: positionId(position) } : {}),
        confirmed: "false",
      };
    }
    if (fixed && choices[0])
      return { source: positionId(choices[0]), loan: loan?.id ?? "" };
    if ("move" in op && op.initialQuantity)
      return { quantity: op.initialQuantity, confirmed: "false" };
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
  const check =
    kind === "PREPARE" && p && warehouse
      ? checkAmount(v.quantity ?? "", p.available, {
          ...p,
          individual: !!p.assetId,
        })
      : op.kind === "ISOLATE" && warehouse
        ? checkAmount(v.quantity ?? "", op.move.remaining, op.move)
        : null;
  const receipt =
    op.kind === "ACCEPT" && warehouse
      ? inspection(v.quantity ?? "", v.damaged ?? "0", op.move)
      : null;
  const errorKey = check?.error ?? receipt?.error;
  const allDamaged = !!(receipt?.good && !positive(receipt.good));
  const examined = inspect && p ? inspectPosition(p, v, m.language) : null;
  const observed = normalizeInventoryNumber(v.observed ?? "");
  const mismatch = kind === "REPORT_MISMATCH";
  const different = returning && !!observed && observed !== returning.number;
  const inconsistent =
    !!observed &&
    (mismatch
      ? (v.issue === "KIT" && different) || (v.issue === "NUMBER" && !different)
      : different);
  const invalidDue =
    early && !!v.due && (v.due < op.loan.today || v.due >= op.loan.due);
  const candidate = normalizeInventoryNumber(v.number ?? "");
  const duplicate =
    kind === "REGISTER_ASSET" &&
    !!candidate &&
    (data.equipment.some((x) => x.number === candidate) ||
      data.retiredEquipment.some((x) => x.number === candidate));
  const blocked =
    duplicate ||
    invalidDue ||
    !!(
      returning &&
      (!observed ||
        inconsistent ||
        (mismatch ? !v.issue : v.kitComplete !== "true"))
    ) ||
    !!errorKey ||
    allDamaged ||
    !!examined?.blocked ||
    !!(inspect && !p);
  function change(name: string, value: string) {
    if (pending) return;
    if (name !== "confirmed") key.current = "";
    tell("");
    const reset =
      name === "source"
        ? {
            target: "",
            transit: "",
            loan: "",
            quantity: "",
            category:
              op.kind === "REPORT_CASE" && op.missing
                ? "SHORTAGE"
                : inspect
                  ? "DAMAGE"
                  : "",
            zone: "",
            positionVersion: "",
            due: "",
          }
        : name === "category"
          ? { zone: "" }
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
          required={name !== "damaged"}
          name={name}
          type={type}
          min={name === "due" && early ? op.loan.today : undefined}
          inputMode={
            name === "quantity" || name === "damaged" ? "decimal" : undefined
          }
          maxLength={
            ["document", "number", "observed"].includes(name) ? 160 : 500
          }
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
        JSON.stringify({
          ...v,
          ...(inspect && p
            ? { positionVersion: v.positionVersion || String(p.version) }
            : {}),
          confirmed: "false",
        }),
      );
      close();
    } catch {
      tell(t.noDraft);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || blocked || v.confirmed !== "true") return;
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
      const cmd = buildCommand(
        d,
        op,
        receipt?.good ? { ...v, quantity: receipt.good } : v,
        key.current,
      );
      const result = await access.writeTransfers(cmd, abort.signal);
      if (abort.signal.aborted) return;
      if (!result.ok) {
        if (retryable) recheck(result.status >= 500);
        if (
          (d.view === "quarantine" || d.view === "equipment") &&
          (result.status === 401 || result.status === 403)
        ) {
          location.reload();
          return;
        }
        tell(
          result.status === 403 || result.status === 401
            ? l.denied
            : result.status === 409
              ? l.stale
              : result.status >= 500
                ? retryable
                  ? h.pending
                  : t.failed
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
        op.kind === "ACCEPT" &&
        receipt?.damaged &&
        positive(receipt.damaged)
      ) {
        // Never apply the second command automatically. Require a fresh role, version and confirmation.
        const fresh = await access
          .queryTransfers(
            { tenantId: d.tenantId, viewRole: "WH" },
            abort.signal,
          )
          .catch(() => null);
        if (abort.signal.aborted) return;
        const move = fresh?.ok
          ? fresh.data.movements.find((x) => x.id === op.move.id)
          : undefined;
        if (
          move &&
          move.version === result.data.version &&
          move.canReceive &&
          move.isolation.length
        ) {
          m.open({
            kind: "ISOLATE",
            move,
            initialQuantity: receipt.damaged,
            acceptedPart: true,
          });
          return;
        }
        done(h.incomplete);
        return;
      }
      if (
        op.kind === "REQUEST_EXTENSION" &&
        d.view === "tools" &&
        location.hash !== "#extensions"
      )
        window.history.pushState(null, "", "#extensions");
      if (inspect) window.history.replaceState(null, "", "#control");
      done(
        mismatch
          ? eq.reported
          : early
            ? eq.sent
            : inspect
              ? q.registered
              : kind === "POST_CASE"
                ? q.released
                : kind === "CLOSE_CASE"
                  ? q.done
                  : undefined,
      );
    } catch (error) {
      if (!abort.signal.aborted) {
        if (
          error instanceof AuthInterruption &&
          (error.state === "denied" || error.state === "expired")
        ) {
          recheck(false);
          if (d.view === "quarantine" || d.view === "equipment") {
            location.reload();
            return;
          }
          tell(l.denied);
          return;
        }
        if (retryable) recheck(true);
        tell(navigator.onLine ? (retryable ? h.pending : t.failed) : l.offline);
      }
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
          <h2>{inspect ? q.caseFile : l[kind]}</h2>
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
                    {!inspect && <p>{l.explain}</p>}
                    {pick(
                      "category",
                      inspect ? q.type : l.type,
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
                {examined?.isolate && p && pick("zone", q.sendTo, p.isolation)}
                {field(
                  "quantity",
                  [t.qty, p?.unit].filter(Boolean).join(" · "),
                )}
                {inspect && p && <InspectionPreview m={m} p={p} values={v} />}
              </>
            )}
            {"move" in op && (
              <>
                <p>
                  {op.move.document} · {op.move.material} · {op.move.from} →{" "}
                  {op.move.to} · {amount(op.move.remaining, op.move.unit)}
                </p>
                {returning && (
                  <>
                    <div className={styles.loan}>
                      <h3>{eq.verify}</h3>
                      <strong>
                        {l.number} · {returning.number}
                      </strong>
                      <p>
                        {t.kit} · {returning.kit}
                      </p>
                    </div>
                    {field("observed", eq.observed)}
                    {mismatch ? (
                      <>
                        {pick("issue", eq.issue, [
                          { id: "NUMBER", name: eq.NUMBER },
                          { id: "KIT", name: eq.KIT },
                        ])}
                        <small>{eq.hold}</small>
                      </>
                    ) : (
                      <label className={css.confirm}>
                        <input
                          type="checkbox"
                          name="kitComplete"
                          required
                          checked={v.kitComplete === "true"}
                          onChange={(e) =>
                            change("kitComplete", String(e.target.checked))
                          }
                        />
                        {eq.kit}
                      </label>
                    )}
                    {inconsistent && (
                      <p role="alert">{different ? eq.wrong : eq.same}</p>
                    )}
                  </>
                )}
                {kind === "ISOLATE" &&
                  pick("target", l.QUARANTINE, op.move.isolation)}
                {(kind === "ISOLATE" || kind === "ACCEPT") &&
                  field(
                    "quantity",
                    (receipt ? h.arrived : t.qty) + " · " + op.move.unit,
                  )}
                {receipt && (
                  <>
                    {field("damaged", h.damaged + " · " + op.move.unit)}
                    {receipt.good && (
                      <div data-receipt-split="">
                        <Numbers
                          items={[
                            [h.take, amount(receipt.good, op.move.unit)],
                            [
                              h.separated,
                              amount(receipt.damaged, op.move.unit),
                            ],
                            [h.rest, amount(receipt.remaining, op.move.unit)],
                          ]}
                        />
                        {positive(receipt.damaged) && (
                          <small>
                            {op.move.isolation.length ? h.split : h.noIsolation}
                          </small>
                        )}
                        {allDamaged && (
                          <>
                            <p>{h.noGood}</p>
                            {op.move.isolation.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  m.open({
                                    kind: "ISOLATE",
                                    move: op.move,
                                    initialQuantity: receipt.damaged,
                                  })
                                }
                              >
                                {h.isolateNext}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
                {kind === "ISOLATE" && op.acceptedPart && (
                  <p role="status">
                    {h.good} · {amount(op.move.received, op.move.unit)}.{" "}
                    {h.isolateNext}
                  </p>
                )}
                {kind === "ISOLATE" && check?.left && (
                  <p>
                    {h.rest} · {amount(check.left, op.move.unit)}
                  </p>
                )}
                {kind === "SHIP" && <p>{h.inTransit}</p>}
              </>
            )}
            {errorKey && v.quantity && <p role="alert">{h[errorKey]}</p>}
            {kind === "PREPARE" && p && check?.value && (
              <div data-preview="">
                <Numbers
                  items={[
                    [t.physical, amount(p.physical, p.unit)],
                    [h.current, amount(p.available, p.unit)],
                    [h.leftFree, amount(check.left, p.unit)],
                  ]}
                />
                {target && (
                  <p>
                    {p.location} → {target.name}
                  </p>
                )}
                <small>{h.afterHold}</small>
              </div>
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
            {"record" in op &&
              ["INVESTIGATE", "APPROVE", "POST_CASE"].includes(kind) && (
                <DecisionPreview
                  m={m}
                  record={op.record}
                  resolution={v.resolution}
                  target={v.target}
                />
              )}
            {(kind === "REPORT_CASE" || kind === "INVESTIGATE") &&
              field("evidence", inspect ? q.notes : l.evidence)}
            {inspect && <small>{q.first}</small>}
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
                    {duplicate && <p role="alert">{eq.duplicate}</p>}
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
                    {field("due", early ? eq.by : l.extension, "date")}
                    {early && <small>{eq.hint}</small>}
                    {invalidDue && <p role="alert">{eq.invalid}</p>}
                    {op.kind === "REQUEST_EXTENSION" && (
                      <small>
                        {l.extensionHelp} {l.reviewDate}
                      </small>
                    )}
                  </>
                )}
              </>
            )}
            {!early &&
              op.kind !== "REQUEST_EXTENSION" &&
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
              {draft && !pending && (
                <button type="button" onClick={save}>
                  {t.save}
                </button>
              )}
              <button type="submit" disabled={blocked} className={s.primary}>
                {pending
                  ? h.retry
                  : inspect
                    ? examined?.isolate
                      ? q.isolate
                      : q.open
                    : receipt?.good && !allDamaged
                      ? h.take +
                        " · " +
                        amount(
                          receipt.good,
                          op.kind === "ACCEPT" ? op.move.unit : "",
                        )
                      : l[kind]}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </form>
  );
}
