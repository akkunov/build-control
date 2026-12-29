import Link from "next/link";
import { DirectorDetail } from "../director-detail";
import { DateField } from "../date-field";
import { useState } from "react";
import type { useTransferJournal } from "../requests/use-transfer-journal";
type Journal = ReturnType<typeof useTransferJournal>;
type Row = NonNullable<Journal["rows"]>["equipment"][number];
const ru = {
  act: "Сервисный акт",
  equipment: "Оборудование",
  places: "Места хранения",
  UNASSESSED: "Нет заключения",
  FAULT: "Неисправность",
  QUARANTINE: "Карантин",
  SERVICE: "В сервисе",
  repair: "Ремонт оборудования",
  pendingService: "Ожидается заключение",
  AWAITING: "Ожидает проверки",
  FIT: "Годен",
  FAILED: "Не годен",
  REPORT_FAULT: "Сообщить о неисправности",
  SCHEDULE_INSPECTION: "Назначить проверку",
  INSPECT_ASSET: "Проверка",
  SEND_SERVICE: "Передача в сервис",
  RETURN_SERVICE: "Возврат из сервиса",
  RESTORE_ASSET: "Возврат в эксплуатацию",
  QUARANTINE_ASSET: "Перевод в карантин",
  block: "Эксплуатация запрещена",
  late: "Проверка просрочена",
  due: "Проверить до",
  history: "История обслуживания",
  action: "Действие",
  inspector: "Проверяющий",
  qualification: "Основание допуска проверяющего",
  document: "Номер документа",
  reason: "Основание или описание дефекта",
  confirm: "Подтверждаю запись",
  save: "Сохранить",
  pass: "Подтвердить пригодность",
  fail: "Признать негодным",
  next: "Следующая проверка",
};
const ky: typeof ru = {
  act: "Тейлөө актысы",
  equipment: "Жабдуулар",
  places: "Сактоо жайлары",
  UNASSESSED: "Корутунду жок",
  FAULT: "Бузулуу",
  QUARANTINE: "Карантин",
  SERVICE: "Тейлөөдө",
  repair: "Жабдууну оңдоо",
  pendingService: "Корутунду күтүлүүдө",
  AWAITING: "Текшерүүнү күтөт",
  FIT: "Жарактуу",
  FAILED: "Жараксыз",
  REPORT_FAULT: "Бузулуу жөнүндө билдирүү",
  SCHEDULE_INSPECTION: "Текшерүү дайындоо",
  INSPECT_ASSET: "Текшерүү",
  SEND_SERVICE: "Тейлөөгө берүү",
  RETURN_SERVICE: "Тейлөөдөн кайтаруу",
  RESTORE_ASSET: "Колдонууга кайтаруу",
  QUARANTINE_ASSET: "Карантинге өткөрүү",
  block: "Колдонууга тыюу салынат",
  late: "Текшерүү мөөнөтү өттү",
  due: "Текшерүү мөөнөтү",
  history: "Тейлөө таржымалы",
  action: "Аракет",
  inspector: "Текшерүүчү",
  qualification: "Текшерүүчүнүн ыйгарым укугунун негизи",
  document: "Документтин номери",
  reason: "Негизи же бузулуунун сүрөттөлүшү",
  confirm: "Жазууну ырастайм",
  save: "Сактоо",
  pass: "Жарактуулугун ырастоо",
  fail: "Жараксыз деп табуу",
  next: "Кийинки текшерүү",
};
const date = (v: string) => v.split("-").reverse().join(".");
export function History({
  events,
  language,
}: {
  events: Row["serviceHistory"];
  language: string;
}) {
  const l = language === "ky" ? ky : ru;
  if (!events.length) return null;
  return (
    <details>
      <summary>{l.history}</summary>
      <ol>
        {events.map((h, i) => (
          <li key={i}>
            <small>
              {h.at} · {h.document}
            </small>
            <p>
              <b>
                {h.kind === "REPORT_FAULT"
                  ? l.FAULT
                  : l[h.kind as keyof typeof l]}
                {h.passed !== null && " · " + (h.passed ? l.FIT : l.FAILED)}
              </b>{" "}
              · {h.location} · {h.actor}
            </p>
            <p>{h.reason}</p>
            {h.qualification && (
              <p>
                {h.inspector} · {h.qualification}
              </p>
            )}
            {h.due && (
              <p>
                {l.due} · {date(h.due)}
              </p>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
export function Maintenance({
  r,
  tenantId,
  language,
  load,
  busy,
}: {
  r: Row;
  tenantId: string;
  language: string;
  load: Journal["load"];
  busy: boolean;
}) {
  const l = language === "ky" ? ky : ru;
  const [action, setAction] = useState("");
  if (!r.condition || !r.assetId) return null;
  const assetId = r.assetId;
  return (
    <>
      <p>
        <b>{l[r.condition]}</b>
        {r.blocked && " · " + l.block}
      </p>
      {r.inspectionDue && (
        <p>
          <strong>
            {r.inspectionOverdue ? l.late : l.due} · {date(r.inspectionDue)}
          </strong>{" "}
          · {r.inspector}
        </p>
      )}
      {r.condition === "SERVICE" && (
        <DirectorDetail
          language={language}
          title={l.repair}
          subtitle={[r.name, r.number].join(" · ")}
          left={
            <>
              <h2>{l.act}</h2>
              {r.serviceHistory
                .filter((e) => e.kind === "SEND_SERVICE")
                .slice(-1)
                .map((e) => (
                  <div key={e.document}>
                    <p>{e.document}</p>
                    <p>
                      <small>{l.SEND_SERVICE}</small>
                      {e.at}
                    </p>
                    <p>{e.location}</p>
                    <p>{e.reason}</p>
                  </div>
                ))}
              <p>{l.SERVICE}</p>
            </>
          }
        >
          <h2>{l.pendingService}</h2>
          <p>{l.block}</p>
          <Link prefetch={false} href="/catalog">
            {l.equipment}
          </Link>
          <Link prefetch={false} href="/storage">
            {l.places}
          </Link>
        </DirectorDetail>
      )}
      <History events={r.serviceHistory} language={language} />
      <label>
        {l.action}
        <select
          disabled={busy}
          value={action}
          onChange={(e) => setAction(e.target.value)}
        >
          <option value="">—</option>
          <option value="fault">{l.REPORT_FAULT}</option>
          {r.inspectors.length > 0 && (
            <option value="schedule">{l.SCHEDULE_INSPECTION}</option>
          )}
          {r.canInspect && (
            <>
              <option value="fail">{l.fail}</option>
              {(r.kind === "QUARANTINE" ||
                !["FAULT", "FAILED", "SERVICE"].includes(r.condition)) && (
                <option value="pass">{l.pass}</option>
              )}
            </>
          )}
        </select>
      </label>
      {action && (
        <form
          key={action}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const value = (k: string) => String(f.get(k) ?? "").trim();
            const base = {
              assetId,
              tenantId,
              locationId: r.locationId,
              expectedVersion: r.technicalVersion,
              commandKey: crypto.randomUUID(),
              confirmed: true as const,
              document: value("doc"),
              reason: value("reason"),
            };
            if (action === "schedule")
              void load({
                ...base,
                kind: "SCHEDULE_INSPECTION",
                due: value("due"),
                inspectorId: value("person"),
                qualification: value("qualification"),
              });
            else if (action === "fault")
              void load({ ...base, kind: "REPORT_FAULT" });
            else
              void load({
                ...base,
                kind: "INSPECT_ASSET",
                passed: action === "pass",
                nextDue: action === "pass" ? value("due") : null,
              });
          }}
        >
          {action === "schedule" && (
            <>
              <label>
                {l.inspector}
                <select required name="person" defaultValue="">
                  <option value="">—</option>
                  {r.inspectors.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {l.qualification}
                <input
                  name="qualification"
                  required
                  pattern=".*\S.*"
                  maxLength={500}
                />
              </label>
            </>
          )}
          {(action === "schedule" || action === "pass") && (
            <label>
              {action === "pass" ? l.next : l.due}
              <DateField
                name="due"
                required
                max={
                  action === "schedule"
                    ? (r.inspectionDue ?? undefined)
                    : undefined
                }
              />
            </label>
          )}
          <label>
            {l.document}
            <input name="doc" required pattern=".*\S.*" maxLength={160} />
          </label>
          <label>
            {l.reason}
            <input name="reason" required pattern=".*\S.*" maxLength={500} />
          </label>
          <label>
            <input type="checkbox" required />
            {l.confirm}
          </label>
          <button disabled={busy} type="submit">
            {l.save}
          </button>
        </form>
      )}
    </>
  );
}
