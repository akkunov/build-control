import type {
  brigadePage,
  brigadeCommand,
} from "@build-control/contracts/access";
import s from "./review.module.css";

export const defectLabels = {
  ru: {
    journal: "Журнал дефектов",
    extra: "Дополнительный объём",
    due: "Срок исправления",
    photo: "Фото замечания",
    proof: "Фото исправления",
    attached: "Фото загружено",
    critical: "Критический риск",
    urgent:
      "Не ждите уведомления. Немедленно сообщите ответственному за безопасность.",
    action: "Какие меры уже приняты",
    overdue: "Просрочено",
    OPEN: "На исправлении",
    CHECK: "Повторная проверка",
    CLOSED: "Проверено и закрыто",
    REPLACED: "Остаток возвращён повторно",
    request: "Запросить дополнительный объём",
    qty: "Дополнительный объём",
    reason: "Обоснование",
    approve: "Утвердить новую версию плана",
    decline: "Отклонить",
    approved: "Утверждено · версия плана",
    rejected: "Отклонено",
    waiting: "У директора",
    stale: "План изменён. Отклоните запрос и запросите объём заново.",
    notice:
      "После утверждения назначьте дополнительный объём отдельным заданием.",
    unknown: "Срок не указан",
    revision: "Изменение плана",
    respond: "Решение директора",
    open: "Открыть историю задания",
    pending: "Ожидают решения",
  },
  ky: {
    journal: "Кемчиликтер журналы",
    extra: "Кошумча көлөм",
    due: "Оңдоо мөөнөтү",
    photo: "Кемчиликтин сүрөтү",
    proof: "Оңдоонун сүрөтү",
    attached: "Сүрөт жүктөлдү",
    critical: "Олуттуу коркунуч",
    urgent:
      "Билдирүүнү күтпөңүз. Коопсуздукка жооптуу адамга дароо кабарлаңыз.",
    action: "Көрүлгөн чаралар",
    overdue: "Мөөнөтү өттү",
    OPEN: "Оңдоодо",
    CHECK: "Кайра текшерүү",
    CLOSED: "Текшерилип жабылды",
    REPLACED: "Калдык кайра кайтарылды",
    request: "Кошумча көлөм суроо",
    qty: "Кошумча көлөм",
    reason: "Негиздеме",
    approve: "Пландын жаңы версиясын бекитүү",
    decline: "Четке кагуу",
    approved: "Бекитилди · план версиясы",
    rejected: "Четке кагылды",
    waiting: "Директордо",
    stale: "План өзгөрдү. Суроону четке кагып, көлөмдү кайра сураңыз.",
    notice: "Бекитилгенден кийин кошумча көлөмдү өзүнчө тапшырыңыз.",
    unknown: "Мөөнөт көрсөтүлгөн эмес",
    revision: "Планды өзгөртүү",
    respond: "Директордун чечими",
    open: "Тапшырманын тарыхын ачуу",
    pending: "Чечим күтүлүүдө",
  },
};
type Task = ReturnType<typeof brigadePage.parse>["tasks"][number];
export function urgent(t: Task) {
  return t.defects.some(
    (d) => d.action && (d.status === "OPEN" || d.status === "CHECK"),
  );
}
export function Journal({
  task: t,
  tenantId,
  l,
  role,
  save,
  photo,
}: {
  task: Task;
  tenantId: string;
  l: typeof defectLabels.ru;
  role: "DIR" | "BRG" | "ENG";
  save: (c: ReturnType<typeof brigadeCommand.parse>) => void;
  photo: (parent: string, id: string) => void;
}) {
  const key = {
    tenantId,
    projectId: t.projectId,
    assignmentId: t.id,
    brigadeId: t.brigadeId,
    expectedVersion: t.version,
  };
  return (
    <>
      {t.defects.map((d) => (
        <section
          className={s.record}
          data-critical={!!d.action && ["OPEN", "CHECK"].includes(d.status)}
          key={d.id}
          data-defect={d.status}
        >
          <header>
            <strong>
              {l[d.status]} · {d.quantity} {t.unit}
            </strong>
            <span>
              {d.overdue && l.overdue + " · "}
              {d.due ? l.due + " · " + d.due : l.unknown}
            </span>
          </header>
          <p>{d.reason}</p>
          {d.action && (
            <p>
              <strong>
                {l.critical} · {l.action}
              </strong>{" "}
              — {d.action}
            </p>
          )}
          {d.photo && (
            <button type="button" onClick={() => photo(d.id, d.photo!)}>
              {l.photo}
            </button>
          )}
        </section>
      ))}
      {t.extras.map((x) => (
        <section
          key={x.id}
          className={s.record}
          data-extra={x.note === null ? "pending" : "decided"}
        >
          <header>
            <strong>
              {l.extra} · +{x.quantity} {t.unit}
            </strong>
            <span>
              {x.note === null
                ? l.waiting
                : x.revision
                  ? l.approved + " " + x.revision
                  : l.rejected}
            </span>
          </header>
          <p>
            {x.requester} · {x.reason}
          </p>
          <p>
            {l.revision} · {x.plan} → {x.next} {t.unit}
          </p>
          {x.note ? (
            <p>
              {l.respond} · {x.note}
            </p>
          ) : (
            role === "DIR" && (
              <form
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const submit = (ev.nativeEvent as SubmitEvent).submitter;
                  if (!(submit instanceof HTMLButtonElement)) return;
                  save({
                    ...key,
                    kind: "DECIDE_EXTRA",
                    commandKey: crypto.randomUUID(),
                    requestId: x.id,
                    approve: submit.value === "yes",
                    reason: String(
                      new FormData(ev.currentTarget).get("reason"),
                    ),
                  });
                }}
              >
                <p>{x.stale ? l.stale : l.notice}</p>
                <label>
                  {l.reason}
                  <input name="reason" required maxLength={500} />
                </label>
                <div className={s.tabs}>
                  <button disabled={x.stale} value="yes">
                    {l.approve}
                  </button>
                  <button value="no">{l.decline}</button>
                </div>
              </form>
            )
          )}
        </section>
      ))}
      {role !== "DIR" && !t.extras.some((x) => x.note === null) && (
        <details className={s.request}>
          <summary>{l.request}</summary>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const v = new FormData(ev.currentTarget);
              save({
                ...key,
                kind: "REQUEST_EXTRA",
                commandKey: crypto.randomUUID(),
                as: role,
                quantity: String(v.get("amount")).replace(",", "."),
                reason: String(v.get("reason")),
              });
            }}
          >
            <label>
              {l.qty} · {t.unit}
              <input
                required
                name="amount"
                inputMode="decimal"
                maxLength={128}
              />
            </label>
            <label>
              {l.reason}
              <input required name="reason" maxLength={500} />
            </label>
            <button>{l.request}</button>
          </form>
        </details>
      )}
    </>
  );
}
