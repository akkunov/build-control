import { maxReceiptAssets } from "@build-control/contracts/access";
import { subtractVolume } from "../../projects/progress";
import { amount, type Supply } from "./use-supply";
import { checkAmount } from "./quantities";
import type { invoiceLabels } from "./invoice-labels";
import css from "./invoices.module.css";

type Material = NonNullable<NonNullable<Supply["stock"]>["catalog"]>[number];
type Pending = NonNullable<
  NonNullable<Supply["shipping"]>["fulfillments"]
>[number];
type Labels = typeof invoiceLabels.ru;
export type Row = {
  material: Material;
  pending: Pending | undefined;
  declared: string;
  actual: string;
  note: string;
  assets: { inventoryNumber: string; kit: string }[];
};
export function draftLine(material: Material, pending?: Pending): Row {
  return {
    material,
    pending,
    declared: pending?.remaining.replace(".", ",") ?? "",
    actual: "",
    note: "",
    assets: [],
  };
}
export function difference(
  declared: string,
  received: string,
  l: Labels,
  unit: string,
) {
  const missing = subtractVolume(declared, received);
  if (missing === "0") return "";
  return (
    (missing === null ? l.over : l.short) +
    " · " +
    amount(missing ?? subtractVolume(received, declared) ?? "0", unit)
  );
}
const counts = Array.from({ length: maxReceiptAssets + 1 }, (_, i) =>
  String(i),
);
export function validate(row: Row, l: Labels) {
  const { material, declared, actual, pending } = row;
  const plan = checkAmount(
    declared,
    declared.trim().replace(",", "."),
    material,
    true,
  );
  const got = checkAmount(
    actual,
    pending?.remaining ?? actual.trim().replace(",", "."),
    material,
    true,
  );
  if (plan.error || got.error)
    return {
      valid: false,
      reason: got.error === "excess" ? l.excess : l.invalid,
    };
  if (!/[1-9]/.test(plan.value + got.value))
    return { valid: false, reason: l.invalid };
  const diff = difference(plan.value, got.value, l, material.unit);
  return {
    valid:
      (!diff || !!row.note.trim()) &&
      row.assets.every((a) => a.inventoryNumber.trim() && a.kit.trim()),
    diff,
  };
}
export function InvoiceLine({
  row,
  l,
  set,
  remove,
}: {
  row: Row;
  l: Labels;
  set: (patch: Partial<Row>) => void;
  remove: () => void;
}) {
  const { material: m, pending } = row;
  const result = validate(row, l);
  const label = (name: string) => name + " · " + m.unit;
  function instances(n: string) {
    const count = counts.indexOf(n);
    set({
      actual: n,
      assets: Array.from(
        { length: count },
        (_, i) => row.assets[i] ?? { inventoryNumber: "", kit: "" },
      ),
    });
  }
  return (
    <fieldset className={css.line} data-invoice-line={m.id}>
      <legend>{m.name}</legend>
      {pending && (
        <small>
          {l.remaining} · {amount(pending.remaining, m.unit)}
        </small>
      )}
      <div className={css.pair}>
        <label>
          {label(l.declared)}
          <input
            name="declared"
            inputMode="decimal"
            maxLength={128}
            required
            value={row.declared}
            onChange={(e) => set({ declared: e.target.value })}
          />
        </label>
        <label>
          {label(l.actual)}
          {m.individual ? (
            <select
              name="actual"
              required
              value={row.actual}
              onChange={(e) => instances(e.target.value)}
            >
              <option value="">—</option>
              {counts.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          ) : (
            <input
              name="actual"
              required
              maxLength={128}
              inputMode="decimal"
              value={row.actual}
              onChange={(e) => set({ actual: e.target.value })}
            />
          )}
        </label>
      </div>
      {!m.individual && (
        <button
          type="button"
          disabled={!row.declared}
          onClick={() => set({ actual: row.declared })}
        >
          {l.same}
        </button>
      )}
      {row.assets.map((asset, i) => (
        <div className={css.pair} key={i}>
          {(["inventoryNumber", "kit"] as const).map((field) => (
            <label key={field}>
              {field === "kit" ? l.kit : l.asset} {i + 1}
              <input
                required
                value={asset[field]}
                maxLength={field === "kit" ? 500 : 160}
                onChange={(e) =>
                  set({
                    assets: row.assets.map((a, index) =>
                      index === i ? { ...a, [field]: e.target.value } : a,
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
      ))}
      {row.actual && row.declared && result.reason && (
        <p role="alert">{result.reason}</p>
      )}
      {result.diff && (
        <strong className={css.delta} role="status">
          {result.diff}
        </strong>
      )}
      <label>
        {result.diff ? l.note : l.remark}
        <textarea
          rows={2}
          name="note"
          maxLength={500}
          required={!!result.diff}
          value={row.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </label>
      <button
        type="button"
        aria-label={l.remove + " · " + m.name}
        onClick={remove}
      >
        {l.remove}
      </button>
    </fieldset>
  );
}
