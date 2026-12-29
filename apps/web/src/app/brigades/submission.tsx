import { ConfirmReview } from "./acceptance/confirm";
import type { Command } from "./use-assignment-actions";
import { reviewLabels } from "./board-labels";
import { DateField } from "../date-field";
import { ExpenseInput, type ExpenseDraft } from "./consumption";
import { useState, useRef, useEffect } from "react";
import { access, readSession, AuthInterruption } from "../login/auth-request";
import { attachmentClient } from "@build-control/api-client/attachments";
import { brigadeCommand } from "@build-control/contracts/access";
import { reportKey, clearReports } from "./queue";
import style from "./submission.module.css";
import s from "../projects/projects.module.css";
type Task = Extract<
  Awaited<ReturnType<typeof access.queryBrigades>>,
  { ok: true }
>["data"]["tasks"][number];
type Draft = {
  expenses?: ExpenseDraft[];
  version: number;
  started: string;
  finished: string;
  quantity: string;
  comment: string;
  data: string;
  name: string;
  fileKey: string;
  commandKey: string;
  locked: boolean;
};
export const reportWords = {
  ru: {
    title: "Сдать работу",
    waiting: "На проверке",
    available: "Осталось сдать",
    amount: "Сдаваемый объём",
    from: "Начало периода",
    to: "Конец периода",
    note: "Комментарий",
    file: "Фото или документ · JPEG, PNG, PDF до 2 МБ",
    save: "Сохранить черновик",
    saved: "Черновик в очереди этой вкладки. Закрытие вкладки удалит его.",
    clear: "Удалить черновик",
    send: "Отправить на проверку",
    offline: "Нет связи. Сохраните черновик и отправьте после подключения.",
    error:
      "Не удалось сохранить черновик. Проверьте размер файла и доступ к хранилищу.",
    conflict: "Версия задания изменилась. Обновите данные и сверьте объём.",
    review: "Сверил с текущей версией",
    invalid:
      "Проверьте период, точность и доступный объём. Для увеличения плана обратитесь к прорабу.",
    unknown: "Ответ не получен. Повторите тот же запрос.",
    retry: "Повторить отправку",
    selectFile: "Выбрать файл",
    remove: "Убрать файл",
    sent: "Отправлено на проверку",
    download: "Скачать вложение",
    fileError: "Вложение недоступно или не прошло проверку.",
    queued: "В очереди",
    forbidden: "Нет доступа к заданию",
    loading: "Отправка…",
  },
  ky: {
    title: "Ишти тапшыруу",
    waiting: "Текшерүүдө",
    available: "Тапшырууга калды",
    amount: "Тапшырылуучу көлөм",
    from: "Башталган күнү",
    to: "Аяктаган күнү",
    note: "Комментарий",
    file: "Сүрөт же документ · JPEG, PNG, PDF 2 МБ чейин",
    save: "Долбоорду сактоо",
    saved: "Долбоор бул өтмөктө сакталды. Өтмөктү жапсаңыз өчөт.",
    clear: "Долбоорду өчүрүү",
    send: "Текшерүүгө жөнөтүү",
    offline: "Байланыш жок. Долбоорду сактап, байланыш болгондо жөнөтүңүз.",
    error: "Сакталган жок. Файлдын көлөмүн жана сактагычты текшериңиз.",
    conflict: "Тапшырма өзгөрдү. Маалыматты жаңыртып, көлөмдү текшериңиз.",
    review: "Акыркы нуска менен салыштырдым",
    invalid:
      "Мезгилди жана көлөмдү текшериңиз. Планды өзгөртүү үчүн прорабга кайрылыңыз.",
    unknown: "Жооп келген жок. Ошол эле суроо-талапты кайталаңыз.",
    retry: "Кайра жөнөтүү",
    selectFile: "Файлды тандоо",
    remove: "Файлды алып салуу",
    sent: "Текшерүүгө жөнөтүлдү",
    download: "Тиркемени жүктөө",
    fileError: "Тиркеме жеткиликсиз же текшерүүдөн өткөн жок.",
    queued: "Кезекте",
    forbidden: "Тапшырмага уруксат жок",
    loading: "Жөнөтүлүүдө…",
  },
};
function blank(version: number): Draft {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bishkek",
  }).format(new Date());
  return {
    version,
    started: today,
    finished: today,
    quantity: "",
    comment: "",
    name: "",
    data: "",
    commandKey: crypto.randomUUID(),
    fileKey: crypto.randomUUID(),
    locked: false,
  };
}
function cached(key: string): Draft | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}
export function Submission({
  task,
  owner,
  tenantId,
  ky,
  refresh,
  expanded = false,
}: {
  expanded?: boolean;
  task: Task;
  owner: string;
  tenantId: string;
  ky: boolean;
  refresh: (message: string) => void;
}) {
  const l = ky ? reportWords.ky : reportWords.ru;
  const key = reportKey(owner, tenantId, task.brigadeId, task.id);
  const [draft, set] = useState<Draft>(
      () => cached(key) ?? blank(task.version),
    ),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [queued, mark] = useState(() => !!cached(key)),
    [offline, off] = useState(() => !navigator.onLine);
  const ac = useRef<AbortController | null>(null);
  useEffect(() => {
    const online = () => off(!navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      ac.current?.abort();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);
  const conflict = !draft.locked && draft.version !== task.version;
  function edit(patch: Partial<Draft>) {
    set((d) => ({ ...d, ...patch, commandKey: crypto.randomUUID() }));
    tell("");
  }
  function save(d: Draft) {
    try {
      sessionStorage.setItem(key, JSON.stringify(d));
      set(d);
      mark(true);
      return true;
    } catch {
      tell(l.error);
      return false;
    }
  }
  async function attach(file: File) {
    if (
      !["image/png", "image/jpeg", "application/pdf"].includes(file.type) ||
      file.size > 2097152 ||
      !file.size
    ) {
      tell(l.fileError);
      return;
    }
    wait(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      edit({ name: file.name, data, fileKey: crypto.randomUUID() });
    } catch {
      tell(l.fileError);
    } finally {
      wait(false);
    }
  }
  const [preview, check] = useState<Extract<Command, { kind: "SUBMIT" }>>();
  async function submit(confirmed = false) {
    if (ac.current || !navigator.onLine || conflict) return;
    if (draft.expenses?.some((e) => !e.confirmed)) {
      tell(l.invalid);
      return;
    }
    const body = {
      kind: "SUBMIT" as const,
      tenantId,
      projectId: task.projectId,
      assignmentId: task.id,
      brigadeId: task.brigadeId,
      expectedVersion: draft.version,
      commandKey: draft.commandKey,
      ...(draft.expenses?.length
        ? {
            consumption: draft.expenses.map((e) => ({
              materialId: e.materialId,
              locationId: e.locationId,
              sourceId: e.sourceId,
              quantity: e.quantity.trim().replace(",", "."),
              reason: e.reason.trim() || null,
              confirmed: true as const,
            })),
          }
        : {}),
      quantity: draft.quantity.trim().replace(",", "."),
      started: draft.started,
      finished: draft.finished,
      comment: draft.comment,
      attachmentId: null,
    };
    if (
      !brigadeCommand.safeParse(body).success ||
      body.started > body.finished ||
      !/[1-9]/.test(body.quantity)
    ) {
      tell(l.invalid);
      return;
    }
    if (expanded && !draft.locked && !confirmed) {
      check(body);
      return;
    }
    if (!save({ ...draft, locked: true })) return;
    const ctrl = new AbortController();
    ac.current = ctrl;
    const signal = ctrl.signal;
    wait(true);
    tell("");
    try {
      const session = await readSession(signal);
      if (session.kind !== "authenticated" || session.actor !== owner) {
        if (session.kind === "anonymous" || session.kind === "authenticated") {
          clearReports();
          refresh(l.forbidden);
        } else tell(l.unknown);
        return;
      }
      // A replay must reach the receipt lookup even if its first attempt advanced the version.
      if (!draft.locked) {
        const live = await access.queryBrigades(
          { tenantId, brigadeId: task.brigadeId, assignmentId: task.id },
          signal,
        );
        if (signal.aborted) return;
        if (!live.ok) {
          if ([401, 403, 404].includes(live.status)) {
            clearReports();
            refresh(l.forbidden);
            return;
          }
          save({ ...draft, locked: false });
          tell(l.unknown);
          return;
        }
        if (live.data.tasks[0]?.version !== draft.version) {
          save({ ...draft, locked: false });
          refresh(l.conflict);
          return;
        }
      }
      let attachmentId: string | null = null;
      if (draft.data) {
        const [meta, encoded] = draft.data.split(",");
        const type = meta?.slice(5).split(";")[0] ?? "";
        if (
          !encoded ||
          !["image/png", "image/jpeg", "application/pdf"].includes(type)
        )
          throw Error();
        const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
        const file = new File([bytes], draft.name, { type });
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        const api = attachmentClient((path, opts) =>
          fetch(path, {
            ...opts,
            credentials: "same-origin",
            redirect: "error",
            cache: "no-store",
          }),
        );
        const upload = await api.upload(
          { tenantId, kind: "submission", parentId: task.id },
          file,
          hash,
          draft.fileKey,
          signal,
        );
        if (!upload.ok || upload.data.state !== "available") {
          if (!signal.aborted) {
            save({ ...draft, locked: false });
            tell(l.fileError);
          }
          return;
        }
        attachmentId = upload.data.id;
      }
      const result = await access.writeBrigade(
        { ...body, attachmentId },
        signal,
      );
      if (signal.aborted) return;
      if (result.ok) {
        sessionStorage.removeItem(key);
        refresh(l.sent);
        return;
      }
      if (result.status === 409) {
        save({ ...draft, locked: false });
        refresh(l.conflict);
        return;
      }
      if (result.status === 422) {
        save({ ...draft, locked: false });
        tell(l.invalid);
        return;
      }
      if ([401, 403, 404].includes(result.status)) {
        clearReports();
        refresh(l.forbidden);
        return;
      }
      tell(l.unknown);
    } catch (e) {
      if (!signal.aborted) {
        if (e instanceof AuthInterruption && e.state === "denied") {
          clearReports();
          refresh(l.forbidden);
        } else tell(l.unknown);
      }
    } finally {
      ac.current = null;
      wait(false);
    }
  }
  return (
    <details
      open={expanded || undefined}
      className={style.report}
      data-submission={task.id}
    >
      <summary>
        {l.title}
        {queued && " · " + l.queued}
      </summary>
      <fieldset disabled={busy}>
        <fieldset disabled={draft.locked}>
          <div className={s.pair}>
            {(["started", "finished"] as const).map((k) => (
              <label key={k}>
                {k === "started" ? l.from : l.to}
                <DateField
                  value={draft[k]}
                  onValue={(iso) => edit({ [k]: iso })}
                />
              </label>
            ))}
          </div>
          <label>
            {l.amount} · {task.unit}
            <input
              name="submissionQty"
              inputMode="decimal"
              maxLength={128}
              value={draft.quantity}
              onChange={(e) => edit({ quantity: e.target.value })}
            />
          </label>
          <label>
            {l.note}
            <textarea
              name="submissionNote"
              maxLength={1000}
              value={draft.comment}
              onChange={(e) => edit({ comment: e.target.value })}
            />
          </label>
          <ExpenseInput
            ky={ky}
            tenantId={tenantId}
            assignmentId={task.id}
            volume={draft.quantity}
            rows={draft.expenses ?? []}
            change={(expenses) => edit({ expenses })}
          />
          {!draft.data && (
            <label className={style.pickFile}>
              {l.file}
              <span>{l.selectFile}</span>
              <input
                name="submissionFile"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (f) void attach(f);
                }}
              />
            </label>
          )}
          {draft.data && (
            <div className={style.attached}>
              <span>{draft.name}</span>
              <button
                type="button"
                onClick={() =>
                  edit({ data: "", name: "", fileKey: crypto.randomUUID() })
                }
              >
                {l.remove}
              </button>
            </div>
          )}
          <div className={s.row}>
            <button
              type="button"
              onClick={() => {
                if (save(draft)) tell(l.saved);
              }}
            >
              {l.save}
            </button>
            {queued && (
              <button
                type="button"
                onClick={() => {
                  sessionStorage.removeItem(key);
                  set(blank(task.version));
                  mark(false);
                  tell("");
                }}
              >
                {l.clear}
              </button>
            )}
          </div>
        </fieldset>
        {conflict && (
          <p role="alert">
            {l.conflict}{" "}
            <button
              type="button"
              onClick={() => {
                save({
                  ...draft,
                  version: task.version,
                  commandKey: crypto.randomUUID(),
                });
                tell("");
              }}
            >
              {l.review}
            </button>
          </p>
        )}
        {offline && <p role="status">{l.offline}</p>}
        <button
          type="button"
          data-send=""
          disabled={offline || conflict}
          onClick={() => void submit()}
        >
          {draft.locked
            ? l.retry
            : expanded
              ? reviewLabels[ky ? "ky" : "ru"].preview
              : l.send}
        </button>
      </fieldset>
      {preview && (
        <ConfirmReview
          task={task}
          choice={preview}
          language={ky ? "ky" : "ru"}
          quantity={preview.quantity}
          send={l.send}
          filename={draft.name}
          cancel={() => check(undefined)}
          confirm={() => {
            check(undefined);
            void submit(true);
          }}
        />
      )}
      <p role="status">{busy ? l.loading : msg}</p>
    </details>
  );
}
