import { DateField, displayDate } from "../date-field";
import { planCommand } from "@build-control/contracts/access";
import { useCallback, useEffect, useState, useRef } from "react";
import { PlanNeeds } from "./needs";
import { needsLabels } from "./needs-labels";
import { WorkLibrary } from "./work-library";
import { CatalogFill } from "../catalog-fill/fill";
import { fillLabels, matchesSearch } from "../catalog-fill/labels";
import { access } from "../login/auth-request";
import type { NodeRow } from "./projects";
import { Approve } from "./approve";
import { usePerformers } from "./performers";
import s from "./projects.module.css";

const ru = {
  total: "Всего видов",
  registry: "Виды строительных работ",
  library: "Выбрать из справочника",
  found: "Найдено",
  reset: "Сбросить",
  next: "Далее",
  previous: "Назад",
  nameRu: "Название на русском",
  nameKy: "Название на кыргызском",
  audit: "История вида работ",
  code: "Код",
  category: "Категория",
  all: "Все",
  active: "Активные",
  inactive: "Неактивные",
  status: "Статус",
  edit: "Редактировать",
  off: "Деактивировать",
  on: "Восстановить",
  reason: "Причина изменения",
  none: "Ничего не найдено",
  duplicate: "Проверьте код и оба названия. Они должны быть уникальными.",
  title: "План работ",
  unit: "Единица измерения",
  scale: "Знаков после запятой",
  work: "Вид работ",
  zone: "Зона",
  qty: "Объём",
  date: "Срок",
  note: "Ограничения",
  add: "Добавить",
  approve: "Утвердить план",
  change: "Изменить",
  history: "Версии",
  save: "Утвердить изменения",
  back: "Назад",
  empty: "Нет утверждённых работ",
  loading: "Загрузка…",
  error: "Не удалось загрузить данные",
  invalid: "Проверьте объём, точность и данные справочника",
  conflict: "План изменился. Обновите данные.",
  retry: "Обновить",
  old: "Было",
  new: "Стало",
  review: "Проверить",
  saved: "Сохранено",
  unknown: "Ответ не получен. Повторите отправку без изменения данных.",
  denied: "Доступ закрыт",
  version: "Версия",
  search: "Поиск по виду работ",
};
const ky: typeof ru = {
  total: "Жалпы түрлөр",
  registry: "Курулуш иштеринин түрлөрү",
  library: "Маалымдамадан тандоо",
  found: "Табылды",
  reset: "Тазалоо",
  next: "Кийинки",
  previous: "Артка",
  nameRu: "Орусча аталышы",
  nameKy: "Кыргызча аталышы",
  audit: "Иш түрүнүн тарыхы",
  code: "Код",
  category: "Категория",
  all: "Баары",
  active: "Активдүү",
  inactive: "Активдүү эмес",
  status: "Абал",
  edit: "Түзөтүү",
  off: "Өчүрүү",
  on: "Калыбына келтирүү",
  reason: "Өзгөртүүнүн себеби",
  none: "Эч нерсе табылган жок",
  duplicate: "Кодду жана эки аталышты текшериңиз. Алар кайталанбашы керек.",
  title: "Иш планы",
  unit: "Өлчөө бирдиги",
  scale: "Үтүрдөн кийинки орундар",
  work: "Иштин түрү",
  zone: "Аймак",
  qty: "Көлөм",
  date: "Мөөнөт",
  note: "Чектөөлөр",
  add: "Кошуу",
  approve: "Планды бекитүү",
  change: "Өзгөртүү",
  history: "Версиялар",
  save: "Өзгөртүүлөрдү бекитүү",
  back: "Артка",
  empty: "Бекитилген иштер жок",
  loading: "Жүктөлүүдө…",
  error: "Маалымат жүктөлгөн жок",
  invalid: "Көлөмдү, тактыкты жана маалымдаманы текшериңиз",
  conflict: "План өзгөрдү. Маалыматты жаңыртыңыз.",
  retry: "Жаңыртуу",
  old: "Мурда",
  new: "Азыр",
  review: "Текшерүү",
  saved: "Сакталды",
  unknown: "Жооп келген жок. Маалыматты өзгөртпөй кайра жөнөтүңүз.",
  denied: "Кирүүгө тыюу салынган",
  version: "Версия",
  search: "Иштин түрү боюнча издөө",
};
export const planLabels = { ru, ky };
type Page = Extract<
  Awaited<ReturnType<typeof access.queryPlans>>,
  { ok: true }
