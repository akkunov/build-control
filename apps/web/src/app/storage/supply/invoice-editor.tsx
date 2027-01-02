import { PartnerPicker, type Card } from "./partner-data";
import { useEffect, useRef, useState, useCallback } from "react";
import { normalizeInventoryNumber } from "@build-control/contracts/access";
import { access, AuthInterruption } from "../../login/auth-request";
import { fulfillmentLabels } from "../../projects/fulfillment-labels";
import { FileEvidence } from "../transfers/evidence";
import { Dialog } from "./dialog";
import { invoiceLabels } from "./invoice-labels";
import { draftLine, validate, InvoiceLine, type Row } from "./invoice-line";
import type { Supply } from "./use-supply";
import styles from "./supply.module.css";
import css from "./invoices.module.css";

type Command = Parameters<typeof access.receiveInvoice>[0];
type Props = {
  d: Supply;
  language: "ru" | "ky";
  close: () => void;
  done: (message?: string) => void;
};
const decimal = (v: string) => v.trim().replace(",", ".");
export function InvoiceEditor({ d, language, close, done }: Props) {
  const l = invoiceLabels[language],
    f = fulfillmentLabels[language];
  const catalog = (d.stock?.catalog ?? []).filter((m) => m.active);
  const available = new Map(catalog.map((m) => [m.id, m]));
  const places = (d.stock?.locations ?? []).filter(
    (p) => p.active && ["ZONE", "TEMP"].includes(p.type),
  );
  const offers = d.shipping?.fulfillments ?? [];
  const orders = new Map(
    offers
      .filter((x) => places.some((p) => p.warehouseId === x.warehouseId))
      .map((x) => [x.revisionId, x]),
  );
  const [revision, setRevision] = useState(""),
    [where, choose] = useState(
      places.length === 1 ? (places[0]?.id ?? "") : "",
    );
  const [supplier, setSupplier] = useState(""),
    [number, setNumber] = useState(""),
    [reason, setReason] = useState("");
  const [partner, pick] = useState<Card>(),
    [typed, manual] = useState(false);
  const [rows, edit] = useState<Row[]>([]),
    [checked, confirm] = useState(false);
  const [busy, wait] = useState(false),
    [message, warn] = useState(""),
    [retry, repeat] = useState<Command>();
  const [posted, save] = useState(""),
    [files, show] = useState<{ id: string; mediaType: string }[]>([]);
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (posted) heading.current?.focus();
  }, [posted]);
  const order = orders.get(revision);
  const targets = places.filter(
    (p) => !order || p.warehouseId === order.warehouseId,
  );
  const choices = offers.filter((o) => o.revisionId === revision);
  const options = catalog.filter(
    (m) =>
      (!revision || choices.some((x) => x.materialId === m.id)) &&
      !rows.some((x) => x.material.id === m.id),
  );
  const codes = rows
    .flatMap((x) =>
      x.assets.map((a) => normalizeInventoryNumber(a.inventoryNumber)),
    )
    .filter(Boolean);
  const duplicate = codes.length !== new Set(codes).size;
  const missing = choices.some((x) => !available.has(x.materialId));
  const nothing =
    !!rows.length && rows.every((r) => r.actual && !/[1-9]/.test(r.actual));
  const allowed =
    where &&
    supplier.trim() &&
    number.trim() &&
    reason.trim() &&
    rows.length &&
    !nothing &&
    !duplicate &&
    !missing &&
    rows.every((r) => validate(r, l).valid);
  const choosePartner = useCallback(
    (card: Card | undefined, automatic: boolean) => {
      pick(card);
      manual(!automatic);
      setSupplier(card?.name ?? "");
      confirm(false);
      warn("");
    },
    [],
  );
  function update(next: Row[]) {
    if (
      partner &&
      !typed &&
      (next.length !== rows.length ||
        next.some((r, i) => r.material.id !== rows[i]?.material.id))
    ) {
      pick(undefined);
      setSupplier("");
    }
    edit(next);
    confirm(false);
    warn("");
  }
  function fromOrder(id: string) {
    const selected = orders.get(id);
    const matches = places.filter(
      (p) => !selected || p.warehouseId === selected.warehouseId,
    );
    choose(
      matches.length === 1
        ? (matches[0]?.id ?? "")
        : matches.some((p) => p.id === where)
          ? where
          : "",
    );
    setRevision(id);
    update(
      offers
        .filter((o) => o.revisionId === id)
        .flatMap((o) => {
          const m = available.get(o.materialId);
          return m ? [draftLine(m, o)] : [];
        }),
    );
  }
  function add(id: string) {
    const m = options.find((x) => x.id === id);
    if (m)
      update([
        ...rows,
        draftLine(
          m,
          choices.find((x) => x.materialId === id),
        ),
      ]);
  }
  function command(): Command {
    return {
      tenantId: d.tenantId,
      commandKey: crypto.randomUUID(),
      locationId: where,
      supplier,
      ...(partner
        ? { partner: { id: partner.id, version: partner.version } }
        : {}),
      document: number,
      reason,
      confirmed: true,
      ...(revision ? { revisionId: revision } : {}),
      lines: rows.map((r) => ({
        materialId: r.material.id,
        unitId: r.material.unitId,
        declared: decimal(r.declared),
        quantity: decimal(r.actual),
        expectedVersion: r.material.individual
          ? 0
          : (d.stock?.balances.find(
              (b) => b.locationId === where && b.materialId === r.material.id,
            )?.stockVersion ?? 0),
        ...(r.pending ? { orderVersion: r.pending.version } : {}),
        ...(r.note.trim() ? { note: r.note } : {}),
        ...(r.assets.length ? { assets: r.assets } : {}),
      })),
    };
  }
  async function submit() {
    if (busy || controller.current || (!retry && (!allowed || !checked)))
      return;
    if (!navigator.onLine) {
      warn(l.offline);
      return;
    }
    const payload = retry ?? command(),
      task = new AbortController();
    controller.current = task;
    wait(true);
    warn("");
    try {
      const r = await access.receiveInvoice(payload, task.signal);
      if (task.signal.aborted) return;
      if (!r.ok) {
        if ([401, 403, 404].includes(r.status)) return location.reload();
        if (r.status >= 500) throw Error();
        repeat(undefined);
        confirm(false);
        warn(r.status === 409 ? l.conflict : l.invalid);
        return;
      }
      save(r.data.id);
    } catch (e) {
      if (task.signal.aborted) return;
      if (
        e instanceof AuthInterruption &&
        ["denied", "expired"].includes(e.state)
      )
        return location.reload();
      repeat(payload);
      warn(l.unknown);
    } finally {
      controller.current = null;
      if (!task.signal.aborted) wait(false);
    }
  }
  function dismiss() {
    if (!busy) {
      if (posted) done(l.posted);
      else close();
    }
  }
  return (
    <Dialog title={posted ? l.posted : l.create} close={dismiss}>
      <div className={css.wrap} data-invoice-editor="">
        <h2 ref={heading} tabIndex={-1}>
          {posted ? l.posted : l.create}
        </h2>
        {posted ? (
          <div className={css.stack} data-invoice-posted="">
            <strong>
              {supplier} · {number}
            </strong>
            <p>{l.attach}</p>
            <FileEvidence
              language={language}
              tenantId={d.tenantId}
              kind="invoice"
              offline={l.offline}
              title={l.files}
              saved={l.attached}
              record={{ id: posted, canAttach: true }}
              files={files}
              onSaved={show}
              onBusy={wait}
            />
            <button className={css.primary} disabled={busy} onClick={dismiss}>
              {l.done}
            </button>
          </div>
        ) : (
          <form
            className={styles.editor}
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <fieldset
              disabled={busy || !!retry}
              onChange={() => {
                confirm(false);
                warn("");
              }}
            >
              <label>
                {l.order}
                <select
                  name="revisionId"
                  value={revision}
                  disabled={rows.length > 0}
                  onChange={(e) => fromOrder(e.target.value)}
                >
                  <option value="">{l.manual}</option>
                  {[...orders.values()].map((o) => (
                    <option key={o.revisionId} value={o.revisionId}>
                      {o.project ?? f.allSites} · {f.version} {o.revision} ·{" "}
                      {
                        d.stock?.warehouses.find((w) => w.id === o.warehouseId)
                          ?.name
                      }
                    </option>
                  ))}
                </select>
              </label>
              {!!rows.length && !!orders.size && <small>{l.locked}</small>}
              {missing && <p role="alert">{l.conflict}</p>}
              <label>
                {l.place}
                <select
                  required
                  name="location"
                  value={where}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">{l.choose}</option>
                  {targets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {
                        d.stock?.warehouses.find((w) => w.id === p.warehouseId)
                          ?.name
                      }{" "}
                      · {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {!places.length && <p role="alert">{l.blocked}</p>}
              {!!places.length && (
                <PartnerPicker
                  tenantId={d.tenantId}
                  language={language}
                  selected={partner}
                  typed={typed || busy || !!retry || checked}
                  choose={choosePartner}
                  ids={rows
                    .map((r) => r.material.id)
                    .sort()
                    .join(",")}
                />
              )}
              <div className={css.pair}>
                <label>
                  {l.supplier}
                  <input
                    name="supplier"
                    required
                    maxLength={160}
                    value={supplier}
                    readOnly={!!partner}
                    onChange={(e) => {
                      manual(true);
                      setSupplier(e.target.value);
                    }}
                  />
                </label>
                <label>
                  {l.number}
                  <input
                    name="document"
                    required
                    maxLength={160}
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                  />
                </label>
              </div>
              <label>
                {l.reason}
                <input
                  name="reason"
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <strong>
                {l.positions} · {rows.length}
              </strong>
              {!!rows.length && <small>{l.instruction}</small>}
              {rows.map((row) => (
                <InvoiceLine
                  key={row.material.id}
                  row={row}
                  l={l}
                  set={(patch) =>
                    update(
                      rows.map((r) => (r === row ? { ...r, ...patch } : r)),
                    )
                  }
                  remove={() => update(rows.filter((r) => r !== row))}
                />
              ))}
              {!!options.length && (
                <label>
                  {l.add}
                  <select
                    name="material"
                    value=""
                    onChange={(e) => add(e.target.value)}
                  >
                    <option value="">—</option>
                    {options.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.unit}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {duplicate && <p role="alert">{l.duplicate}</p>}
              {nothing && <p role="alert">{l.zero}</p>}
            </fieldset>
            <label className={styles.confirm}>
              <input
                type="checkbox"
                name="confirmed"
                required
                disabled={busy || !!retry || !allowed}
                checked={checked}
                onChange={(e) => confirm(e.target.checked)}
              />
              {l.confirm}
            </label>
            {message && <p role="alert">{message}</p>}
            {message === l.conflict && (
              <button type="button" onClick={() => done(l.conflict)}>
                {l.refresh}
              </button>
            )}
            <div className={css.actions}>
              <button type="button" disabled={busy} onClick={dismiss}>
                {l.cancel}
              </button>
              <button
                className={css.primary}
                type="submit"
                disabled={busy || (!retry && (!allowed || !checked))}
              >
                {busy ? l.sending : retry ? l.retry : l.commit}
              </button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}
