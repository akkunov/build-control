"use client";
import { useEffect, useState, useRef } from "react";
import { Button } from "@build-control/ui";
import { access, AuthInterruption } from "../login/auth-request";
import { labels } from "../catalog/labels";
import { fillLabels, matchesSearch } from "./labels";
import type { ExcelRow, Query } from "./excel";
import { Review, Summary, type Preview } from "./review";
import s from "./fill.module.css";

type Command = Parameters<typeof access.applyFill>[0];
type Receipt = Extract<
  Awaited<ReturnType<typeof access.applyFill>>,
  { ok: true }
>["data"];
type Library = {
  edition: string;
  categories: {
    code: string;
    name: string;
    kind?: "MATERIAL" | "SUPPLY" | "EQUIPMENT";
    count: number;
  }[];
};
type Issue = "offline" | "conflict" | "invalid" | "badFile" | "unknown";
function unauthorized(e: unknown) {
  return (
    e instanceof AuthInterruption &&
    (e.state === "denied" || e.state === "expired")
  );
}

export function CatalogFill({
  tenantId,
  projectId,
  language,
  onDenied,
  onExit,
  lock,
}: {
  tenantId: string;
  projectId?: string;
  language: Query["language"];
  onDenied: () => void;
  onExit: (saved: boolean) => void;
  lock?: (busy: boolean) => void;
}) {
  const l = fillLabels[language],
    fields = labels[language];
  const [book, setBook] = useState<Library>(),
    [reload, refresh] = useState(0);
  const [mode, source] = useState<"sections" | "excel">("sections");
  const [selected, choose] = useState<string[]>([]),
    [query, search] = useState("");
  const [rows, read] = useState<ExcelRow[]>([]),
    [fileName, name] = useState("");
  const [review, display] = useState<{ input: Query; preview: Preview }>();
  const [issue, report] = useState<Issue>(),
    [busy, wait] = useState<"reading" | "checking" | "saving">();
  const [pending, retry] = useState<Command>(),
    [receipt, done] = useState<Receipt>();
  const current = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ac = new AbortController();
    const signal = ac.signal;
    const common = { tenantId, language };
    const request = projectId
      ? access.queryWorkLibrary({ ...common, projectId }, signal)
      : access.queryLibrary(common, signal);
    void request
      .then((r) => {
        if (signal.aborted) return;
        if (r.ok) setBook(r.data);
        else if ([401, 403, 404].includes(r.status)) onDenied();
        else report("offline");
      })
      .catch((e: unknown) => {
        if (!signal.aborted) {
          if (unauthorized(e)) onDenied();
          else report("offline");
        }
      });
    return () => {
      ac.abort();
      current.current?.abort();
    };
  }, [projectId, tenantId, language, reload, onDenied]);
  const stage = receipt
    ? "saved"
    : pending
      ? "unknown"
      : review
        ? "review"
        : mode;
  useEffect(() => {
    heading.current?.focus();
  }, [stage]);
  useEffect(() => {
    if (issue) notice.current?.scrollIntoView({ block: "nearest" });
  }, [issue, busy]);

  function begin(job: NonNullable<typeof busy>) {
    current.current?.abort();
    const ac = new AbortController();
    current.current = ac;
    report(undefined);
    wait(job);
    lock?.(true);
    return ac.signal;
  }
  function finish(signal: AbortSignal) {
    if (!signal.aborted) {
      wait(undefined);
      lock?.(false);
    }
  }
  async function selectFile(file: File) {
    const signal = begin("reading");
    read([]);
    name("");
    try {
      const { excelRows } = await import("./excel");
      const parsed = await excelRows(file, !!projectId);
      if (!signal.aborted) {
        read(parsed);
        name(file.name);
      }
    } catch {
      if (!signal.aborted) report("badFile");
    } finally {
      finish(signal);
    }
  }
  async function check(input: Query) {
    const signal = begin("checking");
    try {
      if (
        new TextEncoder().encode(JSON.stringify(input)).length >
        5 * 1024 * 1024 - 256
      ) {
        report("invalid");
        return false;
      }
      const result = await access.previewFill(input, signal);
      if (signal.aborted) return false;
      if (result.ok) {
        display({ input, preview: result.data });
        if (input.source.kind === "EXCEL") read(input.source.rows);
        return true;
      }
      if ([401, 403, 404].includes(result.status)) onDenied();
      else report(result.status === 422 ? "invalid" : "offline");
    } catch (e) {
      if (!signal.aborted) {
        if (unauthorized(e)) onDenied();
        else report("offline");
      }
    } finally {
      finish(signal);
    }
    return false;
  }
  async function save(cmd: Command) {
    const signal = begin("saving");
    const uncertain = () => {
      retry(cmd);
      report("unknown");
    };
    try {
      const result = await access.applyFill(cmd, signal);
      if (signal.aborted) return;
      if (result.ok) {
        retry(undefined);
        done(result.data);
        display(undefined);
        read([]);
      } else if ([401, 403, 404].includes(result.status)) onDenied();
      else if (result.status >= 500 || result.status === 429) uncertain();
      else {
        retry(undefined);
        report(result.status === 409 ? "conflict" : "invalid");
      }
    } catch (e) {
      if (!signal.aborted) {
        if (unauthorized(e)) onDenied();
        else uncertain();
      }
    } finally {
      finish(signal);
    }
  }
  function inspect() {
    if (!book) return;
    void check({
      tenantId,
      language,
      skip: [],
      target: projectId ? { kind: "WORKS", projectId } : { kind: "MATERIALS" },
      source:
        mode === "excel"
          ? { kind: "EXCEL", rows }
          : { kind: "SECTIONS", edition: book.edition, sections: selected },
    });
  }
  const matches = matchesSearch(query);
  const visible =
    book?.categories.filter((g) =>
      matches([g.name, g.code, g.kind ? fields[g.kind] : ""]),
    ) ?? [];
  const count = book?.categories.reduce(
    (n, g) => n + (selected.includes(g.code) ? g.count : 0),
    0,
  );
  const title = projectId ? l.works : l.materials;
  return (
    <section className={s.panel} aria-busy={!!busy}>
      <div className={s.header}>
        <h2 ref={heading} tabIndex={-1}>
          {receipt ? l.updated : review ? l.review : title}
        </h2>
        {!pending && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => onExit(!!receipt)}
          >
            {l.back}
          </button>
        )}
      </div>
      {issue && (
        <div role="alert" ref={notice}>
          {l[issue]}{" "}
          {!book && (
            <button
              type="button"
              onClick={() => {
                report(undefined);
                refresh((n) => n + 1);
              }}
            >
              {l.retry}
            </button>
          )}
        </div>
      )}
      {busy && <p role="status">{l[busy]}</p>}
      <fieldset disabled={!!busy}>
        {receipt ? (
          <Summary counts={receipt} language={language} done />
        ) : pending ? (
          <Button onClick={() => void save(pending)}>{l.retry}</Button>
        ) : review ? (
          <Review
            query={review.input}
            preview={review.preview}
            stale={issue === "conflict"}
            check={check}
            back={() => {
              display(undefined);
              report(undefined);
            }}
            save={() =>
              void save({
                ...review.input,
                commandKey: crypto.randomUUID(),
                digest: review.preview.digest,
              })
            }
          />
        ) : !book ? (
          !issue && <p role="status">{l.waiting}</p>
        ) : (
          <>
            <p>{projectId ? l.hintWork : l.hintMaterial}</p>
            <div className={s.tools}>
              {(["sections", "excel"] as const).map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => {
                    source(k);
                    report(undefined);
                  }}
                >
                  {l[k]}
                </button>
              ))}
            </div>
            {mode === "excel" ? (
              <>
                <p>
                  {l.guide} {projectId ? l.requiredWork : l.requiredMaterial}
                </p>
                <div className={s.tools}>
                  <a
                    download
                    href={
                      projectId
                        ? "/catalog-works.xlsx"
                        : "/catalog-materials.xlsx"
                    }
                  >
                    {l.download}
                  </a>
                  <button type="button" onClick={() => upload.current?.click()}>
                    {fileName ? l.replaceFile : l.file}
                  </button>
                  <div hidden>
                    <input
                      ref={upload}
                      type="file"
                      aria-label={l.file}
                      accept=".xlsx"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void selectFile(file);
                      }}
                    />
                  </div>
                </div>
                {fileName && (
                  <p role="status">
                    {fileName} · {l.lines} {rows.length}
                  </p>
                )}
              </>
            ) : (
              <>
                <p>{l.hint}</p>
                <div className={s.tools}>
                  <label className={s.search}>
                    {l.search}
                    <input
                      type="search"
                      maxLength={160}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!visible.length}
                    onClick={() =>
                      choose([
                        ...new Set([
                          ...selected,
                          ...visible.map((g) => g.code),
                        ]),
                      ])
                    }
                  >
                    {query.trim() ? l.chooseFound : l.choose}
                  </button>
                  <button
                    type="button"
                    disabled={!selected.length}
                    onClick={() => choose([])}
                  >
                    {l.clear}
                  </button>
                </div>
              </>
            )}
            <div className={s.tools}>
              <Button
                onClick={inspect}
                disabled={
                  !(mode === "sections" ? selected.length : rows.length)
                }
              >
                {l.check}
              </Button>
              {mode === "sections" && (
                <span aria-live="polite">
                  {l.selected} {selected.length} / {book.categories.length} ·{" "}
                  {l.count} {count} · {l.edition} {book.edition}
                </span>
              )}
            </div>
            {mode === "sections" &&
              (!visible.length ? (
                <p>{l.empty}</p>
              ) : (
                <div className={s.grid}>
                  {visible.map((g) => (
                    <label key={g.code} className={s.choice}>
                      <input
                        type="checkbox"
                        checked={selected.includes(g.code)}
                        onChange={(e) =>
                          choose(
                            e.target.checked
                              ? [...selected, g.code]
                              : selected.filter((c) => c !== g.code),
                          )
                        }
                      />
                      <span>
                        {g.name}
                        <small>{g.kind ? fields[g.kind] : g.code}</small>
                      </span>
                      <strong>{g.count}</strong>
                    </label>
                  ))}
                </div>
              ))}
          </>
        )}
      </fieldset>
    </section>
  );
}
