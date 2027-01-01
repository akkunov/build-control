import { useEffect, useRef, useState } from "react";
import { access } from "../login/auth-request";
import { needsLabels, type NeedsLabels } from "./needs-labels";
import { Shortages, type DraftCommand } from "./shortages";
import {
  fmt,
  materialName,
  NeedsEditor,
  type Review,
  type Item,
  type Page,
} from "./needs-editor";
import shared from "./projects.module.css";
import s from "./needs.module.css";

type Query = Parameters<typeof access.queryPlanNeeds>[0];
type Command =
  | DraftCommand
  | Parameters<typeof access.writeNorms>[0]
  | Parameters<typeof access.savePlanNeeds>[0];
type Notice = keyof Pick<
  NeedsLabels,
  | "approved"
  | "manualSaved"
  | "failed"
  | "conflict"
  | "invalid"
  | "saved"
  | "draftSaved"
  | "draftDropped"
>;
type Action = { query: Query; command?: Command; inspect?: Item };
type View = { page: Page; query: Query; review?: Review };

export function PlanNeeds({
  backLabel,
  tenantId,
  projectId,
  initial,
  language,
  lock,
  onBack,
  onDenied,
}: {
  tenantId: string;
  backLabel?: string;
  projectId: string;
  initial: string | undefined;
  language: "ru" | "ky";
  lock: (v: boolean) => void;
  onBack: () => void;
  onDenied: () => void;
}) {
  const l = needsLabels[language],
    ky = language === "ky";
  const title = useRef<HTMLHeadingElement>(null);
  const [action, request] = useState<Action>(() => ({
    query: { tenantId, projectId, ...(initial ? { lineId: initial } : {}) },
  }));
  const [view, show] = useState<View>();
  const [busy, wait] = useState(true);
  const [notice, notify] = useState<Notice>();
  const [retry, remember] = useState<Action>();
  const [search, type] = useState("");
  const [confirm, ask] = useState(false);
  const changing = useRef(false);
  function start(next: Action) {
    if (changing.current) return;
    changing.current = true;
    wait(true);
    notify(undefined);
    remember(undefined);
    ask(false);
    // The same command must start a new attempt while retaining its key.
    request({ ...next });
  }
  function navigate(lineId?: string) {
    type("");
    start({ query: { tenantId, projectId, ...(lineId ? { lineId } : {}) } });
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { query, command, inspect } = action;
    let pending: Action = action;
    async function load() {
      let message: Notice | undefined;
      const denied = (status: number) => [401, 403, 404].includes(status);
      try {
        if (command) {
          const response =
            "materialIds" in command
              ? await access.writeReplenishment(command, signal)
              : "snapshot" in command
                ? await access.savePlanNeeds(command, signal)
                : await access.writeNorms(command, signal);
          if (signal.aborted) return;
          if (!response.ok) {
            if (denied(response.status)) {
              onDenied();
              return;
            }
            if (response.status >= 500) throw Error();
            if (response.status !== 409) {
              notify("invalid");
              return;
            }
            message = "conflict";
          } else
            message =
              "materialIds" in command
                ? command.kind === "DISCARD"
                  ? "draftDropped"
                  : "draftSaved"
                : "snapshot" in command
                  ? "saved"
                  : command.kind === "APPROVE"
                    ? "approved"
                    : "manualSaved";
          // Once acknowledged, retries can only refresh the read model.
          pending = { query };
        }
        if (inspect) {
          const response = await access.queryNorms(
            { tenantId: query.tenantId, materialId: inspect.materialId },
            signal,
          );
          if (signal.aborted) return;
          if (!response.ok) {
            if (denied(response.status)) {
              onDenied();
              return;
            }
            throw Error();
          }
          const current = response.data.lines.find(
            (row) =>
              row.lineId === query.lineId && row.projectId === query.projectId,
          );
          const seen = "norm" in inspect ? (inspect.norm?.id ?? null) : null;
          if (
            current &&
            current.normId === seen &&
            response.data.materialVersion === inspect.materialVersion
          ) {
            const versions = response.data.revisions.filter(
              (n) =>
                n.workId === current.workId &&
                (!n.projectId || n.projectId === query.projectId) &&
                (!n.lineId || n.lineId === query.lineId),
            );
            show((old) =>
              old ? { ...old, review: { item: inspect, versions } } : old,
            );
            return;
          }
          message = "conflict";
          pending = { query };
        }
        const result = await access.queryPlanNeeds(query, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          if (denied(result.status)) {
            onDenied();
            return;
          }
          throw Error();
        }
        show({ page: result.data, query });
        notify(message);
      } catch {
        if (!signal.aborted) {
          notify("failed");
          remember(pending);
        }
      } finally {
        if (!signal.aborted) {
          changing.current = false;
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
  }, [action, onDenied, lock]);

  const { page, query, review } = view ?? {};
  const line = query?.lineId ? page?.lines[0] : undefined;
  const offset = query?.offset ?? 0;
  const blank = page?.lines.filter((row) => !row.entries.length) ?? [];
  const optional = blank.filter(
    (row) => row.selection === "NO_CONSUMABLES",
  ).length;
  const missing = blank.length - optional;
  const noSupplies =
    line?.selection === "NO_CONSUMABLES" && !line.entries.length;
  const label = (item: Item) => materialName(item, ky);
  const heading = review
    ? label(review.item)
    : line
      ? ky
        ? (line.workKy ?? line.work)
        : line.work
      : l.title;
  function save(command: Command) {
    if (!query) return;
    type("");
    start({
      query: {
        tenantId,
        projectId,
        ...(query.lineId ? { lineId: query.lineId } : {}),
      },
      command,
    });
  }
  return (
    <section
      className={shared.card + " " + s.panel}
      aria-labelledby="plan-needs"
    >
      <div className={s.buttons}>
        <button type="button" disabled={busy} onClick={onBack}>
          {backLabel ?? l.back}
        </button>
        {line && (
          <button type="button" disabled={busy} onClick={() => navigate()}>
            {l.summary}
          </button>
        )}
        {query && !review && !retry && (
          <button
            type="button"
            disabled={busy}
            onClick={() => start({ query })}
          >
            {l.reload}
          </button>
        )}
      </div>
      {page && (
        <p className={s.secondary}>
          {page.project}
          {line && " · " + line.location}
        </p>
      )}
      <h2 id="plan-needs" tabIndex={-1}>
        {heading}
      </h2>
      {line && (
        <p className={s.secondary}>
          {review && <>{ky ? (line.workKy ?? line.work) : line.work} · </>}
          {l.version} {line.planRevision} · {fmt(line.volume)} {line.workUnit}
        </p>
      )}
      {busy && <p role="status">{l.loading}</p>}
      {notice && (
        <p
          role={
            ["invalid", "failed", "conflict"].includes(notice)
              ? "alert"
              : "status"
          }
        >
          {l[notice]}
        </p>
      )}
      {retry && (
        <button type="button" disabled={busy} onClick={() => start(retry)}>
          {l.retry}
        </button>
      )}
      {page && query && (
        <fieldset disabled={busy || !!retry} aria-busy={busy}>
          {review && line ? (
            <NeedsEditor
              review={review}
              tenantId={tenantId}
              projectId={projectId}
              line={line}
              l={l}
              onSave={save}
              onBack={() => {
                show({ query, page });
                notify(undefined);
                title.current?.focus();
              }}
            />
          ) : (
            <>
              {!line && (
                <div
                  className={
                    optional ? `${s.stats} ${s.withOptional}` : s.stats
                  }
                >
                  <div>
                    {l.works}
                    <strong>{page.lines.length}</strong>
                  </div>
                  <div>
                    {l.materials}
                    <strong>{page.totals.length}</strong>
                  </div>
                  <div>
                    {l.missing}
                    <strong>{missing}</strong>
                  </div>
                  {optional > 0 && (
                    <div>
                      {l.noSupplies}
                      <strong>{optional}</strong>
                    </div>
                  )}
                </div>
              )}
              <h3>{l.estimate}</h3>
              <p className={s.secondary}>{l.projectNote}</p>
              {noSupplies ? (
                <div className={s.hint}>
                  <strong>{l.normallyNone}</strong>
                  <span>{l.optional}</span>
                </div>
              ) : page.totals.length === 0 ? (
                <p>
                  {!page.lines.length
                    ? l.empty
                    : line
                      ? l.emptyLine
                      : l.noEntries}
                </p>
              ) : line ? (
                line.entries.map((item) => (
                  <article className={s.row} key={item.materialId}>
                    <div className={s.info}>
                      <strong>{label(item)}</strong>
                      <span>
                        {item.norm ? (
                          <>
                            {l[item.norm.level]} №{item.norm.revision} ·{" "}
                            {fmt(line.volume)} × {fmt(item.norm.rate)} ·{" "}
                            {item.norm.includesLoss
                              ? l.loss
                              : "+" + fmt(item.norm.reserve) + "%"}
                          </>
                        ) : (
                          l.manualLabel
                        )}
                      </span>
                      <span>{item.norm?.basis ?? item.reason}</span>
                    </div>
                    <div className={s.amount}>
                      <strong>
                        {fmt(item.quantity)} {item.symbol}
                      </strong>
                      <span>{item.saved ? l.ready : l.addition}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => start({ query, inspect: item })}
                    >
                      {l.edit}
                    </button>
                  </article>
                ))
              ) : null}
              {page.pending > 0 ? (
                <div className={s.save}>
                  <span>
                    {l.pending} · {page.pending}
                  </span>
                  {confirm ? (
                    <div className={s.buttons}>
                      <button type="button" onClick={() => ask(false)}>
                        {l.cancel}
                      </button>
                      <button
                        className={s.primary}
                        type="button"
                        onClick={() =>
                          save({
                            tenantId,
                            projectId,
                            ...(query.lineId ? { lineId: query.lineId } : {}),
                            snapshot: page.snapshot,
                            commandKey: crypto.randomUUID(),
                          })
                        }
                      >
                        {l.save} · {page.pending}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={s.primary}
                      onClick={() => ask(true)}
                    >
                      {l.save}
                    </button>
                  )}
                </div>
              ) : (
                page.totals.length > 0 && <p>{l.current}</p>
              )}
              {page.replenishment &&
                (page.totals.length > 0 || page.replenishment.draft) && (
                  <Shortages
                    key={
                      page.replenishment.snapshot +
                      ":" +
                      page.replenishment.version
                    }
                    data={page.replenishment}
                    tenantId={tenantId}
                    projectId={projectId}
                    projectName={page.project}
                    onDenied={onDenied}
                    totals={page.totals}
                    pending={page.pending > 0}
                    incomplete={missing > 0}
                    language={language}
                    onSave={(change) =>
                      save({
                        tenantId,
                        projectId,
                        commandKey: crypto.randomUUID(),
                        ...change,
                      })
                    }
                  />
                )}
              {line ? (
                <div className={s.picker}>
                  <h3>
                    {page.suggested
                      ? l.candidates + " · " + page.suggested
                      : l.lookup}
                  </h3>
                  <form
                    className={s.search}
                    onSubmit={(e) => {
                      e.preventDefault();
                      start({
                        query: { ...query, offset: 0, search: search.trim() },
                      });
                    }}
                  >
                    <label>
                      {l.search}
                      <input
                        type="search"
                        value={search}
                        maxLength={120}
                        onChange={(e) => type(e.target.value)}
                      />
                    </label>
                    <div className={s.buttons}>
                      <button type="submit">{l.find}</button>
                      {(query.search || search) && (
                        <button
                          type="button"
                          onClick={() => navigate(line.lineId)}
                        >
                          {l.reset}
                        </button>
                      )}
                    </div>
                  </form>
                  {page.matches ? (
                    <p className={s.secondary}>
                      {l.matches} · {page.matches}. {l.choose}
                    </p>
                  ) : query.search ? (
                    <p>{l.noMatch}</p>
                  ) : page.suggestedSections.length ? (
                    <div className={s.hint}>
                      <strong>{l.sections}</strong>
                      {page.suggestedSections.map((item) => (
                        <span key={item.code}>{ky ? item.ky : item.ru}</span>
                      ))}
                    </div>
                  ) : noSupplies ? null : (
                    <p>{l.noChoice}</p>
                  )}
                  {page.candidates.map((item) => (
                    <article key={item.materialId} className={s.row}>
                      <div className={s.info}>
                        <strong>{label(item)}</strong>
                        <span>{item.code}</span>
                      </div>
                      <div className={s.amount}>
                        {item.suggestion?.rate ? (
                          <>
                            <strong>
                              {fmt(item.suggestion.rate)} {item.symbol}/
                              {line.workUnit}
                            </strong>
                            <span>{l.proposal}</span>
                          </>
                        ) : item.suggestion ? (
                          <>
                            <strong>{item.symbol}</strong>
                            <span>{l.specify}</span>
                          </>
                        ) : (
                          item.symbol
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => start({ query, inspect: item })}
                      >
                        {l.details}
                      </button>
                    </article>
                  ))}
                  {page.matches > 12 && (
                    <div className={s.buttons}>
                      <button
                        disabled={!offset}
                        type="button"
                        onClick={() =>
                          start({ query: { ...query, offset: offset - 12 } })
                        }
                      >
                        {l.prev}
                      </button>
                      <span>
                        {offset + 1}–{offset + page.candidates.length} /{" "}
                        {page.matches}
                      </span>
                      <button
                        disabled={offset + 12 >= page.matches}
                        type="button"
                        onClick={() =>
                          start({ query: { ...query, offset: offset + 12 } })
                        }
                      >
                        {l.next}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                page.lines.length > 0 && (
                  <>
                    <h3>{l.works}</h3>
                    {page.lines.map((row) => (
                      <article className={s.row} key={row.lineId}>
                        <div className={s.info}>
                          <strong>
                            {ky ? (row.workKy ?? row.work) : row.work}
                          </strong>
                          <span>
                            {row.location} · {fmt(row.volume)} {row.workUnit}
                          </span>
                        </div>
                        <span>
                          {row.entries.length
                            ? l.materials + " · " + row.entries.length
                            : row.selection === "NO_CONSUMABLES"
                              ? l.normallyNone
                              : l.noEntries}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(row.lineId)}
                        >
                          {row.selection === "NO_CONSUMABLES" &&
                          !row.entries.length
                            ? l.extra
                            : l.open}
                        </button>
                      </article>
                    ))}
                  </>
                )
              )}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
