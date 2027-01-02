import { useEffect, useState } from "react";
import { access, AuthInterruption } from "../../login/auth-request";
import { fulfillmentLabels } from "../../projects/fulfillment-labels";
import { FileEvidence } from "../transfers/evidence";
import { Partners } from "./partners";
import { Facts } from "./partner-data";
import { partnerLabels } from "./partner-labels";
import { InvoiceEditor } from "./invoice-editor";
import { invoiceLabels } from "./invoice-labels";
import { difference } from "./invoice-line";
import { amount, type Supply } from "./use-supply";
import css from "./invoices.module.css";

type Language = "ru" | "ky";
type Page = Extract<
  Awaited<ReturnType<typeof access.queryInvoices>>,
  { ok: true }
>["data"];
type Receipt = Page["invoices"][number];
type Props = { tenantId: string; language: Language } & (
  { role: "DIR" } | { role: "WH"; d: Supply; done: (notice?: string) => void }
);
export function Invoices(props: Props) {
  const { tenantId, language, role } = props,
    l = invoiceLabels[language];
  const [create, setCreate] = useState(false);
  const [directory, browse] = useState(false);
  const [query, search] = useState<{
    supplier: string;
    page: number;
    partnerId?: string;
  }>();
  const [term, type] = useState("");
  const [results, set] = useState<Page>();
  const [error, display] = useState("");
  function go(supplier: string, page = 0, partnerId?: string) {
    browse(false);
    set(undefined);
    display("");
    type(supplier);
    search({ supplier, page, ...(partnerId ? { partnerId } : {}) });
  }
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController(),
      { signal } = controller;
    async function run(next: { supplier: string; page: number }) {
      try {
        const r = await access.queryInvoices(
          { tenantId, viewRole: role, ...next },
          signal,
        );
        if (signal.aborted) return;
        if (!r.ok) {
          if ([401, 403, 404].includes(r.status)) return location.reload();
          throw Error();
        }
        set(r.data);
      } catch (e) {
        if (signal.aborted) return;
        if (
          e instanceof AuthInterruption &&
          ["expired", "denied"].includes(e.state)
        )
          return location.reload();
        display(navigator.onLine ? l.error : l.offline);
      }
    }
    void run(query);
    return () => controller.abort();
  }, [query, tenantId, role, language, l]);
  return (
    <div className={css.wrap} data-invoices="">
      <div className={css.actions}>
        {role === "WH" && (
          <button
            type="button"
            className={css.primary}
            onClick={() => setCreate(true)}
          >
            {l.create}
          </button>
        )}
        <button
          type="button"
          aria-expanded={!!query}
          onClick={() => (query ? search(undefined) : go(""))}
        >
          {l.history}
        </button>
        <button
          type="button"
          data-partners-toggle=""
          aria-pressed={directory}
          onClick={() => {
            search(undefined);
            browse(!directory);
          }}
        >
          {partnerLabels[language].directory}
        </button>
      </div>
      {directory && (
        <Partners
          tenantId={tenantId}
          language={language}
          role={role}
          history={(c) => go(c.name, 0, c.id)}
        />
      )}
      {role === "WH" && create && (
        <InvoiceEditor
          language={language}
          d={props.d}
          done={props.done}
          close={() => setCreate(false)}
        />
      )}
      {query && (
        <section
          aria-label={l.history}
          data-invoice-history=""
          className={css.stack}
        >
          <form
            className={css.search}
            onSubmit={(e) => {
              e.preventDefault();
              go(term.trim());
            }}
          >
            <label>
              {l.search}
              <input
                type="search"
                name="supplier"
                maxLength={160}
                value={term}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <button type="submit">{l.show}</button>
            {query.supplier && (
              <button type="button" onClick={() => go("")}>
                {l.all}
              </button>
            )}
          </form>
          {error ? (
            <div role="alert">
              {error}{" "}
              <button
                type="button"
                onClick={() => go(query.supplier, query.page, query.partnerId)}
              >
                {l.retry}
              </button>
            </div>
          ) : !results ? (
            <p role="status">{l.loading}</p>
          ) : (
            <>
              {!results.invoices.length && <p role="status">{l.empty}</p>}
              {results.invoices.map((invoice) => (
                <InvoiceCard
                  key={invoice.id}
                  invoice={invoice}
                  language={language}
                  tenantId={tenantId}
                  select={go}
                />
              ))}
              {(query.page > 0 || results.more) && (
                <div className={css.actions}>
                  <button
                    type="button"
                    disabled={!query.page}
                    onClick={() =>
                      go(query.supplier, query.page - 1, query.partnerId)
                    }
                  >
                    {l.prev}
                  </button>
                  <span>
                    {l.page} {query.page + 1}
                  </span>
                  <button
                    type="button"
                    disabled={!results.more}
                    onClick={() =>
                      go(query.supplier, query.page + 1, query.partnerId)
                    }
                  >
                    {l.next}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
function InvoiceCard({
  invoice,
  tenantId,
  language,
  select,
}: {
  invoice: Receipt;
  tenantId: string;
  language: Language;
  select: (name: string) => void;
}) {
  const [files, show] = useState(invoice.attachments),
    l = invoiceLabels[language],
    f = fulfillmentLabels[language];
  const posted = new Intl.DateTimeFormat(language + "-KG", {
    timeZone: "Asia/Bishkek",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(invoice.postedAt));
  const discrepancies = invoice.lines.filter(
    (x) =>
      x.declared !== null && !!difference(x.declared, x.received, l, x.symbol),
  ).length;
  return (
    <details className={css.card} data-invoice-record="">
      <summary>
        <strong>
          {invoice.supplier} · {invoice.document}
        </strong>
        <small>
          {posted} · {invoice.warehouse} · {invoice.location}
        </small>
        <small>
          {l.positions} · {invoice.lines.length}
          {!!discrepancies && (
            <span className={css.delta}>
              {" "}
              · {l.difference} · {discrepancies}
            </span>
          )}
        </small>
      </summary>
      <div className={css.stack}>
        <button type="button" onClick={() => select(invoice.supplier)}>
          {l.supplier} · {invoice.supplier}
        </button>
        <span>
          {l.reason} · {invoice.reason}
        </span>
        {invoice.profile && (
          <details data-snapshot="">
            <summary>{partnerLabels[language].snapshot}</summary>
            <Facts card={invoice.profile} language={language} />
          </details>
        )}
        {invoice.lines.map((row) => {
          const q = (v: string) => amount(v, row.symbol);
          const diff =
            row.declared === null
              ? ""
              : difference(row.declared, row.received, l, row.symbol);
          return (
            <div
              className={css.detail}
              key={row.materialId}
              data-invoice-item=""
            >
              <strong>{row.name}</strong>
              {row.revision !== null && (
                <small>
                  {row.project ?? f.allSites} · {f.version} {row.revision}
                </small>
              )}
              <dl className={css.pair}>
                <div>
                  <dt>{l.declared}</dt>
                  <dd>{row.declared === null ? l.missing : q(row.declared)}</dd>
                </div>
                <div>
                  <dt>{l.actual}</dt>
                  <dd>{q(row.received)}</dd>
                </div>
                {row.corrected !== "0" && (
                  <>
                    <div>
                      <dt>{l.corrected}</dt>
                      <dd>{q(row.corrected)}</dd>
                    </div>
                    <div>
                      <dt>{l.recorded}</dt>
                      <dd>{q(row.net)}</dd>
                    </div>
                  </>
                )}
              </dl>
              {diff && <strong className={css.delta}>{diff}</strong>}
              {row.note && (
                <span>
                  {diff ? l.note : l.remark} · {row.note}
                </span>
              )}
              {!!row.numbers.length && (
                <small>
                  {l.numbers} · {row.numbers.join(", ")}
                </small>
              )}
            </div>
          );
        })}
        <FileEvidence
          language={language}
          tenantId={tenantId}
          kind="invoice"
          offline={l.offline}
          title={l.files}
          saved={l.attached}
          record={invoice}
          files={files}
          onSaved={show}
        />
      </div>
    </details>
  );
}
