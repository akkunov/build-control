import Link from "next/link";
import { DirectorDetail } from "../director-detail";
import { useTransferJournal } from "./use-transfer-journal";
import s from "./requests.module.css";

const ru = {
  title: "Расхождения по материалам",
  all: "Остальные дела",
  queue: "Требуют решения",
  empty: "Нет дел для рассмотрения",
  refresh: "Обновить реестр",
  retry: "Повторить действие",
  busy: "Загрузка…",
  saved: "Действие зарегистрировано",
  stale:
    "Действие отклонено. Проверьте права и актуальность данных. Если остаток изменился, верните дело на проверку.",
  error: "Не удалось получить ответ. Обновите реестр.",
  SHORTAGE: "Недостача",
  DAMAGE: "Повреждение",
  SURPLUS: "Излишек",
  DOCUMENT: "Ошибка документа",
  OPEN: "Открыто",
  INVESTIGATING: "На проверке",
  ESCALATED: "На решении директора",
  RESOLUTION_APPROVED: "Согласовано, ожидает проведения",
  RESOLVED: "Урегулировано",
  CLOSED: "Закрыто",
  WRITE_OFF: "Списать по акту",
  ADJUST: "Оприходовать излишек",
  FOUND: "Снять блокировку",
  QUARANTINE: "Передать в карантин",
  RELOCATE: "Переместить в найденную зону",
  REVERSE: "Исправить поступление",
  DISMISS: "Снять расхождение",
  reporter: "Заявитель",
  holder: "Ответственный",
  investigator: "Проверил",
  reviewer: "Проверяющий",
  independent: "Независимая проверка",
  unavailable: "Согласование недоступно. Требуется независимый проверяющий.",
  proposal: "Предложение",
  history: "История проверки",
  reason: "Обоснование",
  document: "Номер акта",
  confirm: "Данные и доказательства проверены",
  approve: "Согласовать",
  back: "Вернуть на проверку",
  post: "Провести по учёту",
  close: "Закрыть дело",
  warning:
    "Согласование не меняет остаток. Для изменения нужна отдельная проводка.",
  posting: "Проверьте количество и решение перед проведением.",
  another: "Нужен другой проверяющий",
  blocked: "Блокировка действует",
  inventory: "Инвентаризация",
  audit: "Журнал аудита",
  ASSIGN_REVIEWER: "Проверка назначена",
  assign: "Назначить",
  choose: "Выбрать проверяющего",
  conflict: "Конфликт полномочий",
  locked: "До решения по акту блокировка спорного количества сохраняется.",
  INVESTIGATE: "Проверка",
  APPROVE: "Согласовано",
  RETURN: "Возвращено",
  POST_CASE: "Проведено",
  CLOSE_CASE: "Закрыто",
};
const ky: typeof ru = {
  title: "Материалдар боюнча айырмачылыктар",
  all: "Башка иштер",
  queue: "Чечим талап кылынат",
  empty: "Карала турган иштер жок",
  refresh: "Реестрди жаңылоо",
  retry: "Кайталоо",
  busy: "Жүктөлүүдө…",
  saved: "Аракет катталды",
  stale:
    "Аракет четке кагылды. Укуктарды жана маалыматтарды текшериңиз. Калдык өзгөрсө, ишти текшерүүгө кайтарыңыз.",
  error: "Жооп алынган жок. Реестрди жаңылаңыз.",
  SHORTAGE: "Кем чыгуу",
  DAMAGE: "Бузулуу",
  SURPLUS: "Ашыкча материал",
  DOCUMENT: "Документтеги ката",
  OPEN: "Ачык",
  INVESTIGATING: "Текшерилүүдө",
  ESCALATED: "Директордун чечиминде",
  RESOLUTION_APPROVED: "Макулдашылды, эсепке алуу күтүлүүдө",
  RESOLVED: "Жөнгө салынды",
  CLOSED: "Жабылды",
  WRITE_OFF: "Акт боюнча эсептен чыгаруу",
  ADJUST: "Ашыкчаны киришке алуу",
  FOUND: "Бөгөттү алып салуу",
  QUARANTINE: "Карантинге өткөрүү",
  RELOCATE: "Табылган аймакка жылдыруу",
  REVERSE: "Кирешени оңдоо",
  DISMISS: "Айырмачылыкты алып салуу",
  reporter: "Билдирген",
  holder: "Жооптуу",
  investigator: "Текшерген",
  reviewer: "Текшерүүчү",
  independent: "Көз карандысыз текшерүү",
  unavailable: "Макулдашуу жеткиликсиз. Көз карандысыз текшерүүчү керек.",
  proposal: "Сунуш",
  history: "Текшерүү таржымалы",
  reason: "Негиздеме",
  document: "Акттын номери",
  confirm: "Маалыматтар жана далилдер текшерилди",
  approve: "Макулдашуу",
  back: "Текшерүүгө кайтаруу",
  post: "Эсепке алуу",
  close: "Ишти жабуу",
  warning: "Макулдашуу калдыкты өзгөртпөйт. Өзүнчө эсепке алуу керек.",
  posting: "Эсепке алуудан мурун санын жана чечимди текшериңиз.",
  another: "Башка текшерүүчү керек",
  blocked: "Бөгөт күчүндө",
  inventory: "Инвентаризация",
  audit: "Аудит журналы",
  ASSIGN_REVIEWER: "Текшерүү дайындалды",
  assign: "Дайындоо",
  choose: "Текшерүүчүнү тандоо",
  conflict: "Ыйгарым укуктардын кагылышы",
  locked: "Акт боюнча чечим чыкканга чейин талаштуу сан бөгөттө калат.",
  INVESTIGATE: "Текшерүү",
  APPROVE: "Макулдашылды",
  RETURN: "Кайтарылды",
  POST_CASE: "Эсепке алынды",
  CLOSE_CASE: "Жабылды",
};
export function Cases({
  tenantId,
  source,
  language,
}: {
  tenantId: string;
  language: string;
  source: string;
}) {
  const l = language === "ky" ? ky : ru;
  const { rows, busy, retry, notice, load } = useTransferJournal(tenantId);
  const cases = (rows?.cases ?? []).filter((r) => !source || r.id === source);
  const actionable = cases.filter(
    (r) =>
      r.assignedReviewer ||
      r.reviewers.length > 0 ||
      (r.resolution &&
        ["ADJUST", "REVERSE", "WRITE_OFF"].includes(r.resolution) &&
        (r.canApprove || r.canPost || r.stage === "RESOLVED")),
  );
  const rest = cases.filter((r) => !actionable.includes(r));
  function entry(r: (typeof cases)[number]) {
    const current = r.history.at(-1);
    const assignment = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          const fields = new FormData(e.currentTarget);
          const value = (key: string) => String(fields.get(key) ?? "").trim();
          void load({
            kind: "ASSIGN_REVIEWER",
            tenantId,
            caseId: r.id,
            expectedVersion: r.version,
            reviewerId: value("reviewerId"),
            reason: value("reason"),
            document: r.document,
            confirmed: true,
            commandKey: crypto.randomUUID(),
          });
        }}
      >
        <fieldset className={s.decision} disabled={busy}>
          <h3>{l.independent}</h3>
          <label>
            {l.reviewer}
            <select required name="reviewerId" defaultValue="">
              <option disabled value="">
                {l.choose}
              </option>
              {r.reviewers.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l.reason}
            <input required pattern=".*\S.*" maxLength={500} name="reason" />
          </label>
          <label>
            <input type="checkbox" required />
            {l.confirm}
          </label>
          <button type="submit">{l.assign}</button>
        </fieldset>
      </form>
    );
    return (
      <section
        className={s.info}
        key={r.id}
        ref={(node) => {
          if (
            node &&
            !node.dataset.revealed &&
            r.id === new URLSearchParams(window.location.search).get("source")
          ) {
            node.dataset.revealed = "1";
            node.scrollIntoView({ block: "center" });
          }
        }}
      >
        <h2>
          {l[r.category]} · {r.document}
        </h2>
        <strong>
          {r.material} · {r.quantity.replace(".", ",")} {r.unit}
        </strong>
        <p>
          {r.location} {r.target && " → " + r.target}
        </p>
        <p>{r.assignedReviewer ? l.INVESTIGATING : l[r.stage]}</p>
        <p>
          {r.reason} · {r.evidence}
        </p>
        <p>
          {l.reporter} · {r.reporter}
          <br />
          {l.holder} · {r.holder}
        </p>
        {(r.assignedReviewer ||
          r.reviewers.length > 0 ||
          (r.stage === "ESCALATED" && !r.canApprove)) && (
          <DirectorDetail
            language={language}
            title={
              r.assignedReviewer
                ? l.ASSIGN_REVIEWER
                : r.stage === "ESCALATED"
                  ? l.conflict
                  : l.reviewer
            }
            label={
              r.assignedReviewer
                ? l.ASSIGN_REVIEWER
                : r.stage === "ESCALATED"
                  ? l.conflict
                  : l.choose
            }
            subtitle={r.document + " · " + r.location}
            notice={busy ? l.busy : notice ? l[notice] : ""}
            left={
              <>
                <h2>{l.independent}</h2>
                <p>
                  <small>{l[r.category]}</small>
                  {r.material} · {r.quantity.replace(".", ",")} {r.unit}
                </p>
                <p>
                  <small>{l.holder}</small>
                  {r.holder}
                </p>
                {(r.assignedReviewer || r.investigator) && (
                  <p>
                    <small>{l.reviewer}</small>
                    {r.assignedReviewer ?? r.investigator}
                  </p>
                )}
                <p>{r.assignedReviewer ? l.INVESTIGATING : l[r.stage]}</p>
              </>
            }
          >
            {r.stage === "ESCALATED" ? (
              <>
                <h2>{l.another}</h2>
                <p role="alert">{l.unavailable}</p>
                <Link
                  prefetch={false}
                  href={
                    "/audit?tenant=" +
                    encodeURIComponent(tenantId) +
                    "&q=" +
                    encodeURIComponent(r.id)
                  }
                >
                  {l.audit}
                </Link>
              </>
            ) : (
              <>
                {r.assignedReviewer && (
                  <>
                    <h2>
                      {r.category === "SURPLUS" ? l.ASSIGN_REVIEWER : l.blocked}
                    </h2>
                    {r.category !== "SURPLUS" && <p>{l.locked}</p>}
                    <Link prefetch={false} href="/storage">
                      {l.inventory}
                    </Link>
                    <Link
                      prefetch={false}
                      href={
                        "/audit?tenant=" +
                        encodeURIComponent(tenantId) +
                        "&q=" +
                        encodeURIComponent(r.id)
                      }
                    >
                      {l.audit}
                    </Link>
                  </>
                )}
                {r.reviewers.length > 0 &&
                  (r.assignedReviewer ? (
                    <details>
                      <summary>{l.choose}</summary>
                      {assignment}
                    </details>
                  ) : (
                    assignment
                  ))}
              </>
            )}
          </DirectorDetail>
        )}
        {r.resolution && (
          <>
            <strong>
              {l.proposal} · {l[r.resolution]}
            </strong>
            {r.investigator && (
              <details className={s.review}>
                <summary>
                  {l.reviewer} · {r.investigator}
                </summary>
                <h3>{l.independent}</h3>
                <p>
                  {l.holder} · {r.holder}
                </p>
                <p>
                  {l.investigator} · {r.investigator}
                </p>
                <p>
                  {l.document} · {r.document}
                </p>
              </details>
            )}
            {r.originalId && <p>№ {r.originalId}</p>}
            {current && (
              <p>
                {current.reason}
                {current.evidence && <> · {current.evidence}</>}
              </p>
            )}
          </>
        )}
        {!!r.history.length && (
          <details>
            <summary>{l.history}</summary>
            <ol>
              {r.history.map((e, i) => (
                <li key={i}>
                  {e.at} · {e.actor} · {l[e.action]} · {e.document}
                  <p>
                    {e.resolution && l[e.resolution]} {e.reason}
                    {e.evidence && <> · {e.evidence}</>}
                  </p>
                </li>
              ))}
            </ol>
          </details>
        )}
        {(r.canApprove || r.canPost || r.stage === "RESOLVED") && (
          <form
            key={r.version}
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              const form = new FormData(e.currentTarget);
              const reason = String(form.get("reason") ?? "").trim(),
                document = String(form.get("document") ?? "").trim();
              if (!reason || !document) return;
              const payload = {
                tenantId,
                caseId: r.id,
                expectedVersion: r.version,
                commandKey: crypto.randomUUID(),
                reason,
                document,
                confirmed: true as const,
              };
              const submit = (e.nativeEvent as SubmitEvent).submitter;
              if (!submit) return;
              if (
                r.canApprove ||
                (r.canReturn && submit.getAttribute("value") === "return")
              )
                void load({
                  ...payload,
                  kind: "DECIDE_CASE",
                  approve: submit.getAttribute("value") === "approve",
                });
              else if (r.canPost) void load({ ...payload, kind: "POST_CASE" });
              else void load({ ...payload, kind: "CLOSE_CASE" });
            }}
          >
            <fieldset className={s.decision} disabled={busy}>
              {(r.canApprove || r.canPost) && (
                <p>{r.canApprove ? l.warning : l.posting}</p>
              )}
              <label>
                {l.document}
                <input
                  name="document"
                  required
                  pattern=".*\S.*"
                  maxLength={160}
                />
              </label>
              <label>
                {l.reason}
                <input
                  name="reason"
                  required
                  pattern=".*\S.*"
                  maxLength={500}
                />
              </label>
              <label>
                <input type="checkbox" required />
                {l.confirm}
              </label>
              {r.canApprove ? (
                <>
                  <button value="approve">{l.approve}</button>
                  <button value="return">{l.back}</button>
                </>
              ) : (
                <>
                  <button>{r.canPost ? l.post : l.close}</button>
                  {r.canReturn && <button value="return">{l.back}</button>}
                </>
              )}
            </fieldset>
          </form>
        )}
      </section>
    );
  }
  return (
    <details
      open={
        (typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("group") ===
            "EXCEPTION") ||
        undefined
      }
      className={s.transfers}
      onToggle={(e) => {
        if (e.currentTarget.open && !retry) void load();
      }}
    >
      <summary>{l.title}</summary>
      <button type="button" disabled={busy} onClick={() => void load()}>
        {l.refresh}
      </button>
      {retry && (
        <button type="button" disabled={busy} onClick={() => void load(retry)}>
          {l.retry}
        </button>
      )}
      <div role="status">{busy ? l.busy : notice ? l[notice] : null}</div>
      <h2>
        {l.queue} · {actionable.length}
      </h2>
      {!busy && !notice && !(source ? cases : actionable).length && (
        <p>{l.empty}</p>
      )}
      {source ? cases.map(entry) : actionable.map(entry)}
      {!source && !!rest.length && (
        <details
          open={
            (typeof window !== "undefined" &&
              rest.some(
                (r) =>
                  r.id === new URLSearchParams(location.search).get("source"),
              )) ||
            undefined
          }
        >
          <summary>
            {l.all} · {rest.length}
          </summary>
          {rest.map(entry)}
        </details>
      )}
    </details>
  );
}
