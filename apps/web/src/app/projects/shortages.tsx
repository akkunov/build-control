import { useState } from "react";
import type { access } from "../login/auth-request";
import { fmt, materialName, type Page } from "./needs-editor";
import { shortageLabels } from "./shortage-labels";
import { consolidatedLabels } from "./consolidated-labels";
import { SupplierDocuments } from "./supplier-documents";
import s from "./needs.module.css";
import css from "./shortages.module.css";

export type DraftCommand = Parameters<typeof access.writeReplenishment>[0];
export type ConsolidatedPage = Extract<
  Awaited<ReturnType<typeof access.queryConsolidated>>,
  { ok: true }
>["data"];
type Data = NonNullable<Page["replenishment"]> | ConsolidatedPage;
const fields = [
  "physical",
  "held",
  "free",
  "reserved",
  "transit",
  "allocated",
  "reviewing",
  "consumed",
  "closed",
  "pendingLoss",
  "remaining",
  "unreserved",
  "atCrews",
] as const;

export function Shortages({
  tenantId,
  projectId,
  projectName,
  onDenied,
  data,
  totals,
  pending,
  incomplete,
  language,
  onSave,
}: {
  tenantId: string;
  projectId: string | null;
  projectName: string | null;
  onDenied: () => void;
  data: Data;
  totals: Page["totals"];
  pending: boolean;
  incomplete: boolean;
  language: "ru" | "ky";
  onSave: (
    d: Omit<DraftCommand, "tenantId" | "projectId" | "commandKey">,
  ) => void;
}) {
  const c = consolidatedLabels[language];
  const projects =
    "projects" in data
      ? new Map(data.projects.map((p) => [p.projectId, p]))
      : null;
  const l = projects
      ? { ...shortageLabels[language], ...c.stock }
      : shortageLabels[language],
    ky = language === "ky";
  const { rows, draft, version, snapshot } = data;
  const byId = new Map<string, Data["rows"][number]>(
    rows.map((row) => [row.materialId, row]),
  );
  const missing = totals.filter(
    (item) => (byId.get(item.materialId)?.shortage ?? "0") !== "0",
  );
  const [only, filter] = useState(false);
  const [mode, change] = useState<"view" | "choose" | "discard">("view");
  const [selected, select] = useState(() => new Set<string>());
  const unchanged =
    draft?.current &&
    draft.items.length === selected.size &&
    draft.items.every((i) => selected.has(i.materialId));
  const all = () => new Set(missing.map((item) => item.materialId));
  function prepare() {
    select(
      draft?.current
        ? new Set(draft.items.map((item) => item.materialId))
        : all(),
    );
    change("choose");
  }
  function submit(kind: DraftCommand["kind"]) {
    onSave({
      snapshot,
      version,
      kind,
      materialIds: kind === "DISCARD" ? [] : [...selected],
    });
    change("view");
  }
  return (
    <section aria-labelledby="supply-heading" className={css.section}>
      <h3 id="supply-heading">{l.heading}</h3>
      {incomplete && <p className={s.hint}>{l.partial}</p>}
      {draft && (
        <div className={css.draft} data-draft>
          <h4>{l.draft}</h4>
          <p className={s.secondary}>
            {l.version} {version} ·{" "}
            <time dateTime={draft.createdAt}>
              {new Intl.DateTimeFormat(language + "-KG", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Bishkek",
              }).format(new Date(draft.createdAt))}
            </time>
          </p>
          {!draft.current && (
            <p role="status" className={s.hint}>
              {l.stale}
            </p>
          )}
          {draft.items.map((item) => (
            <div key={item.materialId} className={s.total}>
              <span>{materialName(item, ky)}</span>
              <strong>
                {fmt(item.quantity)} {item.symbol}
              </strong>
            </div>
          ))}
          <p className={s.secondary}>{l.notice}</p>
          {draft.current && mode === "view" && !pending && (
            <SupplierDocuments
              key={language + tenantId + (projectId ?? "")}
              tenantId={tenantId}
              projectId={projectId}
              projectName={projectName}
              language={language}
              snapshot={snapshot}
              version={version}
              onDenied={onDenied}
            />
          )}
          {mode === "discard" && <p>{l.discardNote}</p>}
          {mode !== "choose" && (
            <div className={s.buttons}>
              {mode === "discard" ? (
                <>
                  <button type="button" onClick={() => change("view")}>
                    {l.cancel}
                  </button>
                  <button type="button" onClick={() => submit("DISCARD")}>
                    {l.confirm}
                  </button>
                </>
              ) : (
                <>
                  {!!missing.length && !pending && (
                    <button
                      type="button"
                      className={s.primary}
                      onClick={prepare}
                    >
                      {draft.current ? l.edit : l.replace}
                    </button>
                  )}
                  <button type="button" onClick={() => change("discard")}>
                    {l.discard}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {totals.length > 0 && (
        <>
          <p className={s.secondary}>{l.basis}</p>
          {missing.length === 0 ? (
            <p className={s.hint}>{l.coveredAll}</p>
          ) : (
            <div className={s.save}>
              <strong>
                {l.missing} · {missing.length} / {totals.length}
              </strong>
              {pending ? (
                <span>{l.pending}</span>
              ) : (
                !draft &&
                mode === "view" && (
                  <button type="button" className={s.primary} onClick={prepare}>
                    {l.prepare}
                  </button>
                )
              )}
              {missing.length < totals.length && mode !== "choose" && (
                <button type="button" onClick={() => filter(!only)}>
                  {only ? l.all : l.onlyMissing}
                </button>
              )}
            </div>
          )}
          {mode === "choose" && (
            <div className={css.draft} data-selection>
              <h4>{l.select}</h4>
              <p className={s.secondary}>{l.notice}</p>
              <div className={s.buttons}>
                <button type="button" onClick={() => select(all())}>
                  {l.selectAll}
                </button>
                <button type="button" onClick={() => select(new Set())}>
                  {l.clear}
                </button>
              </div>
              {missing.map((item) => {
                const id = item.materialId,
                  row = byId.get(id);
                return (
                  row && (
                    <div key={id} className={css.choice}>
                      <label className={s.check}>
                        <input
                          type="checkbox"
                          checked={selected.has(id)}
                          onChange={() => {
                            const next = new Set(selected);
                            if (next.has(id)) next.delete(id);
                            else next.add(id);
                            select(next);
                          }}
                        />
                        <span>
                          {materialName(item, ky)} ·{" "}
                          <strong>
                            {fmt(row.shortage)} {item.symbol}
                          </strong>
                        </span>
                      </label>
                      {row.needsPrecisionReview && <p>{l.accuracy}</p>}
                      {row.atCrews !== "0" && <p>{l.checkCrews}</p>}
                    </div>
                  )
                );
              })}
              <p role="status">
                {l.selected} · {selected.size} / {missing.length}
                {unchanged && " · " + l.current}
              </p>
              <div className={s.buttons}>
                <button
                  type="button"
                  className={s.primary}
                  disabled={!selected.size || unchanged}
                  onClick={() => submit("DRAFT")}
                >
                  {draft ? l.replace : l.save}
                </button>
                <button type="button" onClick={() => change("view")}>
                  {l.cancel}
                </button>
              </div>
            </div>
          )}
          {(only && mode !== "choose" ? missing : totals).map((item) => {
            const row = byId.get(item.materialId);
            if (!row) return null;
            const amount = (v: string) => fmt(v) + " " + item.symbol;
            return (
              <div key={item.materialId} className={css.material} data-stock>
                <div className={css.head}>
                  <strong>{materialName(item, ky)}</strong>
                  <div>
                    <span>{l.plan}</span>
                    <strong data-planned>{amount(item.quantity)}</strong>
                  </div>
                  <div>
                    <span>{l.free}</span>
                    <strong>{amount(row.free)}</strong>
                  </div>
                  <div className={css.need}>
                    <span>{l.missing}</span>
                    <strong>
                      {row.shortage === "0" ? l.covered : amount(row.shortage)}
                    </strong>
                  </div>
                </div>
                <details>
                  <summary>{l.details}</summary>
                  <p className={s.secondary}>{l.method}</p>
                  {"sites" in row &&
                    row.sites.map((site) => {
                      const project = projects?.get(site.projectId);
                      return (
                        <div
                          key={site.projectId}
                          className={css.site}
                          data-site
                        >
                          <strong>{project?.name}</strong>
                          {project?.address && <p>{project.address}</p>}
                          <dl>
                            <div>
                              <dt>{l.plan}</dt>
                              <dd>{amount(site.quantity)}</dd>
                            </div>
                            {site.reserved !== "0" && (
                              <div>
                                <dt>{l.reserved}</dt>
                                <dd>{amount(site.reserved)}</dd>
                              </div>
                            )}
                            <div>
                              <dt>{c.remaining}</dt>
                              <dd>{amount(site.remaining)}</dd>
                            </div>
                            <div>
                              <dt>{c.local}</dt>
                              <dd>{amount(site.localFree)}</dd>
                            </div>
                            <div>
                              <dt>{c.required}</dt>
                              <dd>{amount(site.required)}</dd>
                            </div>
                          </dl>
                        </div>
                      );
                    })}
                  {projects && <strong>{c.aggregate}</strong>}
                  <dl>
                    {fields.map((k) =>
                      row[k] !== "0" ||
                      [
                        "physical",
                        "held",
                        "free",
                        "reserved",
                        "remaining",
                      ].includes(k) ? (
                        <div key={k}>
                          <dt>{l[k]}</dt>
                          <dd>{amount(row[k])}</dd>
                        </div>
                      ) : null,
                    )}
                  </dl>
                  {row.unreserved !== "0" && <p>{l.notStock}</p>}
                  {row.atCrews !== "0" && <p>{l.checkCrews}</p>}
                  {row.pendingLoss !== "0" && <p>{l.pendingLossNote}</p>}
                  {row.needsPrecisionReview && <p>{l.accuracy}</p>}
                </details>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
