import { useEffect, useRef, useState } from "react";
import { access, AuthInterruption } from "../login/auth-request";
import s from "./projects.module.css";
import w from "./work-library.module.css";

const ru = {
  title: "Готовые виды работ",
  back: "К плану работ",
  about:
    "Добавьте вид работ в справочник компании. Объём и срок вы зададите отдельно в плане.",
  search: "Название или код",
  category: "Раздел",
  all: "Все разделы",
  find: "Найти",
  reset: "Сбросить",
  found: "Найдено",
  of: "из",
  empty: "Совпадений нет. Измените запрос или раздел.",
  prev: "Предыдущая страница",
  next: "Следующая страница",
  page: "Страница",
  loading: "Загружаем виды работ…",
  retry: "Повторить",
  refresh: "Обновить список",
  loadError: "Не удалось загрузить справочник. Проверьте подключение.",
  conflict: "Сведения изменились. Обновите список и проверьте запись ещё раз.",
  unknown:
    "Сервер не подтвердил добавление. Проверьте подключение и повторите запрос с тем же кодом.",
  saving: "Сохраняем…",
  confirm: "Добавить в справочник компании",
  cancel: "Отмена",
  newUnit: "Добавится единица",
  unit: "Единица компании",
  scale: "Знаков после запятой",
  version: "Версия",
  AVAILABLE: "Выбрать",
  EXISTS: "Код уже есть",
  INACTIVE: "Вид работ неактивен",
  CONFLICT: "Название занято",
  UNIT_CONFLICT: "Проверьте единицы компании",
};
const ky: typeof ru = {
  title: "Даяр иш түрлөрү",
  back: "Иш планына кайтуу",
  about:
    "Иштин түрүн компаниянын маалымдамасына кошуңуз. Көлөмүн жана мөөнөтүн планда өзүнчө көрсөтөсүз.",
  search: "Аталышы же коду",
  category: "Бөлүм",
  all: "Бардык бөлүмдөр",
  find: "Издөө",
  reset: "Тазалоо",
  found: "Табылды",
  of: "жалпы",
  empty: "Эч нерсе табылган жок. Издеген сөздү же бөлүмдү өзгөртүңүз.",
  prev: "Мурунку барак",
  next: "Кийинки барак",
  page: "Барак",
  loading: "Иш түрлөрү жүктөлүүдө…",
  retry: "Кайталоо",
  refresh: "Тизмени жаңылоо",
  loadError: "Маалымдама жүктөлгөн жок. Байланышты текшериңиз.",
  conflict: "Маалымат өзгөрдү. Тизмени жаңылап, жазууну кайра текшериңиз.",
  unknown:
    "Сервер кошулганын ырастаган жок. Байланышты текшерип, ошол эле код менен кайталаңыз.",
  saving: "Сакталууда…",
  confirm: "Компаниянын маалымдамасына кошуу",
  cancel: "Жокко чыгаруу",
  newUnit: "Кошулуучу бирдик",
  unit: "Компаниянын бирдиги",
  scale: "Үтүрдөн кийинки орундар",
  version: "Нуска",
  AVAILABLE: "Тандоо",
  EXISTS: "Код бар",
  INACTIVE: "Иштин түрү жигерсиз",
  CONFLICT: "Аталыш колдонулууда",
  UNIT_CONFLICT: "Компаниянын бирдиктерин текшериңиз",
};
type Page = Extract<
  Awaited<ReturnType<typeof access.queryWorkLibrary>>,
  { ok: true }
>["data"];
type Item = Page["items"][number];
type Selection = {
  item: Item;
  command: Extract<
    Parameters<typeof access.writePlan>[0],
    { kind: "ADOPT_WORK" }
  >;
};
type Filter = { search: string; category: string; history: string[] };
const initial: Filter = { search: "", category: "", history: [] };
function denied(e: unknown) {
  return (
    e instanceof AuthInterruption &&
    (e.state === "denied" || e.state === "expired")
  );
}

