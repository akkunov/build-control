import { displayDate } from "../date-field";
import { useEffect, useState } from "react";
import { access } from "../login/auth-request";
import s from "./projects.module.css";
type Page = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"];
type Job = Page["tasks"][number] & { leader?: string | undefined };
const words = {
  ru: {
    heading: "Исполнители работ",
    leader: "Бригадир",
    ASSIGNED: "Назначено",
    ACKNOWLEDGED: "Получено",
    IN_PROGRESS: "В работе",
    problem: "Препятствие",
    loading: "Загрузка заданий…",
    error: "Не удалось загрузить исполнителей",
    empty: "Бригада пока не назначена",
    retry: "Обновить задания",
  },
  ky: {
    heading: "Ишти аткаруучулар",
    leader: "Бригадир",
    ASSIGNED: "Дайындалды",
    ACKNOWLEDGED: "Кабыл алынды",
    IN_PROGRESS: "Иш жүрүүдө",
    problem: "Тоскоолдук",
    loading: "Тапшырмалар жүктөлүүдө…",
    error: "Аткаруучулар жүктөлгөн жок",
    empty: "Бригада дайындала элек",
    retry: "Тапшырмаларды жаңыртуу",
  },
};
async function read(tenantId: string, projectId: string, signal: AbortSignal) {
  const leaders = new Map<string, string>(),
    tasks: Page["tasks"] = [];
  let after: string | undefined;
  for (;;) {
    const result: Awaited<ReturnType<typeof access.queryBrigades>> =
      await access.queryBrigades(
        { tenantId, projectId, ...(after ? { after } : {}) },
        signal,
      );
    if (!result.ok) throw Error();
    const { tasks: batch, crews } = result.data;
    const end = [batch, crews]
      .flatMap((a) => (a.length === 50 ? [a[49]!.id] : []))
      .sort()[0];
    for (const c of crews) if (!end || c.id <= end) leaders.set(c.id, c.leader);
    tasks.push(
      ...batch.filter((t) => (!end || t.id <= end) && /[1-9]/.test(t.quantity)),
    );
    if (!end) break;
    after = end;
  }
  const byLine = new Map<string, Job[]>();
  for (const task of tasks) {
    const list = byLine.get(task.lineId) ?? [];
    list.push({ ...task, leader: leaders.get(task.brigadeId) });
    byLine.set(task.lineId, list);
  }
  return byLine;
}
export function usePerformers(
  tenantId: string,
  projectId: string,
  ky: boolean,
) {
  const [rows, set] = useState<Map<string, Job[]>>(),
    [failed, fail] = useState(false),
    [epoch, reload] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    void read(tenantId, projectId, ac.signal)
      .then((r) => {
        if (!ac.signal.aborted) set(r);
      })
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    return () => ac.abort();
  }, [tenantId, projectId, epoch]);
  const l = ky ? words.ky : words.ru;
  const refresh = (
    <button
      type="button"
      onClick={() => {
        set(undefined);
        fail(false);
        reload((v) => v + 1);
      }}
    >
      {l.retry}
    </button>
  );
  function render(lineId?: string) {
    if (!rows) return <small>{failed ? l.error : l.loading}</small>;
    const jobs = lineId ? (rows.get(lineId) ?? []) : [...rows.values()].flat();
    return jobs.length ? (
      <div className={s.performers}>
        {jobs.map((t) => (
          <div key={t.id} data-performer={t.id}>
            {!lineId && (
              <strong>
                {ky ? (t.workKy ?? t.work) : t.work} · {t.zone}
              </strong>
            )}
            <div>
              <strong>{t.brigade}</strong>
              {t.leader && (
                <span>
                  {" "}
                  · {l.leader} · {t.leader}
                </span>
              )}
            </div>
            <div>
              {t.segment} · {t.quantity} {t.unit} · {displayDate(t.deadline)}
            </div>
            <span className={s.badge}>{l[t.state]}</span>
            {t.obstacle && (
              <p>
                {l.problem} · {t.obstacle}
              </p>
            )}
          </div>
        ))}
      </div>
    ) : (
      <small>{l.empty}</small>
    );
  }
  return { render, refresh, l, rows, failed };
}
export function Performers({
  tenantId,
  projectId,
  language,
}: {
  tenantId: string;
  projectId: string;
  language: keyof typeof words;
}) {
  const { render, refresh, l } = usePerformers(
    tenantId,
    projectId,
    language === "ky",
  );
  return (
    <section className={s.card}>
      <div className={s.heading}>
        <h2>{l.heading}</h2>
        {refresh}
      </div>
      {render()}
    </section>
  );
}
