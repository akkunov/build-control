import { useState, useEffect, useMemo } from "react";
import { fetchPage } from "./plans";
import { compare } from "./operations";
import type { FormProps, Project, NodeRow } from "./projects";
import { usePerformers } from "./performers";
import { measure, phase } from "./progress";
import { Details, Summary, progressLabels } from "./progress-view";
import s from "./projects.module.css";

const copy = {
  ru: {
    title: "Строительная шахматка",
    work: "Вид работы",
    all: "Все виды работ",
    states: "Все статусы",
    options: "Фильтры и масштаб",
    scale: "Масштаб",
    normal: "Обычный · 100%",
    compact: "Компактный",
    reset: "Сбросить фильтры",
    note: "Прогресс учитывает только принятый объём. Выберите этаж, чтобы увидеть зоны и задания.",
    scroll: "Прокрутите вправо, чтобы увидеть остальные блоки.",
    empty: "Ячейки не найдены",
    change: "Измените или сбросьте фильтры.",
    failure: "Не удалось загрузить шахматку",
    loading: "Загрузка данных…",
    open: "Открыть этаж",
    count: "Найдено ячеек",
    cells: "Ячейки",
    legend: [
      "Нет зон",
      "Нет плана по выбранным работам",
      "План утверждён",
      "Назначено",
      "В работе",
      "Просрочено",
      "Препятствие",
      "Принято",
    ],
    excluded: "Не соответствует фильтру",
    missing: "Этаж отсутствует",
    back: "К объекту",
    prefix: "Б",
  },
  ky: {
    title: "Курулуш шахматкасы",
    work: "Иштин түрү",
    all: "Бардык иштер",
    states: "Бардык абалдар",
    options: "Чыпкалар жана масштаб",
    scale: "Масштаб",
    normal: "Кадимки · 100%",
    compact: "Чакан",
    reset: "Чыпкаларды тазалоо",
    note: "Кабыл алынган көлөм гана эсептелет. Аймактарды жана тапшырмаларды көрүү үчүн кабатты тандаңыз.",
    scroll: "Калган блокторду көрүү үчүн оңго жылдырыңыз.",
    empty: "Уячалар табылган жок",
    change: "Чыпкаларды өзгөртүңүз же тазалаңыз.",
    failure: "Шахматканы жүктөө мүмкүн болгон жок",
    loading: "Маалыматтар жүктөлүүдө…",
    open: "Кабатты ачуу",
    count: "Табылган уячалар",
    cells: "Уячалар",
    legend: [
      "Аймак жок",
      "Тандалган иштер боюнча план жок",
      "План бекитилди",
      "Дайындалды",
      "Иш жүрүүдө",
      "Мөөнөтү өттү",
      "Тоскоолдук",
      "Кабыл алынды",
    ],
    excluded: "Чыпкага туура келбейт",
    missing: "Кабат жок",
    back: "Объектке кайтуу",
    prefix: "Б",
  },
};
type Plan = Awaited<ReturnType<typeof fetchPage>>;
function index(
  nodes: NodeRow[],
  plan: Plan | undefined,
  work: string,
  jobs: ReturnType<typeof usePerformers>["rows"],
  today: string,
) {
  const blocks = nodes.filter((n) => n.level === "BLOCK").sort(compare);
  const floors = nodes.filter((n) => n.level === "FLOOR").sort(compare);
  const rows = [...new Set(floors.map((f) => f.label))].reverse();
  const zones = new Map<string, NodeRow[]>();
  for (const z of nodes)
    if (z.level === "ZONE" && z.parentId) {
      const a = zones.get(z.parentId) ?? [];
      a.push(z);
      zones.set(z.parentId, a);
    }
  const byZone = new Map<string, Plan["lines"]>();
  const lines = plan?.lines.filter((x) => !work || x.workTypeId === work) ?? [];
  for (const x of lines) {
    const group = byZone.get(x.zoneId) ?? [];
    group.push(x);
    byZone.set(x.zoneId, group);
  }
  const byBlock = new Map<string, Plan["lines"]>();
  const cells = new Map(
    floors.map((f) => {
      const list = zones.get(f.id) ?? [];
      const items = list.flatMap((z) => byZone.get(z.id) ?? []);
      const block = byBlock.get(f.parentId!) ?? [];
      block.push(...items);
      byBlock.set(f.parentId!, block);
      const state = list.length ? phase(items, jobs, today) : 0;
      const percent = measure(items)?.percent;
      return [
        f.parentId + "/" + f.label,
        { floor: f, state, list, items, percent },
      ];
    }),
  );
  return { blocks, floors, rows, cells, byZone, byBlock, lines };
}
export function Matrix({
  l,
  language,
  project,
  tenantId,
  nodes,
  initial,
  back,
  reveal,
}: {
  l: FormProps["l"];
  language: keyof typeof copy;
  project: Project;
  tenantId: string;
  nodes: NodeRow[];
  initial: string;
  back: () => void;
  reveal?: (f: NodeRow) => void;
}) {
  const t = copy[language];
  const labels = progressLabels[language];
  const crews = usePerformers(tenantId, project.id, language === "ky");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bishkek",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [plan, setPlan] = useState<Plan>(),
    [error, fail] = useState(false),
    [epoch, retry] = useState(0);
  const [work, choose] = useState(""),
    [state, filter] = useState(""),
    [options, expand] = useState(false),
    [compact, density] = useState(false),
    [selected, select] = useState(initial),
    [search, find] = useState("");
  useEffect(() => {
    const c = new AbortController();
    void fetchPage({ tenantId, projectId: project.id }, c.signal)
      .then((p) => {
        if (!c.signal.aborted) setPlan(p);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [tenantId, project.id, epoch]);
  const { rows, blocks, floors, cells, byZone, byBlock, lines } = useMemo(
    () => index(nodes, plan, work, crews.rows, today),
    [nodes, plan, work, crews.rows, today],
  );
  const visible = blocks.filter((b) =>
    b.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const ids = new Set(visible.map((b) => b.id));
  const matches = (n: number) => state === "" || String(n) === state;
  const found = [...cells.values()].filter(
    (c) => ids.has(c.floor.parentId ?? "") && matches(c.state),
  );
  const current = found.find((c) => c.floor.id === selected);
  const reset = () => {
    choose("");
    filter("");
    find("");
    select("");
  };
  const header = (label: string) =>
    /^\d+$/.test(label) ? t.prefix + label.padStart(2, "0") : label;
  return (
    <div className={s.boardPage}>
      <div className={s.heading}>
        <div>
          <h1>{t.title}</h1>
          <small>
            {project.name} · {l.block} · {blocks.length} · {l.floor} ·{" "}
            {floors.length}
          </small>
        </div>
        <button onClick={back}>← {t.back}</button>
      </div>
      <small>{t.note}</small>
      <button
        className={s.matrixOptions}
        aria-expanded={options}
        onClick={() => expand(!options)}
      >
        {t.options}
        {(work || state || search) &&
          " · " + [work, state, search].filter(Boolean).length}
      </button>
      <section className={s.card} data-filters={options}>
        <div className={s.pair}>
          <label>
            {t.work}
            <select
              aria-label={t.work}
              value={work}
              disabled={!plan}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{t.all}</option>
              {plan?.works.map((w) => (
                <option key={w.id} value={w.id}>
                  {language === "ky" ? (w.labelKy ?? w.label) : w.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l.status}
            <select
              aria-label={l.status}
              value={state}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{t.states}</option>
              {t.legend.map((label, i) => (
                <option key={label} value={i}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.row}>
          <small>{t.scale}</small>
          <button aria-pressed={!compact} onClick={() => density(false)}>
            {t.normal}
          </button>
          <button aria-pressed={compact} onClick={() => density(true)}>
            {t.compact}
          </button>
          <button onClick={reset}>{t.reset}</button>
          {crews.refresh}
          <input
            type="search"
            aria-label={l.block}
            placeholder={l.block}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </div>
      </section>
      {plan && lines.length > 0 && (
        <section className={s.card} data-project-progress="">
          <Summary
            ctx={{ plan, language }}
            lines={lines}
            title={labels.project}
          />
          {!crews.rows && (
            <small role="status">
              {crews.failed ? crews.l.error : crews.l.loading}
            </small>
          )}
        </section>
      )}
      <section className={s.card}>
        {error ? (
          <div className={s.boardState}>
            <h2 role="alert">{t.failure}</h2>
            <button
              onClick={() => {
                fail(false);
                retry((v) => v + 1);
              }}
            >
              {l.retry}
            </button>
          </div>
        ) : !plan ? (
          <div className={s.boardState} role="status">
            {t.loading}
          </div>
        ) : !found.length ? (
          <div className={s.boardState}>
            <h2 role="status">{t.empty}</h2>
            <small>{floors.length ? t.change : l.noNodes}</small>
            {floors.length > 0 && <button onClick={reset}>{l.reset}</button>}
          </div>
        ) : (
          <>
            <h2>
              {t.cells} · {found.length} / {floors.length}
            </h2>
            {visible.length > 3 && <small>{t.scroll}</small>}
            <div
              className={s.matrix}
              role="region"
              aria-label={t.title}
              tabIndex={0}
              data-compact={compact}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">{l.floor}</th>
                    {visible.map((b) => (
                      <th key={b.id} scope="col">
                        {header(b.label)}
                        {measure(byBlock.get(b.id) ?? [])?.percent && (
                          <small className={s.blockPercent}>
                            {measure(byBlock.get(b.id) ?? [])?.percent}
                          </small>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((label) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {visible.map((b) => {
                        const c = cells.get(b.id + "/" + label);
                        if (!c || !matches(c.state))
                          return (
                            <td key={b.id}>
                              <span
                                className={s.blank}
                                title={c ? t.excluded : t.missing}
                              >
                                —
                              </span>
                            </td>
                          );
                        const description = [
                          l.block,
                          b.label,
                          l.floor,
                          label,
                          t.legend[c.state],
                          c.percent ?? "",
                          l.zone,
                          c.list.length,
                        ].join(" ");
                        return (
                          <td key={b.id}>
                            <button
                              data-floor={c.floor.id}
                              data-plan={c.state}
                              aria-label={description}
                              title={description}
                              aria-pressed={selected === c.floor.id}
                              onClick={() => {
                                select(c.floor.id);
                                requestAnimationFrame(() =>
                                  document
                                    .getElementById("matrix-floor-info")
                                    ?.scrollIntoView({ block: "nearest" }),
                                );
                              }}
                            >
                              {c.percent ? (
                                <strong>
                                  {!compact && c.state >= 3 && (
                                    <b aria-hidden="true">
                                      {
                                        ["", "", "", "→", "▶", "!", "⚠", "✓"][
                                          c.state
                                        ]
                                      }
                                    </b>
                                  )}
                                  {c.percent}
                                </strong>
                              ) : (
                                <svg
                                  width="16"
                                  height="16"
                                  stroke="currentColor"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  {c.state === 2 ? (
                                    <path d="m4 12 5 5L20 6" />
                                  ) : c.state === 1 ? (
                                    <path d="M4 6h16M4 12h16M4 18h10" />
                                  ) : (
                                    <>
                                      <circle cx="12" cy="12" r="9" />
                                      <path d="M12 7v5l3 2" />
                                    </>
                                  )}
                                </svg>
                              )}
                              <span>
                                {/^\d+$/.test(label)
                                  ? label.padStart(2, "0")
                                  : label}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small role="status">
              {t.count} · {found.length} / {floors.length}
            </small>
            {current && (
              <div className={s.floorInfo} id="matrix-floor-info">
                <div className={s.selection}>
                  <strong>
                    {l.block}{" "}
                    {blocks.find((b) => b.id === current.floor.parentId)?.label}{" "}
                    · {l.floor} {current.floor.label}
                  </strong>
                  <span>
                    {t.legend[current.state]} · {l.zone} {current.list.length}
                  </span>
                  {reveal && (
                    <button onClick={() => reveal(current.floor)}>
                      {t.open}
                    </button>
                  )}
                </div>
                {current.items.length > 0 && (
                  <>
                    <Summary
                      ctx={{ plan, language }}
                      title={
                        l.block +
                        " " +
                        blocks.find((b) => b.id === current.floor.parentId)
                          ?.label
                      }
                      lines={byBlock.get(current.floor.parentId!) ?? []}
                    />
                    <Summary
                      ctx={{ plan, language }}
                      title={labels.floor}
                      lines={current.items}
                    />
                  </>
                )}
                {!!current.list.length && (
                  <Details
                    key={current.floor.id}
                    ctx={{ plan, language }}
                    zones={current.list}
                    byZone={byZone}
                    crews={crews}
                    today={today}
                    legend={t.legend}
                  />
                )}
              </div>
            )}
            <div className={s.legend}>
              {state && <span>— {t.excluded}</span>}
              {t.legend.map((v, i) => (
                <span key={v}>
                  <i data-plan={i} />
                  {v}
                </span>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
