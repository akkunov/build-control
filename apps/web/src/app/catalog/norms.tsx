"use client";
import { resetVerification } from "./verification";
import { displayDate } from "../date-field";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { access } from "../login/auth-request";
import { Button } from "@build-control/ui";
import s from "./norms.module.css";
const ru = {
  basis: "Основание проверки (документ или расчёт специалиста)",
  verified: "Специалист проверил норму, единицы и учёт потерь",
  expand: "Развернуть",
  collapse: "Свернуть карточку",
  title: "Нормы и потребность",
  work: "Работа по плану",
  empty: "Нет утверждённых работ с положительным объёмом",
  level: "Уровень нормы",
  BASE: "Базовая",
  PROJECT: "Объектовая",
  LINE: "Индивидуальная",
  rate: "Норма на единицу работы",
  loss: "Потери уже включены",
  extra: "Запас, %",
  approve: "Утвердить норму",
  calc: "Рассчитать потребность",
  manual: "Сохранить вручную",
  amount: "Количество",
  reason: "Основание",
  history: "История расчётов",
  versions: "История нормы",
  priority: "Приоритет нормы",
  current: "Действует",
  per: "На",
  version: "Версия",
  explain:
    "Норма задания приоритетнее объектовой и базовой. Предыдущие расчёты сохраняют свою версию.",
  none: "Нет утверждённой нормы",
  plan: "Объём по плану",
  note: "Расчёт не меняет остатки на складе.",
  error: "Не удалось обновить данные. Повторите попытку.",
  invalid: "Проверьте количество, точность и основание.",
  conflict: "Данные изменились. Проверьте актуальную версию.",
  busy: "Загрузка…",
  retry: "Повторить",
  saved: "Запись сохранена",
  denied: "Доступ закрыт. Проверьте сессию.",
  new: "Новая версия",
  revision: "Версия плана",
};
const ky: Record<keyof typeof ru, string> = {
  basis: "Текшерүүнүн негизи (документ же адистин эсеби)",
  verified:
    "Адис ченемди, бирдиктерди жана жоготууларды эсепке алууну текшерди",
  expand: "Кеңейтүү",
  collapse: "Карточканы жыйноо",
  title: "Ченемдер жана керектөө",
  work: "Пландагы иш",
  empty: "Көлөмү нөлдөн жогору бекитилген иш жок",
  level: "Ченемдин деңгээли",
  BASE: "Базалык",
  PROJECT: "Объекттик",
  LINE: "Жеке",
  rate: "Иштин бирдигине ченем",
  loss: "Жоготуулар эске алынган",
  extra: "Запас, %",
  approve: "Ченемди бекитүү",
  calc: "Керектөөнү эсептөө",
  manual: "Кол менен сактоо",
  amount: "Саны",
  reason: "Негиздеме",
  history: "Эсептөө тарыхы",
  versions: "Ченемдин тарыхы",
  priority: "Ченемдин артыкчылыгы",
  current: "Колдонулат",
  per: "Көлөм",
  version: "Версия",
  explain:
    "Тапшырманын ченеми объекттик жана базалык ченемдерден жогору турат. Мурунку эсептөөлөр өз версиясын сактайт.",
  none: "Бекитилген ченем жок",
  plan: "Пландагы көлөм",
  note: "Эсептөө кампадагы калдыкты өзгөртпөйт.",
  error: "Маалымат жаңыртылган жок. Кайра аракет кылыңыз.",
  invalid: "Санын, тактыгын жана негиздемесин текшериңиз.",
  conflict: "Маалымат өзгөрдү. Учурдагы версияны текшериңиз.",
  busy: "Жүктөлүүдө…",
  retry: "Кайталоо",
  saved: "Жазуу сакталды",
  denied: "Кирүү жабык. Сеансты текшериңиз.",
  new: "Жаңы версия",
  revision: "Пландын версиясы",
};
type Command = Parameters<typeof access.writeNorms>[0];
type Data = Extract<
  Awaited<ReturnType<typeof access.queryNorms>>,
  { ok: true }