export function WorkLibrary({
  tenantId,
  projectId,
  language,
  onSaved,
  onBack,
  onDenied,
  lock,
}: {
  tenantId: string;
  projectId: string;
  language: "ru" | "ky";
  onSaved: (code: string) => void;
  onBack: () => void;
  onDenied: () => void;
  lock: (busy: boolean) => void;
}) {
  const l = language === "ru" ? ru : ky;
  const [filter, setFilter] = useState(initial);
  const [page, setPage] = useState<Page>();
  const [selection, select] = useState<Selection>();
  const [issue, report] = useState<"loadError" | "conflict" | "unknown">();
  const [busy, setBusy] = useState(false);
  const current = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    current.current = ac;
    void access
      .queryWorkLibrary(
        {
          tenantId,
          projectId,
          language,
          category: filter.category || undefined,
          search: filter.search,
          after: filter.history.at(-1),
        },
        ac.signal,
      )
      .then((result) => {
        if (ac.signal.aborted) return;
        if (result.ok) setPage(result.data);
        else if ([401, 403, 404].includes(result.status)) onDenied();
        else report("loadError");
      })
      .catch((error: unknown) => {
        if (!ac.signal.aborted) {
          if (denied(error)) onDenied();
          else report("loadError");
        }
      });
    return () => {
      ac.abort();
      current.current?.abort();
    };
  }, [filter, tenantId, projectId, language, onDenied]);

  useEffect(() => {
    title.current?.focus();
  }, [filter, selection]);
  function load(next: Filter) {
    report(undefined);
    setPage(undefined);
    select(undefined);
    setFilter({ ...next });
  }
  async function save(pending: Selection) {
    if (busy) return;
    const ac = new AbortController();
    current.current = ac;
    setBusy(true);
    lock(true);
    report(undefined);
    try {
      const result = await access.writePlan(pending.command, ac.signal);
      if (ac.signal.aborted) return;
      if (result.ok) onSaved(pending.item.code);
      else if ([401, 403, 404].includes(result.status)) onDenied();
      else
        report(
          result.status >= 500 || result.status === 429
            ? "unknown"
            : "conflict",
        );
    } catch (error) {
      if (!ac.signal.aborted) {
        if (denied(error)) onDenied();
        else report("unknown");
      }
    } finally {
      lock(false);
      setBusy(false);
    }
  }

  function name(item: Item) {
    return language === "ru" ? item.label : item.labelKy;
  }
  function details(item: Item) {
    return (
      <div className={w.names}>
        <small>
          {item.code} · {item.category}
        </small>
        <strong lang={language}>{name(item)}</strong>
        <span lang={language === "ru" ? "ky" : "ru"}>
          {language === "ru" ? item.labelKy : item.label}
        </span>
      </div>
    );
  }
  return (
    <section className={s.card} aria-labelledby="work-library">
      <div className={s.heading}>
        <h2 id="work-library" ref={title} tabIndex={-1}>
          {l.title}
        </h2>
        {!selection && (
          <button type="button" onClick={onBack}>
            {l.back}
          </button>
        )}
      </div>
      <p>{l.about}</p>
      {issue && <p role="alert">{l[issue]}</p>}
      {issue === "loadError" && (
        <button type="button" onClick={() => load({ ...filter, history: [] })}>
          {l.retry}
        </button>
      )}
      {!page && !issue && <p role="status">{l.loading}</p>}
      {page &&
        (selection ? (
          <article className={w.review}>
            {details(selection.item)}
            <p>
              {selection.item.unitId ? l.unit : l.newUnit} ·{" "}
              <b>{selection.item.symbol}</b>
              <br />
              {l.scale} · {selection.item.scale}
            </p>
            <div className={s.row}>
              {issue === "conflict" ? (
                <button type="button" onClick={() => load(filter)}>
                  {l.refresh}
                </button>
              ) : (
                <button
                  type="button"
                  className={w.action}
                  disabled={busy}
                  onClick={() => void save(selection)}
                >
                  {busy ? l.saving : issue === "unknown" ? l.retry : l.confirm}
                </button>
              )}
              {issue !== "unknown" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (issue) load(filter);
                    else select(undefined);
                  }}
                >
                  {l.cancel}
                </button>
              )}
            </div>
          </article>
        ) : (
          <>
            <form
              className={w.filters}
              onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                load({
                  search: String(values.get("search") ?? "").trim(),
                  category: String(values.get("category") ?? ""),
                  history: [],
                });
              }}
            >
              <label>
                {l.search}
                <input
                  name="search"
                  type="search"
                  maxLength={180}
                  defaultValue={filter.search}
                />
              </label>
              <label>
                {l.category}
                <select name="category" defaultValue={filter.category}>
                  <option value="">{l.all}</option>
                  {page.categories.map((group) => (
                    <option key={group.code} value={group.code}>
                      {group.name} ({group.count})
                    </option>
                  ))}
                </select>
              </label>
              <div className={w.buttons}>
                <button className={w.action} type="submit">
                  {l.find}
                </button>
                <button type="button" onClick={() => load(initial)}>
                  {l.reset}
                </button>
              </div>
            </form>
            <div className={s.heading}>
              <strong role="status">
                {l.found} {page.total} {l.of} {page.size}
              </strong>
              <small>
                {l.version} {page.edition}
              </small>
            </div>
            {!page.items.length && <p>{l.empty}</p>}
            {page.items.map((item) => (
              <article key={item.code} className={w.entry}>
                {details(item)}
                <span className={s.badge}>{item.symbol}</span>
                {item.state === "AVAILABLE" ? (
                  <button
                    type="button"
                    aria-label={l.AVAILABLE + " · " + name(item)}
                    onClick={() =>
                      select({
                        item,
                        command: {
                          tenantId,
                          projectId,
                          language,
                          kind: "ADOPT_WORK",
                          code: item.code,
                          edition: page.edition,
                          expectedUnitId: item.unitId,
                          commandKey: crypto.randomUUID(),
                        },
                      })
                    }
                  >
                    {l.AVAILABLE}
                  </button>
                ) : (
                  <strong>{l[item.state]}</strong>
                )}
              </article>
            ))}
            {(filter.history.length > 0 || page.next) && (
              <div className={s.row}>
                <button
                  type="button"
                  disabled={!filter.history.length}
                  onClick={() =>
                    load({ ...filter, history: filter.history.slice(0, -1) })
                  }
                >
                  {l.prev}
                </button>
                <span>
                  {l.page} {filter.history.length + 1}
                </span>
                <button
                  type="button"
                  disabled={!page.next}
                  onClick={() => {
                    if (page.next)
                      load({
                        ...filter,
                        history: [...filter.history, page.next],
                      });
                  }}
                >
                  {l.next}
                </button>
              </div>
            )}
          </>
        ))}
    </section>
  );
}
