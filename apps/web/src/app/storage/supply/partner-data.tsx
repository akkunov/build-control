import { useState, useEffect, useRef, useMemo } from "react";
import { access, AuthInterruption } from "../../login/auth-request";
import { invoiceLabels } from "./invoice-labels";
import { partnerLabels } from "./partner-labels";
import css from "./partners.module.css";

export type PartnerProps = {
  tenantId: string;
  language: "ru" | "ky";
  role: "DIR" | "WH";
};
type Query = Parameters<typeof access.querySuppliers>[0];
type Page = Extract<
  Awaited<ReturnType<typeof access.querySuppliers>>,
  { ok: true }
>["data"];
export type Card = Page["cards"][number];
export type Discrepancy = Page["differences"][number];
type Command = Parameters<typeof access.writeSupplier>[0];
export type Result = Extract<
  Awaited<ReturnType<typeof access.writeSupplier>>,
  { ok: true }
>["data"];
type Lang = PartnerProps["language"];
export const fields = [
  "legalName",
  "registration",
  "address",
  "contact",
  "phone",
  "email",
] as const;
export function Facts({
  card,
  language,
}: {
  card: Pick<Card, (typeof fields)[number]>;
  language: Lang;
}) {
  const present = fields.filter((f) => card[f]);
  if (!present.length) return null;
  return (
    <dl className={css.facts} data-partner-facts="">
      {present.map((f) => (
        <div key={f}>
          <dt>{partnerLabels[language][f]}</dt>
          <dd>{card[f]}</dd>
        </div>
      ))}
    </dl>
  );
}
export function interrupt(e: unknown) {
  if (e instanceof AuthInterruption && ["expired", "denied"].includes(e.state))
    location.reload();
}
export function checkStatus(status: number) {
  if ([401, 403, 404].includes(status)) location.reload();
}
export function useDirectory(params: Query, language: Lang) {
  const [retry, update] = useState(0);
  const [state, show] = useState<{
    params: Query;
    data?: Page;
    error?: string;
    retry: number;
  }>();
  useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;
    void (async () => {
      try {
        const result = await access.querySuppliers(params, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          checkStatus(result.status);
          throw Error();
        }
        show({ params, data: result.data, retry });
      } catch (e) {
        if (signal.aborted) return;
        interrupt(e);
        show({
          params,
          error: navigator.onLine
            ? partnerLabels[language].failed
            : invoiceLabels[language].offline,
          retry,
        });
      }
    })();
    return () => ctrl.abort();
  }, [params, retry, language]);
  const data =
    state?.params === params && state.retry === retry ? state : undefined;
  const pending = data?.data ? null : data?.error ? (
    <p role="alert">
      {data.error}{" "}
      <button type="button" onClick={() => update((i) => i + 1)}>
        {invoiceLabels[language].retry}
      </button>
    </p>
  ) : (
    <p role="status">{invoiceLabels[language].loading}</p>
  );
  return { data: data?.data, pending, reload: () => update((i) => i + 1) };
}
export function useSave(
  language: Lang,
  done: (r: Result) => void,
  reset: () => void,
) {
  const l = partnerLabels[language],
    f = invoiceLabels[language];
  const task = useRef<AbortController | null>(null);
  const [busy, wait] = useState(false),
    [retry, repeat] = useState<Command>(),
    [error, warn] = useState("");
  useEffect(() => () => task.current?.abort(), []);
  async function submit(cmd: Command) {
    if (task.current) return;
    if (!navigator.onLine) {
      warn(f.offline);
      return;
    }
    const ctrl = new AbortController();
    task.current = ctrl;
    const { signal } = ctrl;
    wait(true);
    warn("");
    try {
      const res = await access.writeSupplier(cmd, signal);
      if (signal.aborted) return;
      if (!res.ok) {
        checkStatus(res.status);
        if (res.status >= 500) throw Error();
        repeat(undefined);
        warn(res.status === 409 ? l.conflict : l.invalid);
        return;
      }
      repeat(undefined);
      done(res.data);
    } catch (e) {
      if (signal.aborted) return;
      interrupt(e);
      repeat(cmd);
      warn(l.unknown);
    } finally {
      task.current = null;
      if (!signal.aborted) wait(false);
    }
  }
  const notice = busy ? (
    <p role="status">{f.sending}</p>
  ) : error ? (
    <div role="alert">
      {error}{" "}
      {retry ? (
        <button type="button" onClick={() => void submit(retry)}>
          {f.retry}
        </button>
      ) : error === l.conflict ? (
        <button type="button" onClick={reset}>
          {l.reload}
        </button>
      ) : null}
    </div>
  ) : null;
  return { submit, locked: busy || !!retry, notice };
}

