import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  choiceKey,
  eligible,
  options,
  sendCommand,
  type Operation,
  type Fields,
} from "./commands";
import type { Supply } from "./use-supply";
import type { Labels } from "./labels";
import s from "../../work/work.module.css";
import css from "./supply.module.css";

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
    draft = kind === "EXTERNAL" || kind === "SUBMIT";
  const [v, set] = useState<Fields>(() =>
      op.kind === "EXTERNAL" && op.material
        ? { material: op.material }
        : draft
          ? (readDraft(d.draftKey) ?? {})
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
      : eligible(d, op);
  function change(name: string, value: string) {
    retry.current = null;
    tell("");
    set((old) => ({
      ...old,
      confirmed: "false",
      ...(name === "need"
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
          maxLength={name === "reason" ? 500 : 160}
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
        d.draftKey,
        JSON.stringify({ ...v, confirmed: "false" }),
      );
      close();
    } catch {
      tell(l.noDraft);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    tell("");
    try {
      if (!navigator.onLine) throw Error();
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
      if (!result.ok) throw Error();
      if (draft)
        try {
          sessionStorage.removeItem(d.draftKey);
        } catch {
          /* The server has already committed this document. */
        }
      done();
    } catch {
      tell(l.failed);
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
                {material?.individual && (
                  <>
                    {field("inventory", l.inventory)}
                    {field("kit", l.kit)}
                  </>
                )}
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
            {!("order" in op) &&
              field("quantity", l.qty + (unit ? " · " + unit : ""))}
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
            <label className={css.confirm}>
              <input
                type="checkbox"
                name="confirmed"
                required
                checked={v.confirmed === "true"}
                onChange={(e) =>
                  set({ ...v, confirmed: String(e.target.checked) })
                }
              />
              {l.confirm}
            </label>
            {error && <p role="alert">{error}</p>}
            <div className={s.actions}>
              {draft && (
                <button type="button" onClick={save}>
                  {l.save}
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
