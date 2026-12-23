import { useState } from "react";
import type { access } from "../login/auth-request";
import s from "../catalog/catalog.module.css";
type Command = Parameters<typeof access.writeStorage>[0];
type Page = Extract<
  Awaited<ReturnType<typeof access.queryStorage>>,
  { ok: true }
>["data"];
const ru = {
  title: "Полная инвентаризация",
  due: "Следующая проверка",
  cycle: "Интервал в днях",
  date: "Первая проверка",
  doc: "Номер документа",
  reason: "Основание и результаты сверки",
  confirm: "Подтверждаю данные",
  history: "Журнал проверок",
  zone: "Место хранения",
  action: "Действие",
  save: "Сохранить",
  mode: "Вид проверки",
  done: "Проверено мест",
  PLAN_COUNT: "Настроить график",
  START_COUNT: "Начать проверку",
  LOCK_ZONE: "Начать пересчёт",
  INTERRUPT_ZONE: "Прервать пересчёт",
  COUNT_ZONE: "Зафиксировать факт",
  ABORT_COUNT: "Отменить проверку",
  CONFIRM_COUNT: "Подтвердить результаты",
  PERIODIC: "По графику",
  OPENING: "Начальные остатки",
  CLOSURE: "Закрытие",
  HANDOVER: "Смена ответственного",
  DISPUTE: "Спорная операция",
  PLANNED: "Ожидает проверки",
  COUNTING: "Идёт пересчёт",
  ABORTED: "Прервано",
  RECOUNT: "Остатки изменились, пересчитайте",
  RECONCILING: "Требуется сверка",
  COUNTED: "Проверено",
  actual: "Факт",
  expected: "По учёту",
  diff: "Разница",
  pending: "Заявленный расход",
  add: "Добавить находку",
  remove: "Убрать",
  material: "Материал",
  asset: "Идентификатор экземпляра",
  help: "Сверьте перемещения и отчёт о расходе. Для корректировки нужен отдельный акт. Затем пересчитайте место.",
  blind:
    "Укажите фактическое количество каждой позиции, включая нули. Для транзита сверьте документы и место. До окончания пересчёта физические движения здесь заблокированы.",
  empty: "Нет текущей проверки",
  waiting: "Ожидает независимого подтверждения",
  review: "Проверьте документ и все места перед подтверждением.",
  saved: "Инвентаризация обновлена",
};
const ky: typeof ru = {
  title: "Толук инвентаризация",
  due: "Кийинки текшерүү",
  cycle: "Аралык, күн",
  date: "Биринчи текшерүү",
  doc: "Документтин номери",
  reason: "Негизи жана салыштыруунун жыйынтыгы",
  confirm: "Маалыматты ырастайм",
  history: "Текшерүү журналы",
  zone: "Сактоо жайы",
  action: "Аракет",
  save: "Сактоо",
  mode: "Текшерүүнүн түрү",
  done: "Текшерилген жайлар",
  PLAN_COUNT: "Графикти жөндөө",
  START_COUNT: "Текшерүүнү баштоо",
  LOCK_ZONE: "Саноону баштоо",
  INTERRUPT_ZONE: "Саноону токтотуу",
  COUNT_ZONE: "Иш жүзүндөгү санды сактоо",
  ABORT_COUNT: "Текшерүүнү жокко чыгаруу",
  CONFIRM_COUNT: "Жыйынтыгын ырастоо",
  PERIODIC: "График боюнча",
  OPENING: "Баштапкы калдыктар",
  CLOSURE: "Жабуу",
  HANDOVER: "Жооптуу адам алмашты",
  DISPUTE: "Талаштуу операция",
  PLANNED: "Текшерүүнү күтөт",
  COUNTING: "Саналууда",
  ABORTED: "Токтотулду",
  RECOUNT: "Калдык өзгөрдү, кайра санаңыз",
  RECONCILING: "Салыштыруу керек",
  COUNTED: "Текшерилди",
  actual: "Иш жүзүндө",
  expected: "Эсепте",
  diff: "Айырма",
  pending: "Билдирилген чыгым",
  add: "Табылганды кошуу",
  remove: "Алып салуу",
  material: "Материал",
  asset: "Нусканын идентификатору",
  help: "Кыймылдарды жана чыгым отчётун салыштырыңыз. Оңдоо үчүн өзүнчө акт керек. Андан кийин кайра санаңыз.",
  blind:
    "Ар бир позициянын санын, анын ичинде нөлдү да көрсөтүңүз. Жолдогу жүктүн документтерин жана ордун салыштырыңыз. Санак бүткөнчө бул жерде кыймылга тыюу салынат.",
  empty: "Учурда текшерүү жок",
  waiting: "Көз карандысыз ырастоону күтөт",
  review: "Ырастоодон мурун документти жана бардык жайларды текшериңиз.",
  saved: "Инвентаризация жаңыртылды",
};
export const countCopy = { ru, ky };
const modes = [
  "PERIODIC",
  "OPENING",
  "HANDOVER",
  "CLOSURE",
  "DISPUTE",
] as const;
export function Counts({
  language,
  tenantId,
  warehouseId,
  data,
  send,
}: {
  language: keyof typeof countCopy;
  tenantId: string;
  warehouseId: string;
  data: Page;
  send: (cmd: Command) => void;
}) {
  const [action, setAction] = useState("");
  const [extra, setExtra] = useState<{ key: string; material: string }[]>([]);
  const l = countCopy[language],
    c = data.counts.find((x) => x.warehouseId === warehouseId);
  if (!c) return null;
  const active = c.zones.find((x) => x.stage === "COUNTING"),
    done = c.zones.filter((x) => x.stage === "COUNTED").length,
    ready = done > 0 && done === c.zones.length;
  const label = (k: string) => l[k as keyof typeof l] ?? k;
  const actions: string[] = [];
  if (!c.sessionId) {
    if (data.director) actions.push("PLAN_COUNT");
    if (c.canCount) actions.push("START_COUNT");
  } else {
    if (ready && c.canConfirm) actions.push("CONFIRM_COUNT");
    if (c.canCount)
      actions.push(
        ...(active ? ["COUNT_ZONE", "INTERRUPT_ZONE"] : ["LOCK_ZONE"]),
        "ABORT_COUNT",
      );
  }
  return (
    <details className={s.equipment}>
      <summary>{l.title}</summary>
      {c.due && (
        <p>
          <b>
            {l.due} · {c.due.split("-").reverse().join(".")}
          </b>
          <br />
          {l.cycle} · {c.intervalDays}
        </p>
      )}
      {c.mode ? (
        <>
          <p>
            {label(c.mode)} · {c.document}
          </p>
          <strong>
            {l.done} · {done} / {c.zones.length}
          </strong>
          {ready && <p>{l.waiting}</p>}
        </>
      ) : (
        <p>{l.empty}</p>
      )}
      {c.zones.map((z) => (
        <section key={z.locationId}>
          <p>
            <b>{z.name}</b> · {label(z.stage)}
          </p>
          {z.stage === "RECONCILING" && <p>{l.help}</p>}
          {z.lines.map(
            (x, i) =>
              x.actual !== null && (
                <p key={i}>
                  {x.name} · {x.unit} {x.assetId}
                  <br />
                  {l.actual} · {x.actual}
                  {c.mode !== "OPENING" && (
                    <>
                      <br />
                      {l.expected} · {x.expected} · {l.diff} · {x.difference}
                      {x.pending && /[1-9]/.test(x.pending) && (
                        <>
                          <br />
                          {l.pending} · {x.pending}
                        </>
                      )}
                    </>
                  )}
                </p>
              ),
          )}
        </section>
      ))}
      {actions.length > 0 && (
        <label>
          {l.action}
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setExtra([]);
            }}
          >
            <option value="">—</option>
            {actions.map((a) => (
              <option value={a} key={a}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
      )}
      {action && actions.includes(action) && (
        <form
          key={action}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const value = (k: string) => String(f.get(k) ?? "").trim();
            const base = {
              tenantId,
              warehouseId,
              expectedVersion: c.version,
              commandKey: crypto.randomUUID(),
              confirmed: true as const,
              document: value("doc"),
              reason: value("reason"),
            };
            switch (action) {
              case "PLAN_COUNT":
                send({
                  ...base,
                  kind: action,
                  firstDue: value("due"),
                  intervalDays: Number(value("interval")),
                });
                break;
              case "START_COUNT":
                send({
                  ...base,
                  kind: action,
                  mode: modes.find((m) => m === value("mode")) ?? "PERIODIC",
                });
                break;
              case "ABORT_COUNT":
              case "CONFIRM_COUNT":
                send({ ...base, kind: action });
                break;
              case "LOCK_ZONE":
              case "INTERRUPT_ZONE":
                send({
                  ...base,
                  kind: action,
                  locationId: active?.locationId ?? value("zone"),
                });
                break;
              case "COUNT_ZONE":
                if (active)
                  send({
                    ...base,
                    kind: action,
                    locationId: active.locationId,
                    lines: [
                      ...active.lines.map(({ materialId, assetId }, i) => ({
                        materialId,
                        assetId,
                        actual: value("q" + i).replace(",", "."),
                      })),
                      ...extra.map((x) => ({
                        materialId: x.material,
                        assetId: value("id" + x.key) || null,
                        actual: value(x.key).replace(",", "."),
                      })),
                    ],
                  });
                break;
            }
          }}
        >
          {action === "PLAN_COUNT" && (
            <>
              <label>
                {l.date}
                <input
                  type="date"
                  name="due"
                  required
                  defaultValue={c.due ?? ""}
                />
              </label>
              <label>
                {l.cycle}
                <input
                  type="number"
                  min="1"
                  max="36500"
                  name="interval"
                  required
                  defaultValue={c.intervalDays ?? ""}
                />
              </label>
            </>
          )}
          {action === "START_COUNT" && (
            <label>
              {l.mode}
              <select name="mode">
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {l[m]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {action === "LOCK_ZONE" && (
            <label>
              {l.zone}
              <select name="zone" required defaultValue="">
                <option value="">—</option>
                {c.zones.map((z) => (
                  <option key={z.locationId} value={z.locationId}>
                    {z.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {action === "COUNT_ZONE" && active && (
            <>
              <p>
                {active.name} · {l.blind}
              </p>
              {active.lines.map((x, i) => (
                <label key={i}>
                  {x.name} · {x.unit} {x.assetId}
                  <input name={"q" + i} inputMode="decimal" required />
                </label>
              ))}
              {extra.map((x) => (
                <div key={x.key}>
                  <label>
                    {l.material}
                    <select
                      required
                      value={x.material}
                      onChange={(e) =>
                        setExtra(
                          extra.map((v) =>
                            v.key === x.key
                              ? { ...v, material: e.target.value }
                              : v,
                          ),
                        )
                      }
                    >
                      <option value="">—</option>
                      {data.countMaterials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.unit}
                        </option>
                      ))}
                    </select>
                  </label>
                  {data.countMaterials.find((m) => m.id === x.material)
                    ?.individual && (
                    <label>
                      {l.asset}
                      <input name={"id" + x.key} required />
                    </label>
                  )}
                  <label>
                    {l.actual}
                    <input name={x.key} inputMode="decimal" required />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExtra(extra.filter((v) => v.key !== x.key))
                    }
                  >
                    {l.remove}
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setExtra([
                    ...extra,
                    { key: crypto.randomUUID(), material: "" },
                  ])
                }
              >
                {l.add}
              </button>
            </>
          )}
          {action === "CONFIRM_COUNT" && <p>{l.review}</p>}
          <label>
            {l.doc}
            <input required name="doc" maxLength={160} />
          </label>
          <label>
            {l.reason}
            <input required name="reason" maxLength={160} />
          </label>
          <label>
            <input type="checkbox" required />
            {l.confirm}
          </label>
          <button type="submit">{l.save}</button>
        </form>
      )}
      {c.history.length > 0 && (
        <details>
          <summary>{l.history}</summary>
          <ol>
            {c.history.map((h, i) => (
              <li key={i}>
                <b>{label(h.kind)}</b> · {h.location} {h.document}
                <p>
                  {h.at} · {h.actor} · {h.reason}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </details>
  );
}
