import { displayDate } from "../date-field";
import type { fetchPage } from "./plans";
import type { usePerformers } from "./performers";
import type { NodeRow } from "./projects";
import { measure, phase } from "./progress";
import s from "./projects.module.css";
type Plan = Awaited<ReturnType<typeof fetchPage>>;
type Lines = Plan["lines"];
type Crew = ReturnType<typeof usePerformers>;
const labels = {
  ru: {
    project: "Прогресс объекта",
    accepted: "Принято",
    none: "Не рассчитан",
    empty: "Нет плана",
    floor: "Прогресс этажа",
    due: "Срок",
    details: "Работы по зонам",
  },
  ky: {
    project: "Объекттин жүрүшү",
    accepted: "Кабыл алынды",
    none: "Эсептелген жок",
    empty: "План жок",
    floor: "Кабаттын жүрүшү",
    due: "Мөөнөт",
    details: "Аймактар боюнча иштер",
  },
};
type Context = { plan: Plan; language: keyof typeof labels };
export function Summary({
  ctx,
  lines,
  title,
}: {
  ctx: Context;
  lines: Lines;
  title: string;
}) {
  const l = labels[ctx.language];
  const groups = new Map<string, Lines>();
  for (const line of lines) {
    const group = groups.get(line.workTypeId) ?? [];
    group.push(line);
    groups.set(line.workTypeId, group);
  }
  return (
    <div className={s.progressBox}>
      <strong>
        {title}
        {groups.size !== 1 && " · " + (groups.size ? l.none : l.empty)}
      </strong>
      {[...groups].map(([id, items]) => {
        const w = ctx.plan.works.find((x) => x.id === id);
        const name =
          ctx.language === "ky" ? (w?.labelKy ?? w?.label) : w?.label;
        const unit = ctx.plan.units.find((x) => x.id === w?.unitId)?.symbol;
        const result = measure(items);
        return (
          <div key={id} className={s.metric}>
            <div>
              <span>{name}</span>
              <strong data-percent={result?.percent}>
                {result?.percent ?? l.none}
              </strong>
            </div>
            {result && (
              <>
                <progress
                  aria-label={title + " · " + name}
                  value={Number(result.percent.slice(0, -1).replace(",", "."))}
                  max={100}
                />
                <small>
                  {l.accepted} · {result.accepted} / {result.quantity} {unit}
                </small>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function Details({
  ctx,
  zones,
  byZone,
  crews,
  legend,
  today,
}: {
  ctx: Context;
  zones: NodeRow[];
  byZone: Map<string, Lines>;
  crews: Crew;
  legend: string[];
  today: string;
}) {
  const l = labels[ctx.language];
  return (
    <div className={s.matrixZones} data-floor-detail="">
      <h3>{l.details}</h3>
      {zones.map((z) => {
        const lines = byZone.get(z.id) ?? [];
        const status = phase(lines, crews.rows, today);
        return (
          <details key={z.id} data-zone-detail={z.id}>
            <summary>
              <strong>{z.label}</strong> ·{" "}
              <span data-plan={status}>{legend[status]}</span>
            </summary>
            {lines.map((line) => (
              <div className={s.zoneLine} key={line.id}>
                <Summary
                  ctx={ctx}
                  lines={[line]}
                  title={l.due + " · " + displayDate(line.deadline)}
                />
                {crews.render(line.id)}
              </div>
            ))}
            {!lines.length && <small>{l.empty}</small>}
          </details>
        );
      })}
    </div>
  );
}
export { labels as progressLabels };
