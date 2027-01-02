import { useState, useEffect } from "react";
import { access } from "../../login/auth-request";
import { invoiceLabels } from "./invoice-labels";
import { partnerLabels } from "./partner-labels";
import {
  fields,
  useSave,
  checkStatus,
  interrupt,
  type Card,
  type PartnerProps,
  type Result,
} from "./partner-data";
import css from "./partners.module.css";
import buttons from "./invoices.module.css";
type Material = Card["materials"][number];
async function available(tenantId: string, signal: AbortSignal) {
  const list: Material[] = [];
  let after: string | null = null;
  do {
    const result: Awaited<ReturnType<typeof access.queryCatalog>> =
      await access.queryCatalog(
        { tenantId, pageSize: 500, ...(after ? { after } : {}) },
        signal,
      );
    if (!result.ok) {
      checkStatus(result.status);
      throw Error();
    }
    const units = new Map(result.data.units.map((u) => [u.id, u.symbol]));
    for (const m of result.data.materials)
      if (m.active)
        list.push({
          id: m.id,
          name: m.name,
          active: m.active,
          unit: units.get(m.unitId) ?? "",
        });
    after = result.data.next;
  } while (after && !signal.aborted);
  return list.sort((a, b) => a.name.localeCompare(b.name, "ru-KG"));
}
export function PartnerEditor({
  language,
  tenantId,
  card,
  onClose,
  onSave,
  reset,
}: PartnerProps & {
  card: Card | undefined;
  onClose: () => void;
  onSave: (r: Result) => void;
  reset: () => void;
}) {
  const l = partnerLabels[language],
    f = invoiceLabels[language];
  const [items, setItems] = useState<Material[]>(),
    [error, notify] = useState(""),
    [reload, refresh] = useState(0);
  const [chosen, select] = useState<Material[]>(card?.materials ?? []);
  const [needle, search] = useState("");
  const { submit, locked, notice } = useSave(language, onSave, reset);
  useEffect(() => {
    const c = new AbortController();
    void available(tenantId, c.signal)
      .then((m) => {
        if (!c.signal.aborted) setItems(m);
      })
      .catch((e: unknown) => {
        if (!c.signal.aborted) {
          interrupt(e);
          notify(navigator.onLine ? l.failed : f.offline);
        }
      });
    return () => c.abort();
  }, [tenantId, l, f, reload]);
  const ids = new Set(chosen.map((m) => m.id));
  const options = items?.filter(
    (m) =>
      !ids.has(m.id) &&
      m.name.toLowerCase().includes(needle.trim().toLowerCase()),
  );
  return (
    <form
      className={css.panel}
      data-partner-editor=""
      onSubmit={(e) => {
        e.preventDefault();
        if (!items || locked) return;
        const form = new FormData(e.currentTarget);
        const field = (key: string) =>
          String(form.get(key) ?? "").trim() || null;
        void submit({
          kind: "PARTNER",
          tenantId,
          partnerId: card?.id ?? null,
          expectedVersion: card?.version ?? 0,
          commandKey: crypto.randomUUID(),
          name: field("name") ?? "",
          legalName: field("legalName"),
          registration: field("registration"),
          address: field("address"),
          contact: field("contact"),
          phone: field("phone"),
          email: field("email"),
          materialIds: chosen.map((m) => m.id),
        });
      }}
    >
      <h3>{card ? l.edit : l.newPartner}</h3>
      <fieldset disabled={locked}>
        <label>
          {l.display}
          <input
            name="name"
            required
            readOnly={!!card}
            maxLength={160}
            defaultValue={card?.name}
          />
        </label>
        <small>{l.unchanged}</small>
        <div className={css.grid}>
          {fields.map((field) => (
            <label key={field}>
              {l[field]}
              <input
                name={field}
                type={
                  field === "email"
                    ? "email"
                    : field === "phone"
                      ? "tel"
                      : "text"
                }
                autoComplete="off"
                maxLength={
                  field === "address"
                    ? 500
                    : field === "legalName"
                      ? 250
                      : field === "email"
                        ? 254
                        : field === "phone"
                          ? 80
                          : 160
                }
                defaultValue={card?.[field] ?? ""}
              />
            </label>
          ))}
        </div>
        <strong>
          {l.materials} · {chosen.length}
        </strong>
        {chosen.map((m) => (
          <div className={css.item} key={m.id} data-linked-material={m.id}>
            <span>
              {m.name} · {m.unit}
              {!m.active ? " · " + l.archived : ""}
            </span>
            <button
              type="button"
              aria-label={f.remove + " · " + m.name}
              onClick={() => select(chosen.filter((i) => i.id !== m.id))}
            >
              {f.remove}
            </button>
          </div>
        ))}
        {error ? (
          <p role="alert">
            {error}{" "}
            <button
              type="button"
              onClick={() => {
                notify("");
                refresh((i) => i + 1);
              }}
            >
              {f.retry}
            </button>
          </p>
        ) : !options ? (
          <p role="status">{f.loading}</p>
        ) : (
          <>
            <label>
              {l.materialSearch}
              <input
                type="search"
                maxLength={160}
                value={needle}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
              />
            </label>
            <label>
              {l.addMaterial}
              <select
                name="link"
                value=""
                onChange={(e) => {
                  const m = options.find((i) => i.id === e.target.value);
                  if (m) {
                    select([...chosen, m]);
                    search("");
                  }
                }}
              >
                <option value="">
                  {l.chooseMaterial} · {options.length}
                </option>
                {options.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name} · {m.unit}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <div className={css.bar}>
          <button type="button" onClick={onClose}>
            {f.cancel}
          </button>
          <button
            type="submit"
            className={buttons.primary}
            disabled={!items || chosen.some((c) => !c.active)}
          >
            {l.save}
          </button>
        </div>
      </fieldset>
      {notice}
    </form>
  );
}