>["data"];
type Line = Page["lines"][number];
type Input = Parameters<typeof access.writePlan>[0];
type Scope = { tenantId: string; projectId: string };
export async function fetchPage(
  scope: Scope,
  signal: AbortSignal,
  lineId?: string,
) {
  const page: Page = { units: [], works: [], lines: [] };
  let after: string | undefined, before: number | undefined;
  for (;;) {
    const result = await access.queryPlans(
      {
        ...scope,
        ...(lineId ? { lineId } : {}),
        ...(after ? { after } : {}),
        ...(before ? { before } : {}),
      },
      signal,
    );
    if (!result.ok) throw Error(String(result.status));
    const data = result.data;
    if (lineId) {
      page.lines.push(...data.lines);
      if (data.lines.length < 50) return page;
      before = data.lines.at(-1)!.version;
      continue;
    }
    const ends: string[] = [];
    for (const rows of [data.units, data.works, data.lines])
      if (rows.length === 50) ends.push(rows.at(-1)!.id);
    const end = ends.sort()[0];
    const include = (item: { id: string }) => !end || item.id <= end;
    page.units.push(...data.units.filter(include));
    page.works.push(...data.works.filter(include));
    page.lines.push(...data.lines.filter(include));
    if (!end) return page;
    after = end;
  }
}

