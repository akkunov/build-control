import { planCommand } from "@build-control/contracts/access";
import { useEffect, useState, useRef } from "react";
import { access } from "../login/auth-request";
import type { NodeRow } from "./projects";
import s from "./projects.module.css";

const ru = {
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
async function fetchPage(scope: Scope, signal: AbortSignal, lineId?: string) {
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
  tenantId,
  projectId,
  nodes,
  l,
}: {
  tenantId: string;
  projectId: string;
  nodes: NodeRow[];
  l: typeof ru;
}) {
  const [page, set] = useState<Page>(),
    [issue, error] = useState(""),
    [busy, wait] = useState(false),
    [epoch, reload] = useState(0),
    [mode, open] = useState<"unit" | "work" | "line" | "history" | null>(null),
    [selected, select] = useState<Line>(),
    [past, history] = useState<Line[]>([]),
    [preview, review] = useState<Input>(),
    [query, search] = useState("");
  const request = useRef<AbortController | null>(null);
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
        } else error(result.status === 409 ? l.conflict : l.invalid);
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
  const zones = nodes.filter((n) => n.level === "ZONE");
  const location = (id: string) => {
    const zone = zones.find((n) => n.id === id),
      floor = nodes.find((n) => n.id === zone?.parentId),
      block = nodes.find((n) => n.id === floor?.parentId);
    return [block?.label, floor?.label, zone?.label].join(" / ");
  };
  const unit = (id: string) => page.units.find((u) => u.id === id)?.symbol;
  const work = (id: string) => page.works.find((w) => w.id === id);
  const label = (id: string) =>
    [work(id)?.label, unit(work(id)?.unitId ?? "")].join(" · ");
  return (
    <section className={s.card}>
      <h2>{l.title}</h2>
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
              <button onClick={() => open("unit")}>{l.unit}</button>
              <button
                disabled={!page.units.length}
                onClick={() => open("work")}
              >
                {l.work}
              </button>
              <button
                disabled={!page.works.length || !zones.length}
                onClick={() => open("line")}
              >
                {l.approve}
              </button>
            </div>
            <label>
              {l.search}
              <input value={query} onChange={(e) => search(e.target.value)} />
            </label>
            <ul>
              {page.works
                .filter((w) =>
                  w.label.toLowerCase().includes(query.toLowerCase()),
                )
                .map((w) => (
                  <li key={w.id}>{label(w.id)}</li>
                ))}
            </ul>
            {!page.lines.length && <p>{l.empty}</p>}
          </>
        )}
        {(mode === "history" ? past : mode ? [] : page.lines).map((row) => (
          <article className={s.card} key={row.id + row.version}>
            <h3>{label(row.workTypeId)}</h3>
            <p>{location(row.zoneId)}</p>
            <p>
              {l.version} {row.version} · {row.quantity}{" "}
              {unit(work(row.workTypeId)?.unitId ?? "")} · {row.deadline}
            </p>
            <p>{row.note}</p>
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
              </div>
            )}
          </article>
        ))}
        {mode === "history" && <button onClick={close}>{l.back}</button>}
        {mode && mode !== "history" && (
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
                  : mode === "work"
                    ? {
                        ...key,
                        kind: "WORK",
                        label: v("work"),
                        unitId: v("unit"),
                      }
                    : selected
                      ? {
                          ...key,
                          ...terms,
                          kind: "REVISE",
                          lineId: selected.id,
                          expectedVersion: selected.version,
                        }
                      : {
                          ...key,
                          ...terms,
                          kind: "APPROVE",
                          workTypeId: v("work"),
                          zoneId: v("zone"),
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
              ) : mode === "work" ? (
                <>
                  <label>
                    {l.work}
                    <input name="work" maxLength={180} required />
                  </label>
                  <label>
                    {l.unit}
                    <select name="unit" required>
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
                  {selected ? (
                    <p>
                      {label(selected.workTypeId)} · {location(selected.zoneId)}{" "}
                      · {l.old} {selected.quantity} · {selected.deadline} ·{" "}
                      {selected.note}
                    </p>
                  ) : (
                    <>
                      <label>
                        {l.work}
                        <select name="work" required>
                          {page.works.map((w) => (
                            <option key={w.id} value={w.id}>
                              {label(w.id)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {l.zone}
                        <select name="zone" required>
                          {zones.map((n) => (
                            <option key={n.id} value={n.id}>
                              {location(n.id)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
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
                    <input
                      name="date"
                      type="date"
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
            </fieldset>
            {preview && "quantity" in preview && (
              <p>
                {l.new} {preview.quantity} · {preview.deadline} · {preview.note}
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
                    : l.add}
              </button>
            </div>
          </form>
        )}
      </fieldset>
    </section>
  );
}
