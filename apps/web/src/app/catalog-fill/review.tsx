import { useState, useMemo } from "react";
import { Button } from "@build-control/ui";
import type { access } from "../login/auth-request";
import { labels } from "../catalog/labels";
import type { ExcelRow, Query } from "./excel";
import { fillLabels, matchesSearch } from "./labels";
import s from "./fill.module.css";

export type Preview = Extract<
  Awaited<ReturnType<typeof access.previewFill>>,
  { ok: true }
>["data"];
type Language = Query["language"];

export function Summary({
  language,
  counts,
  done = false,
}: {
  language: Language;
  counts: Pick<Preview, "added" | "skipped" | "units" | "categories">;
  done?: boolean;
}) {
  const l = fillLabels[language];
  return (
    <dl className={s.stats}>
      {(["added", "skipped", "units", "categories"] as const).map((k) => (
        <div key={k}>
          <dt>
            {done && k === "added"
              ? l.saved
              : done && k === "skipped"
                ? l.omitted
                : l[k]}
          </dt>
          <dd>{counts[k]}</dd>
        </div>
      ))}
    </dl>
  );
}

function EditRow({
  data,
  work,
  language,
  onCancel,
  onChange,
}: {
  data: ExcelRow;
  work: boolean;
  language: Language;
  onCancel: () => void;
  onChange: (row: ExcelRow) => void;
}) {
  const [draft, set] = useState(data);
  const l = fillLabels[language],
    fields = labels[language];
  return (
    <div className={s.editor}>
      <h3>
        {l.line} {data.line}
      </h3>
      <div className={s.grid}>
        {(["label", "labelKy", "category", "symbol", "code"] as const).map(
          (k) => (
            <label key={k}>
              {l[k]}
              <input
                maxLength={512}
                value={draft[k]}
                onChange={(e) => set({ ...draft, [k]: e.target.value })}
              />
            </label>
          ),
        )}
        {!work && (
          <>
            <label>
              {fields.usage}
              <select
                value={draft.usageType}
                onChange={(e) =>
                  set({
                    ...draft,
                    usageType:
                      e.target.value === "CONSUMABLE"
                        ? "CONSUMABLE"
                        : e.target.value === "RETURNABLE"
                          ? "RETURNABLE"
                          : "",
                  })
                }
              >
                <option value="">—</option>
                {(["CONSUMABLE", "RETURNABLE"] as const).map((k) => (
                  <option key={k} value={k}>
                    {fields[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {fields.tracking}
              <select
                value={draft.trackingMode}
                onChange={(e) =>
                  set({
                    ...draft,
                    trackingMode:
                      e.target.value === "INDIVIDUAL"
                        ? "INDIVIDUAL"
                        : e.target.value === "QUANTITY"
                          ? "QUANTITY"
                          : "",
                  })
                }
              >
                <option value="">—</option>
                {(["QUANTITY", "INDIVIDUAL"] as const).map((k) => (
                  <option key={k} value={k}>
                    {fields[k]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className={s.tools}>
        <Button onClick={() => onChange(draft)}>{l.again}</Button>
        <button type="button" onClick={onCancel}>
          {l.cancel}
        </button>
      </div>
    </div>
  );
}

export function Review({
  preview,
  query,
  check,
  save,
  back,
  stale,
}: {
  preview: Preview;
  query: Query;
  check: (input: Query) => Promise<boolean>;
  save: () => void;
  back: () => void;
  stale: boolean;
}) {
  const { language, source, skip, target } = query;
  const l = fillLabels[language],
    fields = labels[language];
  const [search, find] = useState(""),
    [filter, show] = useState("all"),
    [page, move] = useState(0);
  const [editing, edit] = useState<ExcelRow>();
  const list = useMemo(() => {
    const matches = matchesSearch(search);
    return preview.rows.filter(
      (r) =>
        (filter === "all" || (filter === "new") === (r.state === "NEW")) &&
        matches([
          r.code,
          r.label,
          r.labelKy,
          r.category,
          r.match,
          r.symbol,
          String(r.line),
          l[r.state],
        ]),
    );
  }, [preview, search, filter, l]);
  const size = 12,
    pages = Math.max(1, Math.ceil(list.length / size)),
    current = Math.min(page, pages - 1);
  function changeLine(line: number, include: boolean) {
    return include ? skip.filter((n) => n !== line) : [...skip, line];
  }
  async function correct(row: ExcelRow) {
    if (source.kind !== "EXCEL") return;
    const rows = source.rows.map((old) => (row.line === old.line ? row : old));
    if (
      await check({
        ...query,
        source: { kind: "EXCEL", rows },
        skip: changeLine(row.line, true),
      })
    ) {
      edit(undefined);
      show("all");
      find("");
      move(Math.floor(rows.findIndex((r) => r.line === row.line) / size));
    }
  }
  if (editing)
    return (
      <EditRow
        data={editing}
        work={target.kind === "WORKS"}
        language={language}
        onCancel={() => edit(undefined)}
        onChange={(row) => void correct(row)}
      />
    );
  return (
    <>
      <p>{l.policy}</p>
      <Summary language={language} counts={preview} />
      <div className={s.tools}>
        {stale ? (
          <Button onClick={() => void check(query)}>{l.again}</Button>
        ) : preview.added ? (
          <Button onClick={save}>
            {l.save} · {preview.added}
          </Button>
        ) : (
          <strong>{l.zero}</strong>
        )}
        <button type="button" onClick={back}>
          {l.source}
        </button>
      </div>
      <div className={s.tools}>
        <label className={s.search}>
          {l.searchRows}
          <input
            type="search"
            value={search}
            maxLength={160}
            onChange={(e) => {
              find(e.target.value);
              move(0);
            }}
          />
        </label>
        <label>
          {l.status}
          <select
            value={filter}
            onChange={(e) => {
              show(e.target.value);
              move(0);
            }}
          >
            <option value="all">
              {l.all} · {preview.rows.length}
            </option>
            <option value="attention">
              {l.attention} · {preview.skipped}
            </option>
            <option value="new">
              {l.added} · {preview.added}
            </option>
          </select>
        </label>
        <span>
          {fields.found} · {list.length}
        </span>
      </div>
      {!list.length && <p>{l.empty}</p>}
      <div className={s.rows}>
        {list.slice(current * size, (current + 1) * size).map((r) => {
          const primary = language === "ky" && r.labelKy ? r.labelKy : r.label;
          const alternate = language === "ky" ? r.label : r.labelKy;
          const basis = [r.usageType, r.trackingMode]
            .map((k) => (k && k !== "INVALID" ? fields[k] : ""))
            .filter(Boolean);
          return (
            <div key={r.line} className={s.row}>
              <div>
                <small>
                  {l.line} {r.line} · {r.code}
                </small>
                <strong>{primary || "—"}</strong>
                {alternate && alternate !== primary && (
                  <small>{alternate}</small>
                )}
                <small>
                  {[r.category, r.symbol, ...basis].filter(Boolean).join(" · ")}
                  {r.scale !== null && (
                    <>
                      {" "}
                      · {l.scale} {r.scale}
                    </>
                  )}
                </small>
              </div>
              <div>
                <b>{l[r.state]}</b>
                {r.match && <span>{r.match}</span>}
              </div>
              <div className={s.tools}>
                {source.kind === "EXCEL" && (
                  <button
                    type="button"
                    aria-label={l.edit + " · " + l.line + " " + r.line}
                    onClick={() =>
                      edit(source.rows.find((x) => x.line === r.line))
                    }
                  >
                    {l.edit}
                  </button>
                )}
                {(r.state === "NEW" || r.state === "SKIP") && (
                  <button
                    type="button"
                    aria-label={
                      (r.state === "SKIP" ? l.restore : l.skip) +
                      " · " +
                      l.line +
                      " " +
                      r.line
                    }
                    onClick={() =>
                      void check({
                        ...query,
                        skip: changeLine(r.line, r.state === "SKIP"),
                      })
                    }
                  >
                    {r.state === "SKIP" ? l.restore : l.skip}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {pages > 1 && (
        <div className={s.tools}>
          <button
            type="button"
            disabled={!current}
            onClick={() => move(current - 1)}
          >
            {fields.previous}
          </button>
          <span>
            {current + 1} / {pages}
          </span>
          <button
            type="button"
            disabled={current + 1 === pages}
            onClick={() => move(current + 1)}
          >
            {fields.next}
          </button>
        </div>
      )}
    </>
  );
}
