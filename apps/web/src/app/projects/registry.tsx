import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@build-control/ui";
import {
  icon_building_2,
  icon_grid_3x3,
  icon_table,
  icon_chevron_right,
} from "@build-control/ui/icons";
import { Badge, Tabs, Pager, Search } from "../work/controls";
import {
  workLabels,
  ratio,
  matches,
  join,
  type Language,
} from "../work/labels";
import { closureLabels } from "./closure-labels";
import { progressLabels } from "./progress-view";
import { measure } from "./progress";
import type { Project, FormProps } from "./projects";
import w from "../work/work.module.css";
import s from "./registry.module.css";
import { consolidatedLabels } from "./consolidated-labels";
import { fulfillmentLabels } from "./fulfillment-labels";

type Props = Pick<FormProps, "l" | "people" | "director"> & {
  language: Language;
  rows: Project[];
  open: (id: string, board?: boolean) => void;
  create: () => void;
  consolidate: () => void;
  journal: () => void;
};
const size = 6;
export function Registry({
  language,
  l,
  people,
  rows,
  open,
  director,
  create,
  consolidate,
  journal,
}: Props) {
  const copy = workLabels[language];
  const params = useSearchParams();
  const [search, q] = useState(() => params.get("q")?.trim() ?? "");
  const [status, filter] = useState(
    params.get("status") === "CLOSED" ? "CLOSED" : "",
  );
  const [order, sort] = useState("");
  const [table, view] = useState(false);
  const [offset, go] = useState(0);
  const names = new Map(people.map((m) => [m.id, m.label]));
  const owner = (p: Project) =>
    p.foremanId ? (names.get(p.foremanId) ?? l.unknown) : director;
  const candidates = rows.filter((p) =>
    matches(search, p.name, p.address, owner(p)),
  );
  const tabs = [
    ["", l.all],
    ["ACTIVE", l.active],
    ["CLOSED", copy.closed],
    ["DRAFT", l.draft],
  ] as const;
  const found = candidates
    .filter((p) => !status || p.status === status)
    .sort((a, b) => {
      const date = order
        ? 0
        : (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
      return (
        date ||
        a.name.localeCompare(b.name, language) * (order === "reverse" ? -1 : 1)
      );
    });
  const start = offset < found.length ? offset : 0;
  const shown = found.slice(start, start + size);
  const badge = (p: Project) =>
    p.status === "ACTIVE" ? (
      <Badge tone="blue">{l.active}</Badge>
    ) : p.status === "CLOSED" ? (
      <Badge tone="ok">{closureLabels[language].closed}</Badge>
    ) : (
      <Badge>{l.single}</Badge>
    );
  const board = (p: Project) => (
    <button
      className={w.link}
      onClick={() => open(p.id, true)}
      aria-label={copy.matrix + " · " + p.name}
      title={copy.board}
    >
      {copy.matrix}
      <Icon icon={icon_chevron_right} size={16} decorative />
    </button>
  );
  return (
    <>
      <div className={w.header}>
        <h1>{l.title}</h1>
        <div className={w.actions}>
          <button type="button" onClick={consolidate}>
            {consolidatedLabels[language].open}
          </button>
          <button type="button" onClick={journal}>
            {fulfillmentLabels[language].journal}
          </button>
          <button className={w.primary} onClick={create}>
            + {l.create}
          </button>
        </div>
      </div>
      <Tabs
        value={status}
        onChange={(v) => {
          filter(v);
          go(0);
        }}
        tabs={tabs.map(([key, label]) => ({
          key,
          label,
          count: key
            ? candidates.filter((p) => p.status === key).length
            : candidates.length,
        }))}
      />
      <div className={w.toolbar}>
        <Search
          label={l.search}
          placeholder={copy.siteSearch}
          value={search}
          onChange={(v) => {
            q(v);
            go(0);
          }}
        />
        <select
          aria-label={l.sort}
          value={order}
          onChange={(e) => {
            sort(e.target.value);
            go(0);
          }}
        >
          <option value="">{copy.updated}</option>
          <option value="name">{l.nameSort}</option>
          <option value="reverse">{l.reverse}</option>
        </select>
        <div className={w.segmented}>
          {[l.cards, l.table].map((label, i) => (
            <button
              key={label}
              aria-label={label}
              aria-pressed={table === !!i}
              onClick={() => view(!!i)}
            >
              <Icon
                icon={i ? icon_table : icon_grid_3x3}
                size={16}
                decorative
              />
              <span className={s.mode}>{label}</span>
            </button>
          ))}
        </div>
      </div>
      {!found.length ? (
        <div className={w.blank}>
          <p role="status">{rows.length ? l.none : l.empty}</p>
          {(search || status) && (
            <button
              onClick={() => {
                q("");
                filter("");
                sort("");
                go(0);
              }}
            >
              {l.reset}
            </button>
          )}
        </div>
      ) : table ? (
        <table className={w.table}>
          <thead>
            <tr>
              {[
                l.name,
                l.status,
                l.responsible,
                copy.acceptedTasks,
                copy.matrix,
              ].map((k) => (
                <th key={k} scope="col">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}>
                <td>
                  <button className={w.link} onClick={() => open(p.id)}>
                    {p.name}
                  </button>
                  <small>{p.address}</small>
                </td>
                <td>{badge(p)}</td>
                <td data-label={l.responsible}>{owner(p)}</td>
                <td data-label={copy.acceptedTasks}>
                  {ratio(p.taskDone ?? 0, p.taskTotal ?? 0, copy)}
                </td>
                <td>{board(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={s.grid}>
          {shown.map((p) => (
            <article key={p.id} className={s.card} data-project-card="">
              <div className={w.spread}>
                <span className={s.building}>
                  <Icon icon={icon_building_2} size={24} decorative />
                </span>
                {badge(p)}
              </div>
              <div>
                <h2>
                  <button
                    className={w.link}
                    onClick={() => open(p.id)}
                    title={l.open}
                  >
                    {p.name}
                  </button>
                </h2>
                <small>
                  {join(
                    p.address,
                    p.blocks + " " + copy.blocks,
                    p.floors + " " + copy.floors,
                  )}
                </small>
              </div>
              <ProjectProgress p={p} language={language} />
              <div className={w.spread}>
                <span>{owner(p)}</span>
                {board(p)}
              </div>
            </article>
          ))}
        </div>
      )}
      <Pager {...{ l: copy, total: found.length, offset: start, go, size }} />
    </>
  );
}
function ProjectProgress({ p, language }: { p: Project; language: Language }) {
  const l = workLabels[language];
  const done = p.taskDone ?? 0,
    total = p.taskTotal ?? 0;
  const summary = (
    <>
      <span className={w.spread}>
        <small>{l.acceptedTasks}</small>
        <strong>{ratio(done, total, l)}</strong>
      </span>
      <span className={w.bar}>
        <span style={{ width: (total ? (done / total) * 100 : 0) + "%" }} />
      </span>
    </>
  );
  return p.progress?.length ? (
    <details className={s.more}>
      <summary title={l.approved}>{summary}</summary>
      <CardProgress
        project={p}
        ru={language === "ru"}
        approved={l.approved}
        unavailable={l.unavailable}
      />
    </details>
  ) : (
    <div>{summary}</div>
  );
}

function CardProgress({
  project,
  ru,
  approved,
  unavailable,
}: {
  project: Project;
  ru: boolean;
  approved: string;
  unavailable: string;
}) {
  const [selection, select] = useState("");
  const items = project.progress ?? [];
  const current = items.find((x) => x.workTypeId === selection) ?? items[0];
  const result = current && measure([current]);
  return (
    <div className={s.progress}>
      {current ? (
        <select
          aria-label={approved + " · " + project.name}
          value={current.workTypeId}
          onChange={(e) => select(e.target.value)}
        >
          {items.map((x) => (
            <option key={x.workTypeId} value={x.workTypeId}>
              {ru ? x.label : (x.labelKy ?? x.label)}
            </option>
          ))}
        </select>
      ) : (
        <small>{approved}</small>
      )}
      <span data-percent={result?.percent}>
        {result?.percent ?? unavailable}
      </span>
      {result ? (
        <>
          <progress
            max={100}
            value={Number(result.percent.slice(0, -1).replace(",", "."))}
            aria-label={project.name + " · " + approved}
          />
          <small>
            {progressLabels[ru ? "ru" : "ky"].accepted} · {result.accepted} /{" "}
            {result.quantity} {current?.unit}
          </small>
        </>
      ) : (
        <div aria-hidden="true" />
      )}
    </div>
  );
}