export function Pager({
  language,
  page,
  more,
  go,
}: {
  language: Lang;
  page: number;
  more: boolean;
  go: (page: number) => void;
}) {
  const f = invoiceLabels[language];
  return page || more ? (
    <div className={css.bar}>
      <button type="button" disabled={!page} onClick={() => go(page - 1)}>
        {f.prev}
      </button>
      <span>
        {f.page} {page + 1}
      </span>
      <button type="button" disabled={!more} onClick={() => go(page + 1)}>
        {f.next}
      </button>
    </div>
  ) : null;
}
export function PartnerPicker({
  tenantId,
  language,
  ids,
  selected,
  typed,
  choose,
}: {
  tenantId: string;
  language: Lang;
  ids: string;
  selected: Card | undefined;
  typed: boolean;
  choose: (card: Card | undefined, automatic: boolean) => void;
}) {
  const l = partnerLabels[language],
    f = invoiceLabels[language];
  const [expanded, toggle] = useState(false),
    [term, type] = useState(""),
    [search, find] = useState(""),
    [page, go] = useState(0);
  const [automatic, setAutomatic] = useState(false);
  const params = useMemo<Query>(
    () => ({
      tenantId,
      viewRole: "WH",
      search,
      page,
      ...(!expanded && ids ? { materialIds: ids.split(",") } : {}),
    }),
    [tenantId, search, page, ids, expanded],
  );
  const { pending, data } = useDirectory(params, language);
  useEffect(() => {
    if (
      !typed &&
      !selected &&
      ids &&
      !expanded &&
      !search &&
      !page &&
      data &&
      !data.more &&
      data.cards.length === 1 &&
      data.cards[0]
    ) {
      setAutomatic(true);
      choose(data.cards[0], true);
    }
  }, [data, ids, expanded, selected, typed, search, page, choose]);
  function select(c: Card | undefined) {
    setAutomatic(false);
    choose(c, false);
    toggle(!c);
    type("");
    find("");
    go(0);
  }
  function lookup() {
    find(term.trim());
    go(0);
  }
  if (selected)
    return (
      <div className={css.panel} data-selected-partner="">
        {automatic && <small role="status">{l.autofill}</small>}
        <strong>{selected.name}</strong>
        <Facts card={selected} language={language} />
        <button type="button" onClick={() => select(undefined)}>
          {l.replace}
        </button>
      </div>
    );
  return (
    <div className={css.picker} data-partner-picker="">
      <button
        type="button"
        onClick={() => {
          toggle(!expanded);
          find("");
          type("");
          go(0);
        }}
      >
        {expanded ? l.closePicker : l.fromList}
      </button>
      {expanded && (
        <div className={css.bar}>
          <label>
            {l.search}
            <input
              type="search"
              maxLength={160}
              value={term}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  lookup();
                }
              }}
            />
          </label>
          <button type="button" onClick={lookup}>
            {f.show}
          </button>
        </div>
      )}
      {(expanded || !!ids) && pending}
      {data && (expanded || !!ids) && (
        <>
          {!expanded && !!data.cards.length && <small>{l.linked}</small>}
          {expanded && !data.cards.length && <span>{l.empty}</span>}
          {data.cards.map((c) => (
            <button type="button" key={c.id} onClick={() => select(c)}>
              {c.name}
              {c.registration ? " · " + c.registration : ""}
            </button>
          ))}
          <Pager page={page} more={data.more} go={go} language={language} />
        </>
      )}
    </div>
  );
}
