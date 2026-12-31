import {
  identities,
  measurements,
  readSheet,
  type Extra,
  type Fields,
} from "./sheet";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { access } from "../../login/auth-request";
import { DateField } from "../../date-field";
import { Receipt, pendingKey } from "./receipt";
import { Comparison } from "./records";
import {
  modes,
  type Action,
  type Command,
  type Context,
  type Place,
} from "./model";
import css from "../supply/supply.module.css";
import s from "../../work/work.module.css";
import styles from "./inventory.module.css";

function Sheet({
  m,
  f,
  change,
}: {
  m: Context;
  f: Fields;
  change: (values: Partial<Fields>) => void;
}) {
  const { active, stock, l, c, progress } = m;
  const [removing, ask] = useState("");
  if (!active) return null;
  const update = (x: Extra, patch: Partial<Extra>) =>
    change({
      extra: f.extra.map((row) =>
        row.id === x.id ? { ...row, ...patch } : row,
      ),
    });
  const filled = [...f.values, ...f.extra.map((x) => x.actual)].filter((v) =>
    v.trim(),
  ).length;
  return (
    <>
      <div className={styles.note}>
        <strong>
          {l.filled} · {progress(filled, active.lines.length + f.extra.length)}
        </strong>
        <small>
          {l.hidden} · {l.blind}
        </small>
      </div>
      {active.lines.map((x, i) => (
        <div className={styles.line} key={x.materialId + (x.assetId ?? "")}>
          <label>
            {[x.name, x.number ?? x.assetId, x.unit]
              .filter(Boolean)
              .join(" · ")}
            <input
              inputMode="decimal"
              name={"quantity" + i}
              required
              maxLength={128}
              value={f.values[i] ?? ""}
              onChange={(e) =>
                change({
                  values: f.values.map((v, index) =>
                    i === index ? e.target.value : v,
                  ),
                })
              }
            />
          </label>
          {x.number && /[1-9]/.test(f.values[i] ?? "") && (
            <>
              <p>
                {l.kit} · {x.kit}
              </p>
              <label>
                {l.verify}
                <input
                  name={"serial" + i}
                  required
                  maxLength={160}
                  autoComplete="off"
                  value={f.serials?.[i] ?? ""}
                  onChange={(e) =>
                    change({
                      serials: active.lines.map((_, j) =>
                        j === i ? e.target.value : (f.serials?.[j] ?? ""),
                      ),
                      kits: active.lines.map(
                        (_, j) => j !== i && !!f.kits?.[j],
                      ),
                    })
                  }
                />
              </label>
              <label className={css.confirm}>
                <input
                  type="checkbox"
                  required
                  name={"kit" + i}
                  checked={!!f.kits?.[i]}
                  onChange={(e) =>
                    change({
                      kits: active.lines.map((_, j) =>
                        j === i ? e.target.checked : !!f.kits?.[j],
                      ),
                    })
                  }
                />
                {l.checkKit}
              </label>
            </>
          )}
        </div>
      ))}
      {!active.lines.length && !f.extra.length && <p>{l.emptyPlace}</p>}
      {f.extra.map((row, i) => {
        const material = stock.countMaterials.find(
          (x) => x.id === row.material,
        );
        return (
          <div key={row.id} className={styles.found}>
            <strong>
              {l.found} · {i + 1}
            </strong>
            <label>
              {c.material}
              <select
                required
                name={"material" + i}
                value={row.material}
                onChange={(e) =>
                  update(row, {
                    material: e.target.value,
                    asset: "",
                    actual: "",
                  })
                }
              >
                <option value="">{m.t.select}</option>
                {stock.countMaterials.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.unit}
                  </option>
                ))}
              </select>
            </label>
            {material?.individual && (
              <label>
                {l.foundSerial}
                <input
                  name={"asset" + i}
                  maxLength={160}
                  required
                  value={row.asset}
                  onChange={(e) => update(row, { asset: e.target.value })}
                />
              </label>
            )}
            <label>
              {c.actual} · {material?.unit}
              <input
                name={"found" + i}
                inputMode="decimal"
                required
                maxLength={128}
                value={row.actual}
                onChange={(e) => update(row, { actual: e.target.value })}
              />
            </label>
            <label>
              {l.where}
              <input
                name={"where" + i}
                value={row.note ?? ""}
                maxLength={500}
                onChange={(e) => update(row, { note: e.target.value })}
              />
            </label>
            {removing === row.id ? (
              <>
                <p role="status">{l.removeFinding}</p>
                <div className={s.actions}>
                  <button type="button" onClick={() => ask("")}>
                    {l.keep}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ask("");
                      change({ extra: f.extra.filter((x) => x.id !== row.id) });
                    }}
                  >
                    {c.remove}
                  </button>
                </div>
              </>
            ) : (
              <button type="button" onClick={() => ask(row.id)}>
                {c.remove}
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() =>
          change({
            extra: [
              ...f.extra,
              { id: crypto.randomUUID(), material: "", asset: "", actual: "" },
            ],
          })
        }
      >
        {c.add}
      </button>
      {f.extra.length > 0 && (
        <details className={styles.results}>
          <summary>{l.noCatalog}</summary>
          <div>{l.noCatalogHint}</div>
        </details>
      )}
    </>
  );
}
type Props = {
  m: Context;
  action: Action;
  zone: Place | undefined;
  close: () => void;
  done: () => void;
  saved: () => void;
};
export function Form({ m, action, zone, close, done, saved }: Props) {
  const { d, count, c, l, t, house } = m;
  const sheet = action === "COUNT_ZONE";
  const [draft] = useState(() => {
    try {
      return sheet ? readSheet(m) : null;
    } catch {
      return null;
    }
  });
  const [f, set] = useState<Fields>(() =>
    draft && draft !== "stale"
      ? draft
      : {
          values: m.active?.lines.map(() => "") ?? [],
          extra: [],
          doc: "",
          reason: "",
        },
  );
  const [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [confirmed, confirm] = useState(false),
    [conflict, stale] = useState(false);
  const [mode, select] = useState<(typeof modes)[number]>("PERIODIC");
  const [pending, probe] = useState(() =>
    sheet && draft && draft !== "stale" ? pendingKey(m) : "",
  );
  const request = useRef<AbortController | null>(null),
    key = useRef(pending);
  function uncertain() {
    if (!sheet) {
      tell(l.unknown);
      return;
    }
    probe(key.current);
    confirm(false);
    try {
      sessionStorage.setItem(
        m.key,
        JSON.stringify({
          ...f,
          stamp: m.stamp,
          rows: identities(m),
          pending: key.current,
        }),
      );
    } catch {
      tell(t.noDraft);
    }
  }
  useEffect(() => () => request.current?.abort(), []);
  function change(patch: Partial<Fields>) {
    set((prev) => ({ ...prev, ...patch }));
    key.current = "";
    confirm(false);
    tell("");
  }
  function save() {
    try {
      sessionStorage.setItem(
        m.key,
        JSON.stringify({ ...f, stamp: m.stamp, rows: identities(m) }),
      );
      saved();
    } catch {
      tell(t.noDraft);
    }
  }
  function command(data: FormData): Command | string {
    const doc = f.doc.trim(),
      reason = f.reason.trim();
    if (!doc || !reason) return l.rejected;
    const base = {
      tenantId: d.tenantId,
      warehouseId: house.id,
      expectedVersion: count.version,
      commandKey: (key.current ||= crypto.randomUUID()),
      document: doc,
      reason,
      confirmed: true as const,
    };
    switch (action) {
      case "PLAN_COUNT":
        return {
          ...base,
          kind: action,
          firstDue: String(data.get("due")),
          intervalDays: Number(data.get("interval")),
        };
      case "START_COUNT":
        return { ...base, kind: action, mode };
      case "LOCK_ZONE":
      case "INTERRUPT_ZONE":
        return zone
          ? { ...base, kind: action, locationId: zone.locationId }
          : l.conflict;
      case "COUNT_ZONE": {
        const lines = measurements(m, f);
        if (typeof lines === "string") return lines;
        return m.active
          ? { ...base, kind: action, locationId: m.active.locationId, lines }
          : l.conflict;
      }
      default:
        return { ...base, kind: action };
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || busy || conflict || pending) return;
    const cmd = command(new FormData(event.currentTarget));
    if (typeof cmd === "string") {
      tell(cmd);
      return;
    }
    if (!navigator.onLine) {
      tell(l.offline);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    tell("");
    try {
      const result = await access.writeStorage(cmd, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.ok) {
        if (result.status >= 500 || result.status === 0) {
          uncertain();
          return;
        }
        const denied = result.status === 403 || result.status === 401;
        stale(denied || result.status === 409);
        tell(
          denied
            ? l.denied
            : result.status === 409
              ? l.conflict
              : sheet && f.extra.some((x) => x.asset)
                ? l.chooseUnknown
                : l.rejected,
        );
        return;
      }
      if (sheet)
        try {
          sessionStorage.removeItem(m.key);
        } catch {
          /* A stale draft cannot be submitted against a newer count. */
        }
      done();
    } catch {
      if (!controller.signal.aborted) uncertain();
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  const note =
    action === "LOCK_ZONE"
      ? l.lock
      : action === "INTERRUPT_ZONE"
        ? l.interrupt
        : action === "ABORT_COUNT"
          ? l.abort
          : action === "CONFIRM_COUNT"
            ? c.review
            : action === "START_COUNT"
              ? l.start
              : "";
  if (pending)
    return (
      <div className={css.editor}>
        <div className={styles.dialogTitle}>
          <h2>{l.input}</h2>
          <button type="button" onClick={close}>
            {t.close}
          </button>
        </div>
        <Receipt
          m={m}
          commandKey={pending}
          done={done}
          absent={() => {
            probe("");
            tell(l.noReceipt);
            confirm(false);
          }}
        />
        {error && <p role="alert">{error}</p>}
      </div>
    );
  return (
    <form className={css.editor} data-count-form={action} onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className={styles.dialogTitle}>
          <h2>{sheet ? l.input : c[action]}</h2>
          <button type="button" onClick={close}>
            {t.close}
          </button>
        </div>
        <p>
          {[house.name, count.document, zone?.name].filter(Boolean).join(" · ")}
        </p>
        {note && <p className={styles.note}>{note}</p>}
        {action === "CONFIRM_COUNT" && (
          <details className={styles.results} data-count-review="">
            <summary>
              {c.done} · {m.progress(m.completed, count.zones.length)}
            </summary>
            {count.zones.map((place) => (
              <div key={place.locationId}>
                <strong>{place.name}</strong>
                {place.lines.length ? (
                  <Comparison
                    m={m}
                    lines={place.lines}
                    opening={count.mode === "OPENING"}
                  />
                ) : (
                  <span>{l.emptyVerified}</span>
                )}
              </div>
            ))}
          </details>
        )}
        {action === "PLAN_COUNT" && (
          <>
            <label>
              {c.date}
              <DateField
                name="due"
                required
                defaultValue={count.due ?? ""}
                onValue={() => change({})}
              />
            </label>
            <label>
              {c.cycle}
              <input
                name="interval"
                type="number"
                required
                min="1"
                max="36500"
                defaultValue={count.intervalDays ?? ""}
                onChange={() => change({})}
              />
            </label>
          </>
        )}
        {action === "START_COUNT" && (
          <label>
            {c.mode}
            <select
              name="mode"
              value={mode}
              onChange={(e) => {
                const v = modes.find((x) => x === e.target.value);
                if (v) select(v);
                change({});
              }}
            >
              {modes
                .filter((x) => x !== "OPENING" || count.details?.canOpen)
                .map((x) => (
                  <option key={x} value={x}>
                    {c[x]}
                  </option>
                ))}
            </select>
          </label>
        )}
        {action === "START_COUNT" && !count.details?.canOpen && (
          <small>{l.closedEarlier}</small>
        )}
        {draft && (
          <p role="status">{draft === "stale" ? l.stale : l.restored}</p>
        )}
        {sheet && <Sheet m={m} f={f} change={change} />}
        <label>
          {c.doc}
          <input
            name="doc"
            required
            maxLength={160}
            value={f.doc}
            onChange={(e) => change({ doc: e.target.value })}
          />
        </label>
        <label>
          {c.reason}
          <input
            name="reason"
            required
            maxLength={160}
            value={f.reason}
            onChange={(e) => change({ reason: e.target.value })}
          />
        </label>
        <label className={css.confirm}>
          <input
            type="checkbox"
            name="confirmed"
            required
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />
          {sheet && !m.active?.lines.length && !f.extra.length
            ? l.emptyConfirm
            : c.confirm}
        </label>
        {error && <p role="alert">{error}</p>}
        {sheet && <small>{l.local}</small>}
        <div className={s.actions}>
          {sheet && !conflict && (
            <button type="button" onClick={save}>
              {l.save}
            </button>
          )}
          {conflict ? (
            <button type="button" onClick={() => window.location.reload()}>
              {l.retry}
            </button>
          ) : (
            <button type="submit" className={s.primary}>
              {c[action]}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
