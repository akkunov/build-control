import Link from "next/link";
import { useState } from "react";
import { Button } from "@build-control/ui";
import type { FormProps, Project, Query } from "./projects";
import s from "./projects.module.css";
const groups = [
  "WORK",
  "REQUEST",
  "HOLD",
  "TRANSIT",
  "STOCK",
  "ASSET",
  "EXCEPTION",
  "COUNT",
] as const;
export const closureLabels = {
  ru: {
    review: "Проверка перед закрытием",
    obstacles: "Препятствия",
    transit: "В пути",
    transfer: "Транзит",
    inventory: "Инвентаризация",
    counts: "Сверки",
    warning:
      "Устраните оставшиеся препятствия и повторите проверку. Проведённые операции сохранятся.",
    checkWork: "Проверить работы и дефекты",
    matrix: "Открыть шахматку",
    title: "Закрытие объекта",
    closed: "Объект закрыт",
    blocked: "Закрытие недоступно",
    ready: "Можно закрыть объект",
    ok: "Выполнено",
    refresh: "Проверить снова",
    open: "Открыть раздел",
    confirm:
      "Подтверждаю закрытие объекта. После закрытия движения и изменения будут запрещены.",
    close: "Закрыть объект",
    info: "Объект доступен только для чтения. История сохранена.",
    count:
      "После последнего движения нужна подтверждённая полная инвентаризация для закрытия. Проверьте все склады объекта.",
    missing: "Нет склада объекта для итоговой сверки",
    WORK: "Работы и дефекты",
    REQUEST: "Заявки",
    HOLD: "Резервы и неподтверждённый расход",
    TRANSIT: "Передачи и транзит",
    STOCK: "Остатки материалов",
    ASSET: "Возвратное оборудование",
    EXCEPTION: "Расхождения, карантин и ремонт",
    COUNT: "Итоговая инвентаризация",
  },
  ky: {
    review: "Жабуу алдындагы текшерүү",
    obstacles: "Тоскоолдуктар",
    transit: "Жолдо",
    transfer: "Транзит",
    inventory: "Инвентаризация",
    counts: "Салыштыруулар",
    warning:
      "Калган тоскоолдуктарды жоюп, кайра текшериңиз. Аткарылган операциялар сакталат.",
    checkWork: "Иштерди жана кемчиликтерди текшерүү",
    matrix: "Шахматканы ачуу",
    title: "Объектти жабуу",
    closed: "Объект жабылды",
    blocked: "Объектти жабууга болбойт",
    ready: "Объектти жабууга болот",
    ok: "Аткарылды",
    refresh: "Кайра текшерүү",
    open: "Бөлүмдү ачуу",
    confirm:
      "Объектти жабууну ырастайм. Жабылгандан кийин кыймылдарга жана өзгөртүүлөргө тыюу салынат.",
    close: "Объектти жабуу",
    info: "Объектти окууга гана болот. Тарых сакталды.",
    count:
      "Акыркы кыймылдан кийин жабуу үчүн толук инвентаризация тастыкталышы керек. Объекттин бардык кампаларын текшериңиз.",
    missing: "Жыйынтык текшерүү үчүн объекттин кампасы жок",
    WORK: "Иштер жана кемчиликтер",
    REQUEST: "Өтүнмөлөр",
    HOLD: "Резервдер жана ырасталбаган чыгым",
    TRANSIT: "Өткөрүүлөр жана транзит",
    STOCK: "Материалдардын калдыктары",
    ASSET: "Кайтарылуучу жабдуулар",
    EXCEPTION: "Айырмалар, карантин жана оңдоо",
    COUNT: "Жыйынтык инвентаризация",
  },
};
export function Closure({
  tenant,
  language,
  project,
  closure,
  send,
  refresh,
}: {
  tenant: string;
  language: keyof typeof closureLabels;
  project: Project;
  closure: NonNullable<Query["closure"]>;
  send: FormProps["send"];
  refresh: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const l = closureLabels[language],
    ready = closure.state === "READY_TO_CLOSE";
  const warehouse = closure.blockers.find(
    (b) => b.category === "COUNT" && b.label,
  )?.source;
  const clear = groups.filter(
    (k) => !closure.blockers.some((b) => b.category === k),
  ).length;
  return (
    <section className={s.closure} data-closure="" aria-label={l.title}>
      <header>
        <h2>{l.title}</h2>
        <small>{l.review}</small>
      </header>
      <dl className={s.closureStats}>
        {(
          [
            ["WORK", l.WORK],
            ["TRANSIT", l.transit],
            ["COUNT", l.counts],
          ] as const
        ).map(([key, label]) => (
          <div className={s.card} key={key}>
            <dt>{label}</dt>
            <dd>{closure.blockers.filter((b) => b.category === key).length}</dd>
          </div>
        ))}
      </dl>
      <div className={s.closureBody}>
        <div className={s.card}>
          <h3>{l.obstacles}</h3>
          {groups.map((k) => {
            const rows = closure.blockers.filter((b) => b.category === k);
            if (!rows.length) return null;
            return (
              <details key={k} open={rows.length <= 3} className={s.stopRow}>
                <summary>
                  {l[k]} · {rows.length}
                </summary>
                {k === "COUNT" && <p>{l.count}</p>}
                {rows.map((r, i) => (
                  <div key={k + i} className={s.checkRow}>
                    <span>{r.label || l.missing}</span>
                    <Link
                      prefetch={false}
                      href={
                        k === "WORK"
                          ? "/brigades"
                          : (k === "COUNT" || k === "STOCK" || k === "ASSET"
                              ? "/storage"
                              : "/requests") +
                            "?tenant=" +
                            tenant +
                            "&source=" +
                            r.source +
                            "&group=" +
                            k
                      }
                    >
                      {l.open}
                    </Link>
                  </div>
                ))}
              </details>
            );
          })}
          <details className={s.completed}>
            <summary>
              {l.ok} · {clear} / {groups.length}
            </summary>
            {groups
              .filter((k) => !closure.blockers.some((b) => b.category === k))
              .map((k) => (
                <div key={k} className={s.checkRow}>
                  <span>{l[k]}</span>
                  <small>✓ {l.ok}</small>
                </div>
              ))}
          </details>
          <nav aria-label={l.title} className={s.closureLinks}>
            <Link
              prefetch={false}
              className={s.workLink}
              href={`/requests?tenant=${tenant}&group=TRANSIT`}
            >
              {l.transfer}
            </Link>
            <Link
              prefetch={false}
              className={s.workLink}
              href={`/storage?tenant=${tenant}&group=COUNT${warehouse ? "&source=" + warehouse : ""}`}
            >
              {l.inventory}
            </Link>
          </nav>
        </div>
        <div className={s.card}>
          <h3>{ready ? l.ready : l.blocked}</h3>
          <small>{project.name}</small>
          {!ready && <p className={s.closureWarning}>{l.warning}</p>}
          {closure.blockers.some((b) => b.category === "WORK") && (
            <Link prefetch={false} className={s.workLink} href="/brigades">
              {l.checkWork}
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setConfirm(false);
              refresh();
            }}
          >
            {l.refresh}
          </button>
          {ready && (
            <div className={s.row}>
              <label>
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={(e) => setConfirm(e.target.checked)}
                />{" "}
                {l.confirm}
              </label>
              <Button
                disabled={!confirm}
                onClick={() =>
                  send({
                    kind: "CLOSE_PROJECT",
                    projectId: project.id,
                    expectedVersion: project.version,
                    confirmed: true,
                  })
                }
              >
                {l.close}
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
