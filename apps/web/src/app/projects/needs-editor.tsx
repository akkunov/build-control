import { resetVerification } from "../catalog/verification";
import { useState, type FormEvent } from "react";
import { normsCommand } from "@build-control/contracts/access";
import type { access } from "../login/auth-request";
import type { NeedsLabels } from "./needs-labels";
import s from "./needs.module.css";

export type Page = Extract<
  Awaited<ReturnType<typeof access.queryPlanNeeds>>,
  { ok: true }
>["data"];
export type Line = Page["lines"][number];
export type Item = Page["candidates"][number] | Line["entries"][number];
export type Review = {
  item: Item;
  versions: Extract<
    Awaited<ReturnType<typeof access.queryNorms>>,
    { ok: true }
  >["data"]["revisions"];
};
export const fmt = (value: string) => value.replace(".", ",");
export function materialName(item: Pick<Item, "name" | "nameKy">, ky: boolean) {
  return ky && item.nameKy ? item.nameKy : item.name;
}
const levels = ["LINE", "PROJECT", "BASE"] as const;
const sourcePages = { ROTBAND: 5, BETOKONTAKT: 17, PASTA: 16 };
const catalogue =
  "https://knauf.com/api/download-center/v1/assets/8034d4a4-9a32-4430-b69d-9c4bf094bc5b?country=kz&download=true&locale=kk-KZ";
export function NeedsEditor({
  review,
  tenantId,
  projectId,
  line,
  l,
  onSave,
  onBack,
}: {
  review: Review;
  tenantId: string;
  projectId: string;
  line: Line;
  l: NeedsLabels;
  onSave: (command: Parameters<typeof access.writeNorms>[0]) => void;
  onBack: () => void;
}) {
  const { item, versions } = review;
  const norm = "norm" in item ? item.norm : null;
  const hint = "suggestion" in item ? item.suggestion : null;
  const source =
    hint &&
    (hint.rule === "ROTBAND" ||
      hint.rule === "BETOKONTAKT" ||
      hint.rule === "PASTA")
      ? sourcePages[hint.rule]
      : null;
  const [level, setLevel] = useState<(typeof levels)[number]>(
    norm?.level ?? "LINE",
  );
  const [manual, chooseManual] = useState("reason" in item && !!item.reason);
  const previous = versions.find(
    (n) =>
      n.level === level &&
      n.workId === line.workId &&
      (!n.projectId || n.projectId === projectId) &&
      (!n.lineId || n.lineId === line.lineId),
  );
  const [loss, includeLoss] = useState(norm?.includesLoss ?? false);
  const [invalid, warn] = useState(false);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const decimal = (key: string) => value(key).replace(",", ".");
    const base = {
      tenantId,
      projectId,
      lineId: line.lineId,
      materialId: item.materialId,
      planRevision: line.planRevision,
      commandKey: crypto.randomUUID(),
    };
    const parsed = normsCommand.safeParse(
      manual
        ? {
            ...base,
            kind: "MANUAL",
            materialVersion: item.materialVersion,
            workVersion: line.workVersion,
            quantity: decimal("amount"),
            reason: value("reason"),
          }
        : {
            ...base,
            kind: "APPROVE",
            materialVersion: item.materialVersion,
            workVersion: line.workVersion,
            verified: data.has("verified"),
            basis: value("basis"),
            rate: decimal("rate"),
            reserve: loss ? "0" : decimal("reserve"),
            includesLoss: loss,
            level,
            expectedVersion: previous?.revision ?? 0,
          },
    );
    if (!parsed.success) {
      warn(true);
      return;
    }
    warn(false);
    onSave(parsed.data);
  }
  return (
    <form className={s.editor} onSubmit={submit} onChange={resetVerification}>
      {!norm && (
        <div className={s.tabs}>
          <button
            type="button"
            aria-pressed={!manual}
            onClick={() => {
              chooseManual(false);
              warn(false);
            }}
          >
            {l.norm}
          </button>
          <button
            type="button"
            aria-pressed={manual}
            onClick={() => {
              chooseManual(true);
              warn(false);
            }}
          >
            {l.manual}
          </button>
        </div>
      )}
      {manual ? (
        <div className={s.fields}>
          <label>
            {l.amount}, {item.symbol}
            <input
              required
              name="amount"
              inputMode="decimal"
              maxLength={128}
              defaultValue={"quantity" in item ? fmt(item.quantity) : ""}
            />
          </label>
          <label>
            {l.reason}
            <input
              name="reason"
              maxLength={500}
              required
              defaultValue={"reason" in item ? (item.reason ?? "") : ""}
            />
          </label>
        </div>
      ) : (
        <>
          {hint && (
            <div className={s.hint}>
              <strong>
                {hint.rate ? (
                  <>
                    {l.proposal} · {fmt(hint.rate)} {item.symbol}/
                    {line.workUnit}
                  </>
                ) : (
                  l.specify
                )}
              </strong>
              <span>{l[hint.rule]}</span>
              {source && (
                <a
                  href={catalogue + "#page=" + source}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {l.source} · {source}
                </a>
              )}
              <span>{l.notice}</span>
            </div>
          )}
          <label>
            {l.scope}
            <select
              value={level}
              onChange={(e) => {
                const next = levels.find((value) => value === e.target.value);
                if (next) {
                  setLevel(next);
                  includeLoss(
                    versions.find(
                      (n) =>
                        n.level === next &&
                        n.workId === line.workId &&
                        (!n.projectId || n.projectId === projectId) &&
                        (!n.lineId || n.lineId === line.lineId),
                    )?.includesLoss ?? false,
                  );
                }
              }}
            >
              {levels.map((k) => (
                <option key={k} value={k}>
                  {l[k]}
                </option>
              ))}
            </select>
          </label>
          <p className={s.secondary}>
            {l[`scope${level}`]} {l.priority}
          </p>
          <div key={level} className={s.group}>
            {previous && (
              <div>
                {l.previous} №{previous.revision} · {fmt(previous.rate)}{" "}
                {item.symbol}/{line.workUnit} ·{" "}
                {previous.includesLoss
                  ? l.loss
                  : "+" + fmt(previous.reserve) + "%"}
                {previous.basis && <p>{previous.basis}</p>}
              </div>
            )}
            <div className={s.fields}>
              <label>
                {l.rate}, {item.symbol}/{line.workUnit}
                <input
                  name="rate"
                  inputMode="decimal"
                  required
                  maxLength={128}
                  defaultValue={fmt(previous?.rate ?? hint?.rate ?? "")}
                />
              </label>
              {!loss && (
                <label>
                  {l.reserve}
                  <input
                    name="reserve"
                    inputMode="decimal"
                    required
                    maxLength={128}
                    defaultValue={fmt(previous?.reserve ?? "0")}
                  />
                </label>
              )}
            </div>
            <label className={s.check}>
              <input
                type="checkbox"
                checked={loss}
                onChange={(e) => includeLoss(e.target.checked)}
              />
              {l.loss}
            </label>
            <label>
              {l.basis}
              <input
                required
                name="basis"
                maxLength={500}
                aria-describedby="verification-note"
              />
            </label>
            <span className={s.secondary} id="verification-note">
              {l.basisHelp}
            </span>
            <label className={s.check}>
              <input type="checkbox" name="verified" required />
              {l.verified}
            </label>
          </div>
        </>
      )}
      {invalid && <p role="alert">{l.invalid}</p>}
      <div className={s.buttons}>
        <button className={s.primary} type="submit">
          {manual ? l.record : l.approve}
        </button>
        <button type="button" onClick={onBack}>
          {l.cancel}
        </button>
      </div>
    </form>
  );
}