>["data"];
const levels = ["BASE", "PROJECT", "LINE"] as const;
const fmt = (n: string) => n.replace(".", ",");
export function Norms({
  tenantId,
  materialId,
  language,
  symbol,
  active,
}: {
  tenantId: string;
  materialId: string;
  language: "ru" | "ky";
  symbol: string;
  active: boolean;
}) {
  const l = language === "ky" ? ky : ru;
  const [wide, setWide] = useState(false);
  const [page, set] = useState<Data>(),
    [selection, choose] = useState(""),
    [level, scope] = useState<(typeof levels)[number]>("BASE"),
    [loss, include] = useState(false),
    [busy, wait] = useState(false),
    [message, show] = useState<keyof typeof ru>(),
    [retry, remember] = useState<Command>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function load(cmd?: Command) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    wait(true);
    show(undefined);
    let pending = cmd;
    try {
      let notice: keyof typeof ru | undefined;
      if (cmd) {
        const r = await access.writeNorms(cmd, signal);
        if (signal.aborted) return;
        if (!r.ok && r.status >= 500) throw Error();
        pending = undefined;
        remember(undefined);
        if (!r.ok && r.status !== 409) {
          if (r.status === 403 || r.status === 401) {
            set(undefined);
            show("denied");
          } else show("invalid");
          return;
        }
        notice = r.ok ? "saved" : "conflict";
      }
      const result = await access.queryNorms({ tenantId, materialId }, signal);
      if (signal.aborted) return;
      if (!result.ok) {
        set(undefined);
        show(
          result.status === 401 || result.status === 403 ? "denied" : "error",
        );
        return;
      }
      set(result.data);
      show(notice);
    } catch {
      if (!signal.aborted) {
        remember(pending);
        show("error");
        set(undefined);
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  const keyOf = (x: Data["lines"][number]) => x.projectId + "/" + x.lineId;
  const line =
    page?.lines.find((x) => keyOf(x) === selection) ?? page?.lines[0];
  const norm = page?.revisions.find((n) => n.id === line?.normId);
  const previous = page?.revisions.find(
    (n) =>
      n.level === level &&
      n.workId === line?.workId &&
      (!n.projectId || n.projectId === line?.projectId) &&
      (!n.lineId || n.lineId === line?.lineId),
  );
  function submit(e: FormEvent<HTMLFormElement>, approve: boolean) {
    e.preventDefault();
    if (!page || !line || busy) return;
    const data = new FormData(e.currentTarget);
    const value = (k: string) => String(data.get(k) ?? "").trim();
    const decimal = (k: string) => value(k).replace(",", ".");
    const numberPattern = /^(0|[1-9]\d*)(\.\d+)?$/;
    const valid = (k: string, zero = false) =>
      decimal(k).length <= 128 &&
      numberPattern.test(decimal(k)) &&
      (zero || /[1-9]/.test(decimal(k)));
    if (
      approve
        ? !data.has("verified") ||
          !value("basis") ||
          !valid("rate") ||
          (!loss && !valid("reserve", true))
        : !norm && (!valid("quantity") || !value("reason"))
    ) {
      show("invalid");
      return;
    }
    const base = {
      tenantId,
      materialId,
      commandKey: crypto.randomUUID(),
      lineId: line.lineId,
      projectId: line.projectId,
      planRevision: line.planRevision,
    };
    void load(
      approve
        ? {
            ...base,
            kind: "APPROVE",
            verified: true,
            basis: value("basis"),
            materialVersion: page.materialVersion,
            workVersion: line.workVersion,
            expectedVersion: previous?.revision ?? 0,
            rate: decimal("rate"),
            reserve: loss ? "0" : decimal("reserve"),
            level,
            includesLoss: loss,
          }
        : norm
          ? { ...base, kind: "CALCULATE", normId: norm.id }
          : {
              ...base,
              kind: "MANUAL",
              workVersion: line.workVersion,
              materialVersion: page.materialVersion,
              quantity: decimal("quantity"),
              reason: value("reason"),
            },
    );
  }
  function describe(n: Data["revisions"][number]) {
    return (
      l[n.level] +
      " №" +
      n.revision +
      " · " +
      fmt(n.rate) +
      " " +
      symbol +
      " · " +
      (n.includesLoss ? l.loss : "+" + fmt(n.reserve) + "%")
    );
  }
  return (
    <details
      className={s.panel}
      data-wide={wide}
      onToggle={(e) => {
        if (e.currentTarget.open && !page && !busy && !retry) void load();
      }}
    >
      <summary>{l.title}</summary>
      <button
        type="button"
        aria-pressed={wide}
        onClick={(e) => {
          const el = e.currentTarget;
          setWide(!wide);
          requestAnimationFrame(() => el.scrollIntoView({ block: "center" }));
        }}
      >
        {wide ? l.collapse : l.expand}
      </button>
      <div role="status">{busy ? l.busy : message ? l[message] : ""}</div>
      {message === "error" && (
        <button disabled={busy} onClick={() => void load(retry)}>
          {l.retry}
        </button>
      )}
      {page && (
        <>
          {active &&
            (line ? (
              <fieldset disabled={busy}>
                <label>
                  {l.work}
                  <select
                    value={keyOf(line)}
                    onChange={(e) => {
                      choose(e.target.value);
                      show(undefined);
                      include(false);
                    }}
                  >
                    {page.lines.map((x) => (
                      <option key={keyOf(x)} value={keyOf(x)}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  {line.label}
                  <br />
                  {l.plan} · {fmt(line.volume)} · {l.revision}{" "}
                  {line.planRevision}
                </small>
                {norm && line.estimate ? (
                  <>
                    <div className={s.metrics}>
                      <div>
                        <small>
                          {l.per} 1 {line.workUnit}
                        </small>
                        <b>
                          {fmt(norm.rate)} {symbol}
                        </b>
                      </div>
                      <div>
                        <small>
                          {l.per} {fmt(line.volume)} {line.workUnit}
                        </small>
                        <b>
                          {fmt(line.estimate)} {symbol}
                        </b>
                      </div>
                      <div>
                        <small>{l.version}</small>
                        <b>{norm.revision}</b>
                      </div>
                    </div>
                    <section className={s.priority}>
                      <h3>{l.priority}</h3>
                      {(["LINE", "PROJECT", "BASE"] as const).map((k) => {
                        const match = page.revisions.find(
                          (n) =>
                            n.level === k &&
                            n.workId === line.workId &&
                            (!n.projectId || n.projectId === line.projectId) &&
                            (!n.lineId || n.lineId === line.lineId),
                        );
                        return (
                          <div key={k} data-current={match?.id === norm.id}>
                            <span>
                              {l[k]}
                              {match?.id === norm.id && (
                                <small>{l.current}</small>
                              )}
                            </span>
                            <b>{match ? fmt(match.rate) : "—"}</b>
                          </div>
                        );
                      })}
                    </section>
                    <small>{l.explain}</small>
                  </>
                ) : null}
                <strong>{norm ? describe(norm) : l.none}</strong>
                <form
                  key={keyOf(line) + (norm?.id ?? String(page.history.length))}
                  onSubmit={(e) => submit(e, false)}
                >
                  {!norm && (
                    <>
                      <label>
                        {l.amount}, {symbol}
                        <input required name="quantity" inputMode="decimal" />
                      </label>
                      <label>
                        {l.reason}
                        <input name="reason" required maxLength={500} />
                      </label>
                    </>
                  )}
                  <Button type="submit">{norm ? l.calc : l.manual}</Button>
                </form>
                <small>{l.note}</small>
                <details>
                  <summary>{l.new}</summary>
                  <form
                    key={[
                      keyOf(line),
                      level,
                      previous?.revision,
                      page.materialVersion,
                      line.workVersion,
                      line.planRevision,
                    ].join("/")}
                    onChange={resetVerification}
                    onSubmit={(e) => submit(e, true)}
                  >
                    <label>
                      {l.level}
                      <select
                        value={level}
                        onChange={(e) => {
                          scope(
                            levels.find((v) => v === e.target.value) ?? "BASE",
                          );
                          include(false);
                        }}
                      >
                        {levels.map((k) => (
                          <option key={k} value={k}>
                            {l[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {previous && <small>{describe(previous)}</small>}
                    <label>
                      {l.rate}, {symbol}
                      <input required inputMode="decimal" name="rate" />
                    </label>
                    <label className={s.loss}>
                      <input
                        type="checkbox"
                        checked={loss}
                        onChange={(e) => include(e.target.checked)}
                      />
                      {l.loss}
                    </label>
                    {!loss && (
                      <label>
                        {l.extra}
                        <input
                          required
                          inputMode="decimal"
                          name="reserve"
                          defaultValue="0"
                        />
                      </label>
                    )}
                    <label>
                      {l.basis}
                      <input name="basis" maxLength={500} required />
                    </label>
                    <label className={s.loss}>
                      <input name="verified" required type="checkbox" />
                      {l.verified}
                    </label>
                    <Button type="submit">{l.approve}</Button>
                  </form>
                </details>
              </fieldset>
            ) : (
              <p>{l.empty}</p>
            ))}
          {page.history.length > 0 && (
            <details>
              <summary>
                {l.history} ({page.history.length})
              </summary>
              {page.history.map((h) => {
                const n = page.revisions.find((x) => x.id === h.normId);
                return (
                  <article key={h.id}>
                    <strong>
                      {fmt(h.quantity)} {symbol}
                    </strong>
                    <small>
                      {h.label} · {l.revision} {h.planRevision} ·{" "}
                      {fmt(h.volume)}
                    </small>
                    {n ? describe(n) : h.reason}
                  </article>
                );
              })}
            </details>
          )}
          {page.revisions.length > 0 && (
            <details>
              <summary>
                {l.versions} ({page.revisions.length})
              </summary>
              {page.revisions.map((n) => (
                <article key={n.id}>
                  {n.label}
                  <small>
                    {displayDate(n.date)} · {describe(n)}
                    {n.basis && <> · {n.basis}</>}
                  </small>
                </article>
              ))}
            </details>
          )}
        </>
      )}
    </details>
  );
}