export function Plans({
  activeProject,
  lock,
  tenantId,
  projectId,
  nodes,
  l,
}: {
  activeProject: boolean;
  lock: (v: boolean) => void;
  tenantId: string;
  projectId: string;
  nodes: NodeRow[];
  l: typeof ru;
}) {
  const performers = usePerformers(tenantId, projectId, l === ky);
  const [events, display] = useState<Page["events"]>();
  const [page, set] = useState<Page>(),
    [issue, error] = useState(""),
    [busy, wait] = useState(false),
    [epoch, reload] = useState(0),
    [mode, open] = useState<
      | "needs"
      | "fill"
      | "library"
      | "unit"
      | "work"
      | "status"
      | "line"
      | "history"
      | null
    >(null),
    [selected, select] = useState<Line>(),
    [past, history] = useState<Line[]>([]),
    [preview, review] = useState<Input>(),
    [index, move] = useState(0),
    [query, search] = useState(""),
    [category, filter] = useState(""),
    [status, show] = useState(""),
    [editing, edit] = useState<Page["works"][number]>();
  const request = useRef<AbortController | null>(null);
  const denied = useCallback(() => {
    open(null);
    set(undefined);
    error(l.denied);
  }, [l]);
  useEffect(() => {
    const ac = new AbortController();
    request.current = ac;
    void fetchPage({ tenantId, projectId }, ac.signal)
      .then((result) => {
        if (!ac.signal.aborted) set(result);
      })
      .catch((e: unknown) => {
        if (!ac.signal.aborted)
          error(
            e instanceof Error && ["401", "403", "404"].includes(e.message)
              ? l.denied
              : l.error,
          );
      });
    return () => {
      ac.abort();
      request.current?.abort();
    };
  }, [tenantId, projectId, epoch, l]);
  function close() {
    display(undefined);
    edit(undefined);
    open(null);
    select(undefined);
    review(undefined);
    error("");
    history([]);
  }
  function refresh() {
    close();
    set(undefined);
    reload((v) => v + 1);
  }
  async function audit(workHistory: string) {
    const ac = new AbortController();
    request.current = ac;
    wait(true);
    error("");
    try {
      const rows: NonNullable<Page["events"]> = [];
      for (;;) {
        const before = rows.at(-1)?.version;
        const result = await access.queryPlans(
          { tenantId, projectId, workHistory, ...(before ? { before } : {}) },
          ac.signal,
        );
        if (!result.ok) {
          close();
          set(undefined);
          error(l.denied);
          return;
        }
        const chunk = result.data.events ?? [];
        rows.push(...chunk);
        if (chunk.length < 50) break;
      }
      display(rows);
    } catch {
      if (!ac.signal.aborted) error(l.error);
    } finally {
      wait(false);
    }
  }
  async function run(input: Input | Line) {
    if (busy) return;
    const ac = new AbortController();
    request.current = ac;
    wait(true);
    error("");
    try {
      if (!("kind" in input)) {
        const data = await fetchPage(
          { tenantId, projectId },
          ac.signal,
          input.id,
        );
        history(data.lines);
        open("history");
        return;
      }
      if (!planCommand.safeParse(input).success) {
        error(l.invalid);
        return;
      }
      const result = await access.writePlan(input, ac.signal);
      if (!result.ok) {
        if ([401, 403, 404].includes(result.status)) {
          close();
          set(undefined);
          error(l.denied);
        } else
          error(
            result.status === 409
              ? l.conflict
              : input.kind === "WORK" || input.kind === "EDIT_WORK"
                ? l.duplicate
                : l.invalid,
          );
        return;
      }
      refresh();
      error(l.saved);
    } catch (e) {
      if (!ac.signal.aborted) {
        if (e instanceof Error && ["401", "403", "404"].includes(e.message)) {
          close();
          set(undefined);
          error(l.denied);
        } else error("kind" in input ? l.unknown : l.error);
      }
    } finally {
      wait(false);
    }
  }
  if (!page)
    return (
      <div role="status">
        {issue || l.loading}
        {issue && <button onClick={refresh}>{l.retry}</button>}
      </div>
    );
  const language = l === ky ? "ky" : "ru";
  if (mode === "needs" && activeProject)
    return (
      <PlanNeeds
        key={tenantId + projectId + language}
        tenantId={tenantId}
        projectId={projectId}
        initial={selected?.id}
        language={language}
        onBack={refresh}
        onDenied={denied}
        lock={lock}
      />
    );
  if (mode === "fill")
    return (
      <CatalogFill
        key={tenantId + projectId + language}
        tenantId={tenantId}
        projectId={projectId}
        language={language}
        onDenied={denied}
        lock={lock}
        onExit={(saved) => {
          if (saved) {
            search("");
            show("");
            filter("");
            move(0);
            refresh();
          } else close();
        }}
      />
    );
  if (mode === "library")
    return (
      <WorkLibrary
        tenantId={tenantId}
        projectId={projectId}
        language={l === ky ? "ky" : "ru"}
        onBack={close}
        onDenied={denied}
        lock={lock}
        onSaved={(code) => {
          search(code);
          show("");
          filter("");
          move(0);
          refresh();
          error(l.saved);
        }}
      />
    );
  const zones = nodes.filter((n) => n.level === "ZONE");
  const location = (id: string) => {
    const zone = zones.find((n) => n.id === id),
      floor = nodes.find((n) => n.id === zone?.parentId),
      block = nodes.find((n) => n.id === floor?.parentId);
    return [block?.label, floor?.label, zone?.label].join(" / ");
  };
  const symbols = new Map(page.units.map((u) => [u.id, u.symbol]));
  const unit = (id: string) => symbols.get(id);
  if (events)
    return (
      <section className={s.card}>
        <h2>{l.audit}</h2>
        <button onClick={close}>{l.back}</button>
        {!events.length && <p>{l.none}</p>}
        {events.map((e) => (
          <article key={e.version} className={s.card}>
            <h3>
              {l.version} {e.version} · {e.active ? l.active : l.inactive}
            </h3>
            <p>
              {[e.code, e.label, e.labelKy, e.category]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <small>
              {e.at} · {e.actor}
            </small>
            {e.reason && (
              <p>
                {l.reason} · {e.reason}
              </p>
            )}
          </article>
        ))}
      </section>
    );
  const active = page.works.filter((w) => w.active);
  const matches = matchesSearch(query);
  const matching = page.works.filter(
    (w) =>
      (!category || w.category === category) &&
      (!status || String(w.active) === status) &&
      matches([w.label, w.labelKy, w.code, w.category, unit(w.unitId)]),
  );
  const size = 12;
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const current = Math.min(index, pages - 1);
  const byId = new Map(page.works.map((w) => [w.id, w]));
  const work = (id: string) => byId.get(id);
  const label = (id: string) =>
    [
      l === ky ? (work(id)?.labelKy ?? work(id)?.label) : work(id)?.label,
      unit(work(id)?.unitId ?? ""),
    ].join(" · ");
  return (
    <section className={s.card}>
      <div className={s.heading}>
        <h2>{l.title}</h2>
        {!mode && performers.refresh}
      </div>
      {issue && (
        <p role={issue === l.saved ? "status" : "alert"}>
          {issue}{" "}
          {issue === l.conflict && <button onClick={refresh}>{l.retry}</button>}
        </p>
      )}
      <fieldset disabled={busy}>
        {!mode && (
          <>
            <div className={s.row}>
              {activeProject ? (
                <button type="button" onClick={() => open("needs")}>
                  {needsLabels[language].title}
                </button>
              ) : (
                <span>{needsLabels[language].inactive}</span>
              )}
              <button type="button" onClick={() => open("fill")}>
                {fillLabels[language].works}
              </button>
              <button type="button" onClick={() => open("library")}>
                {l.library}
              </button>
              <button onClick={() => open("unit")}>{l.unit}</button>
              <button
                disabled={!page.units.length}
                onClick={() => open("work")}
              >
                {l.work}
              </button>
              <button
                disabled={!active.length || !zones.length}
                onClick={() => open("line")}
              >
                {l.approve}
              </button>
            </div>
            <h3>{l.registry}</h3>
            <div className={s.registryStats}>
              <div className={s.card}>
                {l.active}
                <strong className={s.count}>{active.length}</strong>
              </div>
              <div className={s.card}>
                {l.inactive}
                <strong className={s.count}>
                  {page.works.length - active.length}
                </strong>
              </div>
              <div className={s.card}>
                {l.total}
                <strong className={s.count}>{page.works.length}</strong>
              </div>
            </div>
            <div className={s.registryFilters}>
              <label>
                {l.search}
                <input
                  value={query}
                  onChange={(e) => {
                    move(0);
                    search(e.target.value);
                  }}
                />
              </label>
              <label>
                {l.category}
                <select
                  value={category}
                  onChange={(e) => {
                    move(0);
                    filter(e.target.value);
                  }}
                >
                  <option value="">{l.all}</option>
                  {Array.from(new Set(page.works.map((w) => w.category)))
                    .sort()
                    .map((c) => c && <option key={c}>{c}</option>)}
                </select>
              </label>
              <label>
                {l.status}
                <select
                  value={status}
                  onChange={(e) => {
                    move(0);
                    show(e.target.value);
                  }}
                >
                  <option value="">{l.all}</option>
                  <option value="true">{l.active}</option>
                  <option value="false">{l.inactive}</option>
                </select>
              </label>
            </div>
            <div className={s.row}>
              <span role="status" data-found={matching.length}>
                {l.found} · {matching.length}
              </span>
              <button
                onClick={() => {
                  move(0);
                  search("");
                  show("");
                  filter("");
                }}
              >
                {l.reset}
              </button>
              {pages > 1 && (
                <>
                  <button disabled={!current} onClick={() => move(current - 1)}>
                    {l.previous}
                  </button>
                  <span>
                    {current + 1} / {pages}
                  </span>
                  <button
                    disabled={current + 1 === pages}
                    onClick={() => move(current + 1)}
                  >
                    {l.next}
                  </button>
                </>
              )}
            </div>
            {!matching.length && <p>{l.none}</p>}
            {matching.slice(current * size, (current + 1) * size).map((w) => (
              <article data-work={w.id} key={w.id} className={s.registryEntry}>
                <h3>{label(w.id)}</h3>
                <p>
                  {[
                    w.code,
                    w.category,
                    w.active ? l.active : l.inactive,
                    l.version + " " + w.version,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className={s.row}>
                  <button
                    onClick={() => {
                      edit(w);
                      open("work");
                    }}
                  >
                    {l.edit}
                  </button>
                  <button
                    onClick={() => {
                      edit(w);
                      open("status");
                    }}
                  >
                    {w.active ? l.off : l.on}
                  </button>
                  <button onClick={() => void audit(w.id)}>{l.audit}</button>
                </div>
              </article>
            ))}
            {!page.lines.length && <p>{l.empty}</p>}
          </>
        )}
        {(mode === "history" ? past : mode ? [] : page.lines).map((row) => (
          <article className={s.card} key={row.id + row.version}>
            <h3>{label(row.workTypeId)}</h3>
            <p>{location(row.zoneId)}</p>
            <p>
              {l.version} {row.version} · {row.quantity}{" "}
              {unit(work(row.workTypeId)?.unitId ?? "")} ·{" "}
              {displayDate(row.deadline)}
            </p>
            <p>{row.note}</p>
            {!mode && (
              <div data-plan-executors={row.id}>
                <strong>{performers.l.heading}</strong>
                {performers.render(row.id)}
              </div>
            )}
            {!mode && (
              <div className={s.row}>
                <button
                  onClick={() => {
                    select(row);
                    open("line");
                  }}
                >
                  {l.change}
                </button>
                <button onClick={() => void run(row)}>{l.history}</button>
                {activeProject && /[1-9]/.test(row.quantity) && (
                  <button
                    type="button"
                    onClick={() => {
                      select(row);
                      open("needs");
                    }}
                  >
                    {needsLabels[language].line}
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
        {mode === "history" && <button onClick={close}>{l.back}</button>}
        {mode === "line" && !selected && (
          <Approve
            tenantId={tenantId}
            projectId={projectId}
            page={page}
            nodes={nodes}
            language={l === ky ? "ky" : "ru"}
            l={l}
            close={close}
            refresh={refresh}
            lock={lock}
          />
        )}
        {mode && mode !== "history" && (mode !== "line" || selected) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (preview) {
                void run(preview);
                return;
              }
              const form = new FormData(e.currentTarget),
                v = (name: string) => String(form.get(name) ?? "").trim();
              const key = {
                tenantId,
                projectId,
                commandKey: crypto.randomUUID(),
              };
              const terms = {
                quantity: v("qty").replace(",", "."),
                deadline: v("date"),
                note: v("note") || null,
              };
              review(
                mode === "unit"
                  ? {
                      ...key,
                      kind: "UNIT",
                      symbol: v("symbol"),
                      scale: Number(v("scale")),
                    }
                  : editing && mode === "status"
                    ? {
                        ...key,
                        kind: "SET_ACTIVE",
                        workTypeId: editing.id,
                        expectedVersion: editing.version,
                        active: !editing.active,
                        reason: v("reason"),
                      }
                    : mode === "work"
                      ? editing
                        ? {
                            ...key,
                            kind: "EDIT_WORK",
                            workTypeId: editing.id,
                            expectedVersion: editing.version,
                            reason: v("reason"),
                            label: v("work"),
                            code: v("code"),
                            category: v("category"),
                            labelKy: v("labelKy"),
                          }
                        : {
                            ...key,
                            kind: "WORK",
                            code: v("code"),
                            label: v("work"),
                            labelKy: v("labelKy"),
                            category: v("category"),
                            unitId: v("unit"),
                          }
                      : {
                          ...key,
                          ...terms,
                          kind: "REVISE",
                          lineId: selected!.id,
                          expectedVersion: selected!.version,
                        },
              );
            }}
          >
            <fieldset disabled={!!preview}>
              {mode === "unit" ? (
                <>
                  <label>
                    {l.unit}
                    <input name="symbol" maxLength={32} required />
                  </label>
                  <label>
                    {l.scale}
                    <input
                      name="scale"
                      type="number"
                      min="0"
                      max="16383"
                      required
                    />
                  </label>
                </>
              ) : mode === "status" && editing ? (
                <p>
                  {label(editing.id)} · {editing.active ? l.off : l.on}
                </p>
              ) : mode === "work" ? (
                <>
                  <label>
                    {l.code}
                    <input
                      name="code"
                      required
                      maxLength={48}
                      readOnly={!!editing?.code}
                      defaultValue={editing?.code ?? ""}
                    />
                  </label>
                  <label>
                    {l.category}
                    <input
                      name="category"
                      required
                      maxLength={100}
                      defaultValue={editing?.category ?? ""}
                    />
                  </label>
                  <label>
                    {l.nameRu}
                    <input
                      name="work"
                      required
                      maxLength={180}
                      defaultValue={editing?.label}
                    />
                  </label>
                  <label>
                    {l.nameKy}
                    <input
                      name="labelKy"
                      required
                      maxLength={180}
                      defaultValue={editing?.labelKy ?? ""}
                    />
                  </label>
                  <label>
                    {l.unit}
                    <select
                      name="unit"
                      required
                      disabled={!!editing}
                      defaultValue={editing?.unitId}
                    >
                      {page.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.symbol}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  {selected && (
                    <p>
                      {label(selected.workTypeId)} · {location(selected.zoneId)}{" "}
                      · {l.old} {selected.quantity} ·{" "}
                      {displayDate(selected.deadline)} · {selected.note}
                    </p>
                  )}
                  <label>
                    {l.qty}
                    <input
                      name="qty"
                      inputMode="decimal"
                      maxLength={128}
                      pattern="[0-9]+([.,][0-9]+)?"
                      defaultValue={selected?.quantity}
                      required
                    />
                  </label>
                  <label>
                    {l.date}
                    <DateField
                      name="date"

                      required
                      defaultValue={selected?.deadline}
                    />
                  </label>
                  <label>
                    {l.note}
                    <input
                      name="note"
                      maxLength={1000}
                      defaultValue={selected?.note ?? ""}
                    />
                  </label>
                </>
              )}
              {editing && (
                <label>
                  {l.reason}
                  <input name="reason" required maxLength={500} />
                </label>
              )}
            </fieldset>
            {preview && "quantity" in preview && (
              <p>
                {l.new} {preview.quantity} · {displayDate(preview.deadline)} ·{" "}
                {preview.note}
              </p>
            )}
            <div className={s.row}>
              <button
                type="button"
                onClick={() => (preview ? review(undefined) : close())}
              >
                {l.back}
              </button>
              <button type="submit">
                {!preview
                  ? l.review
                  : mode === "line"
                    ? selected
                      ? l.save
                      : l.approve
                    : editing
                      ? mode === "status"
                        ? editing.active
                          ? l.off
                          : l.on
                        : l.save
                      : l.add}
              </button>
            </div>
          </form>
        )}
      </fieldset>
    </section>
  );
}
