import { useEffect, useRef, useState } from "react";
import { access } from "../login/auth-request";
import { PlanNeeds } from "./needs";
import { shortageLabels } from "./shortage-labels";
import { needsLabels } from "./needs-labels";
import { Shortages, type ConsolidatedPage } from "./shortages";
import { consolidatedLabels } from "./consolidated-labels";
import shared from "./projects.module.css";
import s from "./needs.module.css";

type Props = {
  tenantId: string;
  language: "ru" | "ky";
  lock: (v: boolean) => void;
  onBack: () => void;
  onDenied: () => void;
};
type Command = Parameters<typeof access.writeConsolidated>[0];
type Action = { command?: Command };
type Notice = "saved" | "dropped" | "failed" | "invalid" | "stale";

export function Consolidated(props: Props) {
  const [project, open] = useState<string>();
  return project ? (
    <PlanNeeds
      {...props}
      initial={undefined}
      projectId={project}
      backLabel={consolidatedLabels[props.language].return}
      onBack={() => open(undefined)}
    />
  ) : (
    <Overview {...props} open={open} />
  );
}

function Overview({
  tenantId,
  language,
  onBack,
  onDenied,
  lock,
  open,
}: Props & { open: (projectId: string) => void }) {
  const l = consolidatedLabels[language],
    n = needsLabels[language];
  const title = useRef<HTMLHeadingElement>(null);
  const [page, show] = useState<ConsolidatedPage>();
  const [action, request] = useState<Action>({});
  const [busy, wait] = useState(true);
  const [notice, notify] = useState<Notice>();
  const [retry, remember] = useState<Action>();
  function start(next: Action) {
    if (busy) return;
    notify(undefined);
    remember(undefined);
    wait(true);
    request({ ...next });
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { command } = action;
    const denied = (status: number) => [401, 403, 404].includes(status);
    let pending = action;
    async function load() {
      let message: Notice | undefined;
      try {
        if (command) {
          const response = await access.writeConsolidated(command, signal);
          if (signal.aborted) return;
          if (response.ok)
            message = command.kind === "DISCARD" ? "dropped" : "saved";
          else if (denied(response.status)) return onDenied();
          else if (response.status === 409) message = "stale";
          else if (response.status >= 500) throw Error();
          else {
            notify("invalid");
            return;
          }
          // After a definite response, retry only the refresh.
          pending = {};
        }
        const result = await access.queryConsolidated({ tenantId }, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          if (denied(result.status)) return onDenied();
          throw Error();
        }
        show(result.data);
        notify(message);
      } catch {
        if (!signal.aborted) {
          notify("failed");
          remember(pending);
        }
      } finally {
        if (!signal.aborted) {
          wait(false);
          if (command) lock(false);
          requestAnimationFrame(() => {
            if (!signal.aborted) title.current?.focus();
          });
        }
      }
    }
    if (command) lock(true);
    void load();
    return () => {
      controller.abort();
      if (command) lock(false);
    };
  }, [tenantId, action, lock, onDenied]);
  const projects = page?.projects ?? [];
  const missing = projects.some((p) => p.calculated < p.lines);
  const pending = projects.some((p) => p.pending > 0);
  return (
    <section
      className={shared.card + " " + s.panel}
      aria-labelledby="consolidated-title"
    >
      <div className={s.buttons}>
        <button type="button" disabled={busy} onClick={onBack}>
          {l.back}
        </button>
        {!retry && (
          <button type="button" disabled={busy} onClick={() => start({})}>
            {n.reload}
          </button>
        )}
      </div>
      <h2 id="consolidated-title" ref={title} tabIndex={-1}>
        {l.title}
      </h2>
      <p className={s.secondary}>{l.intro}</p>
      {busy && <p role="status">{n.loading}</p>}
      {notice && (
        <p
          role={notice === "saved" || notice === "dropped" ? "status" : "alert"}
        >
          {notice === "failed" ? n.failed : l[notice]}
        </p>
      )}
      {retry && (
        <button type="button" disabled={busy} onClick={() => start(retry)}>
          {n.retry}
        </button>
      )}
      {page && (
        <fieldset disabled={busy || !!retry} aria-busy={busy}>
          <div className={s.stats}>
            <div>
              {l.count}
              <strong>{projects.length}</strong>
            </div>
            <div>
              {n.materials}
              <strong>{page.rows.length}</strong>
            </div>
            <div>
              {shortageLabels[language].missing}
              <strong>
                {page.rows.filter((row) => row.shortage !== "0").length}
              </strong>
            </div>
          </div>
          {projects.length === 0 ? (
            <p>{l.noProjects}</p>
          ) : !page.rows.length ? (
            <p>{l.empty}</p>
          ) : null}
          {pending && <p className={s.hint}>{l.needsSave}</p>}
          {projects.length > 0 && (
            <details open={pending || !page.rows.length} className={s.sources}>
              <summary>
                {l.sources} · {projects.length}
              </summary>
              {projects.map((p) => (
                <div key={p.projectId} className={s.row} data-source-project>
                  <div className={s.info}>
                    <strong>{p.name}</strong>
                    {p.address && <span>{p.address}</span>}
                    {p.pending > 0 && (
                      <strong>
                        {n.pending} · {p.pending}
                      </strong>
                    )}
                  </div>
                  <div className={s.amount}>
                    <span>{l.planned}</span>
                    <strong>
                      {p.calculated} / {p.lines}
                    </strong>
                  </div>
                  <button type="button" onClick={() => open(p.projectId)}>
                    {l.calculation}
                  </button>
                </div>
              ))}
            </details>
          )}
          {(page.rows.length > 0 || page.draft) && (
            <Shortages
              key={page.snapshot + ":" + page.version}
              data={page}
              tenantId={tenantId}
              projectId={null}
              projectName={null}
              onDenied={onDenied}
              totals={page.rows}
              language={language}
              pending={pending}
              incomplete={missing}
              onSave={(change) =>
                start({
                  command: {
                    tenantId,
                    commandKey: crypto.randomUUID(),
                    ...change,
                  },
                })
              }
            />
          )}
        </fieldset>
      )}
    </section>
  );
}
