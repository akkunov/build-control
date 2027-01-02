import { useState } from "react";
import { amount } from "./use-supply";
import { invoiceLabels } from "./invoice-labels";
import { partnerLabels } from "./partner-labels";
import { difference } from "./invoice-line";
import {
  Facts,
  Pager,
  useDirectory,
  useSave,
  type Card,
  type PartnerProps,
  type Discrepancy,
} from "./partner-data";
import { PartnerEditor } from "./partner-editor";
import css from "./partners.module.css";
import buttons from "./invoices.module.css";

function Measures({
  card: c,
  language,
}: {
  card: Card;
  language: PartnerProps["language"];
}) {
  const l = partnerLabels[language];
  const ratio = (count: number, total: number) =>
    total ? count + " / " + total : l.none;
  return (
    <dl className={css.measures} data-partner-stats="">
      {[
        [l.total, c.documents],
        [l.match, ratio(c.matched, c.compared)],
        [l.legacy, c.documents - c.compared],
        [l.pending, c.open],
        [l.overdue, c.overdue],
        [l.onTime, ratio(c.onTime, c.timed)],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Issue({
  line: x,
  language,
  role,
  tenantId,
  today,
  refresh,
}: PartnerProps & {
  line: Discrepancy;
  today: string;
  refresh: (saved: boolean) => void;
}) {
  const l = partnerLabels[language],
    f = invoiceLabels[language];
  const date = (iso: string) => iso.split("-").reverse().join(".");
  const qty = (v: string) => amount(v, x.unit);
  const pending = x.remaining !== "0";
  const late =
    x.due && (pending ? x.due < today : x.delivered && x.delivered > x.due);
  const { submit, notice, locked } = useSave(
    language,
    () => refresh(true),
    () => refresh(false),
  );
  const [key, select] = useState("");
  const chosen = x.candidates.find((c) => c.id === key);
  const base = () => ({
    tenantId,
    externalId: x.externalId,
    materialId: x.materialId,
    expectedVersion: x.version,
    commandKey: crypto.randomUUID(),
  });
  return (
    <div className={css.panel} data-shortage={x.externalId}>
      <div className={css.item}>
        <strong>{x.material}</strong>
        <strong className={css.delta}>
          {difference(x.declared, x.received, f, x.unit)}
        </strong>
      </div>
      <small>
        {x.document} · {date(x.date)} · {x.warehouse}
      </small>
      <dl className={css.facts}>
        <div>
          <dt>{f.declared}</dt>
          <dd>{qty(x.declared)}</dd>
        </div>
        <div>
          <dt>{f.actual}</dt>
          <dd>{qty(x.received)}</dd>
        </div>
      </dl>
      {x.note && (
        <span>
          {f.note} · {x.note}
        </span>
      )}
      {x.credited !== "0" && (
        <span>
          {l.credited} · {qty(x.credited)}
        </span>
      )}
      {pending ? (
        <strong>
          {l.amount} · {qty(x.remaining)}
        </strong>
      ) : x.delivered ? (
        <strong>
          {l.done} · {date(x.delivered)}
        </strong>
      ) : null}
      {x.due && (
        <strong className={late ? css.delta : undefined}>
          {late ? l.overdue : l.due} · {date(x.due)}
        </strong>
      )}
      {!!x.events.length && (
        <details>
          <summary>
            {l.timeline} · {x.events.length}
          </summary>
          <ol>
            {x.events.map((e, i) => (
              <li key={i}>
                {date(e.date)} ·{" "}
                {e.due
                  ? l.due + " " + date(e.due)
                  : e.document + " · " + qty(e.amount ?? "0")}
              </li>
            ))}
          </ol>
        </details>
      )}
      {role === "WH" && pending && (
        <>
          <fieldset disabled={locked}>
            <form
              className={css.bar}
              onSubmit={(e) => {
                e.preventDefault();
                const due = String(new FormData(e.currentTarget).get("due"));
                void submit({ ...base(), kind: "PROMISE", due });
              }}
            >
              <label>
                {l.due}
                <input
                  type="date"
                  name="due"
                  required
                  defaultValue={x.due ?? ""}
                />
              </label>
              <button type="submit">{l.assign}</button>
            </form>
            {!x.candidates.length ? (
              <small>{l.explain}</small>
            ) : (
              <>
                <label>
                  {l.proof}
                  <select
                    name="delivery"
                    value={key}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">{l.chooseInvoice}</option>
                    {x.candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.document} · {qty(c.amount)}
                      </option>
                    ))}
                  </select>
                </label>
                <small>{l.once}</small>
                <button
                  type="button"
                  className={buttons.primary}
                  disabled={!chosen}
                  onClick={() => {
                    if (chosen)
                      void submit({
                        ...base(),
                        kind: "MAKEUP",
                        deliveryId: chosen.id,
                        quantity: chosen.amount,
                      });
                  }}
                >
                  {l.apply}
                </button>
              </>
            )}
          </fieldset>
          {notice}
        </>
      )}
    </div>
  );
}
export function Partners(
  props: PartnerProps & { history: (card: Card) => void },
) {
  const { language, tenantId, role } = props;
  const l = partnerLabels[language],
    f = invoiceLabels[language];
  const initial = {
    tenantId,
    viewRole: role,
    search: "",
    page: 0,
    openOnly: false,
  };
  const [query, find] = useState<typeof initial & { partnerId?: string }>(
    initial,
  );
  const [term, type] = useState(""),
    [editor, edit] = useState(false),
    [saved, confirm] = useState(false);
  const { data, pending, reload } = useDirectory(query, language);
  const card = query.partnerId ? data?.cards[0] : undefined;
  const detail = !!query.partnerId;
  function go(next: typeof query, success = false) {
    confirm(success);
    edit(false);
    find(next);
  }
  function show(id: string, success = false) {
    go({ ...initial, partnerId: id }, success);
  }
  if (editor)
    return (
      <PartnerEditor
        {...props}
        card={card}
        reset={() => {
          edit(false);
          reload();
        }}
        onSave={(r) => show(r.id, true)}
        onClose={() => edit(false)}
      />
    );
  return (
    <section data-partners="" aria-label={l.directory} className={css.stack}>
      <div className={css.item}>
        <h3>{card?.name ?? l.directory}</h3>
        {role === "DIR" && (!detail || card) && (
          <button
            className={buttons.primary}
            type="button"
            onClick={() => edit(true)}
          >
            {detail ? l.edit : l.newPartner}
          </button>
        )}
      </div>
      {role === "WH" && <small>{l.scope}</small>}
      {saved && <p role="status">{l.saved}</p>}
      {!detail ? (
        <form
          className={css.bar}
          onSubmit={(e) => {
            e.preventDefault();
            go({ ...query, search: term.trim(), page: 0 });
          }}
        >
          <label>
            {l.search}
            <input
              type="search"
              name="search"
              maxLength={160}
              value={term}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button type="submit">{f.show}</button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => go({ ...initial, search: term.trim() })}
        >
          {l.back}
        </button>
      )}
      {!detail && (
        <label className={css.toggle}>
          <input
            type="checkbox"
            checked={query.openOnly}
            onChange={(e) =>
              go({ ...query, openOnly: e.target.checked, page: 0 })
            }
          />
          {l.openOnly}
        </label>
      )}
      {pending}
      {data && !detail && !data.cards.length && <p role="status">{l.empty}</p>}
      {data &&
        !detail &&
        data.cards.map((c) => (
          <div key={c.id} className={css.panel} data-partner-card={c.id}>
            <div className={css.item}>
              <strong>{c.name}</strong>
              <button
                data-open-partner=""
                type="button"
                onClick={() => show(c.id)}
              >
                {l.open}
              </button>
            </div>
            {(c.contact || c.phone || c.registration) && (
              <span>
                {[c.contact, c.phone, c.registration]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
            <small>
              {l.total} · {c.documents} / {l.materials} · {c.materials.length}
            </small>
            {c.open > 0 && (
              <strong className={css.delta}>
                {l.pending} · {c.open}
                {c.overdue ? " · " + l.overdue + " · " + c.overdue : ""}
              </strong>
            )}
          </div>
        ))}
      {card && data && (
        <>
          <div className={css.panel} data-partner-overview="">
            <Facts card={card} language={language} />
            {!!card.materials.length && (
              <details>
                <summary>
                  {l.materials} · {card.materials.length}
                </summary>
                <ul>
                  {card.materials.map((m) => (
                    <li key={m.id}>
                      {m.name} · {m.unit}
                      {!m.active ? " · " + l.archived : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <strong>{l.metrics}</strong>
            <Measures card={card} language={language} />
            <small>{l.explained}</small>
            <button type="button" onClick={() => props.history(card)}>
              {l.history}
            </button>
          </div>
          <h3>{l.differences}</h3>
          {data.differences.length ? (
            data.differences.map((x) => (
              <Issue
                key={x.externalId + x.materialId + x.version}
                {...props}
                line={x}
                today={data.today}
                refresh={(v) => {
                  confirm(v);
                  reload();
                }}
              />
            ))
          ) : (
            <p role="status">{l.clear}</p>
          )}
        </>
      )}
      {data && (
        <Pager
          page={query.page}
          more={data.more}
          go={(page) => go({ ...query, page })}
          language={language}
        />
      )}
    </section>
  );
}
