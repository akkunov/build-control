import {
  normalizeInventoryNumber,
  maxReceiptAssets,
} from "@build-control/contracts/access";
import { equipmentLabels } from "../transfers/equipment-labels";
import { AuthInterruption } from "../../login/auth-request";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  choiceKey,
  orderChoices,
  selectedOrder,
  eligible,
  options,
  sendCommand,
  receiptAssets,
  type Operation,
  type Fields,
} from "./commands";
import { amount, type Supply } from "./use-supply";
import { dispatchKey } from "../transfers/draft-keys";
import { handover } from "./handover-labels";
import { supplyLabels } from "./labels";
import { transferLabels } from "../transfers/labels";
import { Numbers } from "./lists";
import { checkAmount } from "./quantities";
import { subtractVolume } from "../../projects/progress";
import type { Labels } from "./labels";
import s from "../../work/work.module.css";
import css from "./supply.module.css";
import { fulfillmentLabels } from "../../projects/fulfillment-labels";

export function readDraft(key: string): Fields | null {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    return Object.fromEntries(
      Object.entries(v).filter(([, value]) => typeof value === "string"),
    );
  } catch {
    return null;
  }
}
export function Editor({
  d,
  l,
  op,
  close,
  done,
}: {
  d: Supply;
  l: Labels;
  op: Operation;
  close: () => void;
  done: () => void;
}) {
  const { kind } = op,
    dispatch = op.kind === "DISPATCH" && d.view === "issue",
    draft = kind === "EXTERNAL" || kind === "SUBMIT" || dispatch,
    draftKey = dispatch ? dispatchKey(d, op.line, op.hold) : d.draftKey;
  const lang = l === supplyLabels.ky ? "ky" : "ru";
  const h = handover[lang],
    t = transferLabels[lang];
  const [pending, recheck] = useState(false);
  const [v, set] = useState<Fields>(() =>
      op.kind === "EXTERNAL" && op.material
        ? { material: op.material, ...op.receipt }
        : draft
          ? { ...readDraft(draftKey), confirmed: "false" }
          : {},
    ),
    [busy, wait] = useState(false),
    [error, tell] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const retry = useRef<{ key: string; asset: string } | null>(null);
  const choices = options(d),
    need = choices.find((x) => choiceKey(x) === v.need);
  const material = d.stock?.catalog?.find(
    (x) => x.id === v.material && x.active,
  );
  const targets =
    "shipment" in op
      ? op.shipment.destinations.filter(
          (x) => x.damaged === (kind === "DAMAGED"),
        )
      : eligible(d, op).filter(
          (x) =>
            kind !== "EXTERNAL" ||
            !v.warehouse ||
            (x.warehouseId === v.warehouse && x.type !== "QUARANTINE"),
        );
  const check =
    op.kind === "DISPATCH"
      ? checkAmount(v.quantity ?? "", op.hold.remaining, op.line)
      : null;
  const placeBalance = dispatch
    ? d.stock?.balances.find(
        (b) =>
          b.materialId === op.line.materialId &&
          b.locationId === op.hold.locationId,
      )
    : null;
  const physical =
    placeBalance && check?.value
      ? subtractVolume(placeBalance.physical, check.value)
      : null;
  const available =
    op.kind === "DISPATCH" && op.hold.assetId
      ? d.shipping?.equipment.find((x) => x.assetId === op.hold.assetId)
      : undefined;
  const numbered = kind === "EXTERNAL" && material?.individual;
  const eq = equipmentLabels[lang],
    items = numbered ? receiptAssets(v) : [];
  const numbers = items
    .map((item) => normalizeInventoryNumber(item.inventoryNumber))
    .filter(Boolean);
  const repeated = numbers.length !== new Set(numbers).size;
  const duplicate =
    repeated ||
    numbers.some(
      (n) =>
        d.shipping?.equipment.some((x) => x.number === n) ||
        d.shipping?.retiredEquipment.some((x) => x.number === n),
    );
  const f = fulfillmentLabels[lang];
  const offers = kind === "EXTERNAL" ? orderChoices(d, v) : [];
  const selection = kind === "EXTERNAL" ? selectedOrder(d, v) : undefined;
  const staleOrder = kind === "EXTERNAL" && !!v.fulfillment && !selection;
  const incoming = numbered ? String(items.length) : v.quantity;
  const accepted =
    selection && material && incoming
      ? checkAmount(incoming, selection.remaining, {
          ...material,
          scale: selection.scale,
        })
      : null;
  const blocked =
    duplicate ||
    staleOrder ||
    !!accepted?.error ||
    !!(available?.blocked || available?.inspectionOverdue);
  const retryable = dispatch || kind === "EXTERNAL";
  function change(name: string, value: string) {
    if (pending) return;
    retry.current = null;
    tell("");
    set((old) => ({
      ...old,
      confirmed: "false",
      ...(name === "material"
        ? {
            instances: "1",
            inventory: "",
            kit: "",
            quantity: "",
            fulfillment: "",
          }
        : name === "instances"
          ? {
              ["inventory" + String(Math.max(Number(value), items.length))]: "",
              ["kit" + String(Math.max(Number(value), items.length))]: "",
            }
          : name === "need"
            ? { warehouse: "" }
            : name === "location"
              ? { asset: "" }
              : {}),
      [name]: value,
    }));
  }
  function field(name: string, label: string, type = "text", required = true) {
    return (
      <label>
        {label}
        <input
          name={name}
          required={required}
          type={type}
          maxLength={name === "reason" || name.startsWith("kit") ? 500 : 160}
          inputMode={name === "quantity" ? "decimal" : undefined}
          value={v[name] ?? ""}
          onChange={(e) => change(name, e.target.value)}
        />
      </label>
    );
  }
  function select(
    name: string,
    label: string,
    rows: { id: string; name: string }[],
  ) {
    return (
      <label>
        {label}
        <select
          name={name}
          required
          value={v[name] ?? ""}
          onChange={(e) => change(name, e.target.value)}
        >
          <option value="">{l.select}</option>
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
      tell(l.noDraft);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || blocked || check?.error || v.confirmed !== "true") return;
    wait(true);
    tell("");
    try {
      if (!navigator.onLine) {
        tell(t.offline);
        return;
      }
      const attempt = retry.current ?? {
        key: crypto.randomUUID(),
        asset: crypto.randomUUID(),
      };
      retry.current = attempt;
      const abort = new AbortController();
      controller.current = abort;
      const result = await sendCommand(
        d,
        op,
        v,
        attempt.key,
        attempt.asset,
        abort.signal,
      );
      if (abort.signal.aborted) return;
      if (!result.ok) {
        if (retryable) {
          recheck(result.status >= 500);
          tell(
            result.status === 403 || result.status === 401
              ? t.denied
              : result.status === 409
                ? h.updated
                : result.status >= 500
                  ? h.pending
                  : t.invalid,
          );
          return;
        }
        throw Error();
      }
      if (draft)
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* The server has already committed this document. */
        }
      done();
    } catch (error) {
      if (
        error instanceof AuthInterruption &&
        (error.state === "denied" || error.state === "expired")
      ) {
        recheck(false);
        tell(t.denied);
        return;
      }
      if (retryable) {
        recheck(true);
        tell(h.pending);
      } else tell(l.failed);
    } finally {
      wait(false);
    }
  }
  const place = ["GOOD", "DAMAGED", "RESERVE", "DISPATCH", "EXTERNAL"].includes(
    kind,
  );
  const missing =
    kind === "SUBMIT" && !choices.length
      ? l.missing
      : place && !targets.length
        ? l.noPlace
        : null;
  const unit =
    need?.unit ??
    material?.unit ??
    ("line" in op ? op.line.unit : "shipment" in op ? op.shipment.unit : "");
  return (
    <form data-supply-form={kind} className={css.editor} onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className={s.spread}>
          <h2>{l[kind]}</h2>
          <button type="button" onClick={close}>
            {l.close}
          </button>
        </div>
        {"line" in op && (
          <p>
            {op.line.project} · {op.line.recipient} · {op.line.name}
          </p>
        )}
        {"move" in op && (
          <p>
            {op.move.document} · {op.move.material} · {op.move.remaining}{" "}
            {op.move.unit}
          </p>
        )}
        {"order" in op && (
          <p>
            {op.order.project} · {op.order.recipient} · {op.order.reason}
          </p>
        )}
        {"shipment" in op && (
          <p>
            {op.shipment.document} · {op.shipment.material}
          </p>
        )}
        {missing ? (
          <p role="status">{missing}</p>
        ) : (
          <>
            {kind === "SUBMIT" && (
              <>
                {select(
                  "need",
                  l.need,
                  choices.map((x) => ({
                    id: choiceKey(x),
                    name: [x.project, x.crew, x.work, x.material, x.unit].join(
                      " · ",
                    ),
                  })),
                )}
                {select("warehouse", l.wh, need?.warehouses ?? [])}
                {field("due", l.due, "date")}
                {select(
                  "priority",
                  l.priority,
                  [l.normal, l.urgent].map((x) => ({ id: x, name: x })),
                )}
              </>
            )}
            {kind === "EXTERNAL" && (
              <>
                {field("supplier", l.supplier)}
                {select(
                  "material",
                  l.product,
                  d.stock?.catalog?.filter(
                    (x) => x.active && (d.view !== "equipment" || x.returnable),
                  ) ?? [],
                )}
                {numbered && (
                  <>
                    {items.map((_, i) => {
                      const suffix = i ? String(i + 1) : "";
                      return (
                        <div className={css.editor} key={i}>
                          <strong>
                            {material.name} · {i + 1}
                          </strong>
                          {field("inventory" + suffix, l.inventory)}
                          {field("kit" + suffix, l.kit)}
                        </div>
                      );
                    })}
                    {duplicate && (
                      <p role="alert">
                        {repeated ? eq.repeated : eq.duplicate}
                      </p>
                    )}
                    <small>{eq.oneReceipt}</small>
                    <div className={s.actions}>
                      {items.length < maxReceiptAssets && (
                        <button
                          type="button"
                          data-receipt-add=""
                          onClick={() =>
                            change("instances", String(items.length + 1))
                          }
                        >
                          {eq.add}
                        </button>
                      )}
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            change("instances", String(items.length - 1))
                          }
                        >
                          {eq.remove}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
            {dispatch && (
              <>
                <Numbers
                  items={[
                    [h.place, op.hold.location],
                    [h.pieces, amount(op.hold.remaining, op.line.unit)],
                    [l.sent, amount(op.hold.dispatched, op.line.unit)],
                  ]}
                />
                {available && (
                  <p>
                    {[
                      available.number,
                      available.kit,
                      available.condition ? t[available.condition] : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {blocked && <p role="alert">{t.blocked}</p>}
              </>
            )}
            {place &&
              select(
                "location",
                kind === "DISPATCH"
                  ? l.transit
                  : kind === "RESERVE"
                    ? l.location
                    : l.target,
                targets,
              )}
            {(offers.length > 0 || staleOrder) && (
              <div data-receiving="">
                <label>
                  {f.binding}
                  <select
                    name="fulfillment"
                    value={v.fulfillment ?? ""}
                    onChange={(e) => change("fulfillment", e.target.value)}
                  >
                    <option value="">{f.unlinked}</option>
                    {staleOrder && (
                      <option value={v.fulfillment} disabled>
                        {f.updated}
                      </option>
                    )}
                    {offers.map((o) => (
                      <option
                        key={o.revisionId}
                        value={o.revisionId + "/" + o.version}
                      >
                        {o.project ?? f.allSites} · {f.version} {o.revision} ·{" "}
                        {amount(o.remaining, unit)}
                      </option>
                    ))}
                  </select>
                </label>
                {staleOrder && <p role="alert">{f.updated}</p>}
                {selection && (
                  <p role="status">
                    {f.remaining} · {amount(selection.remaining, unit)}
                    {accepted?.left !== undefined && (
                      <>
                        {" "}
                        · {f.after} · {amount(accepted.left, unit)}
                      </>
                    )}
                  </p>
                )}
                {accepted?.error && (
                  <p role="alert">
                    {accepted.error === "excess" ? f.excess : t.invalid}
                  </p>
                )}
              </div>
            )}
            {op.kind === "RESERVE" && (
              <>
                {op.line.individual &&
                  select(
                    "asset",
                    l.inventory,
                    (d.shipping?.equipment ?? []).flatMap((x) =>
                      x.locationId === v.location &&
                      x.materialId === op.line.materialId &&
                      x.assetId &&
                      !x.blocked
                        ? [{ id: x.assetId, name: x.number ?? x.name }]
                        : [],
                    ),
                  )}
                {field("expires", l.expires, "datetime-local")}
              </>
            )}
            {numbered ? (
              <strong>
                {l.qty} · {amount(String(items.length), unit)}
              </strong>
            ) : (
              !("order" in op) &&
              field("quantity", l.qty + (unit ? " · " + unit : ""))
            )}
            {("move" in op ||
              "shipment" in op ||
              kind === "EXTERNAL" ||
              kind === "DISPATCH") &&
              field("document", l.document)}
            {op.kind === "DISPATCH" && (
              <>
                {field("carrier", l.carrier, "text", false)}
                {op.line.returnable && field("returnDue", l.returnDue, "date")}
              </>
            )}
            {!["GOOD", "RESERVE", "DISPATCH"].includes(kind) &&
              field("reason", l.reason)}
            {check?.error && v.quantity && (
              <p role="alert">
                {h[check.error]} ·{" "}
                {op.kind === "DISPATCH" &&
                  amount(op.hold.remaining, op.line.unit)}
              </p>
            )}
            {dispatch && check?.value && (
              <section data-preview="">
                <h3>{h.next}</h3>
                <p>
                  {op.hold.location} → {op.line.project} · {op.line.recipient}
                </p>
                <p>
                  {h.deliveryBy} · {v.carrier?.trim() || h.noCarrier}
                </p>
                <Numbers
                  items={[
                    [l.transit, amount(check.value, op.line.unit)],
                    [h.leftHeld, amount(check.left, op.line.unit)],
                    ...(physical === null
                      ? []
                      : [
                          [h.leftStock, amount(physical, op.line.unit)] as [
                            string,
                            string,
                          ],
                        ]),
                  ]}
                />
                <small>{h.inTransit}</small>
              </section>
            )}
            <label className={css.confirm}>
              <input
                type="checkbox"
                name="confirmed"
                required
                checked={v.confirmed === "true"}
                onChange={(e) =>
                  !pending && set({ ...v, confirmed: String(e.target.checked) })
                }
              />
              {l.confirm}
            </label>
            {error && <p role="alert">{error}</p>}
            <div className={s.actions}>
              {draft && !pending && (
                <button type="button" onClick={save}>
                  {l.save}
                </button>
              )}
              <button
                type="submit"
                disabled={blocked || !!check?.error}
                className={s.primary}
              >
                {pending ? h.retry : l[kind]}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </form>
  );
}
