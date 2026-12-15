"use client";

import { useId, type ReactNode } from "react";
import { Button } from "../controls/button";
import { Checkbox } from "../controls/checkbox";
import type { Density } from "../controls/field";
import { Icon } from "../icon";
import { icon_arrow_up_down, icon_chevron_down } from "../icons.generated";
import { Card, CardActions, CardHeader, CardTitle } from "./presentation";
import { TableCell, TableRow, type CellVariant } from "./table-elements";
import styles from "./data-display.module.css";

export type DataSort = {
  columnId: string;
  direction: "ascending" | "descending";
};
export type DataColumn<Row> = {
  id: string;
  header:
    | ReactNode
    | ((column: {
        id: string;
        sort: DataSort["direction"] | null;
      }) => ReactNode);
  cell: (row: Row) => ReactNode;
  variant?: CellVariant;
  sortLabel?: string;
};
export type RowSelection<Row> = {
  selectedIds: ReadonlySet<string>;
  onChange: (ids: ReadonlySet<string>) => void;
  label: (row: Row) => string;
  controlLabel?: string;
  columnLabel: string;
};
export type DataTableState =
  | { kind: "ready" }
  | { kind: "empty" | "loading" | "error"; content: ReactNode };
export type DataTableProps<Row> = {
  title: string;
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  columns: readonly [DataColumn<Row>, ...DataColumn<Row>[]];
  density?: Density;
  sorting?: {
    value: DataSort | null;
    onChange: (sort: DataSort) => void;
    mobileLabel: string;
    directionLabel: (direction: DataSort["direction"]) => string;
  };
  selection?: RowSelection<Row>;
  mobileRecord?: (row: Row, options: { selected: boolean }) => ReactNode;
  scrollLabel?: string;
  state: DataTableState;
  actions?: ReactNode;
  filters?: ReactNode;
  pagination?: ReactNode;
};

export function DataTable<Row>({
  title,
  rows,
  getRowId,
  columns,
  density,
  sorting,
  selection,
  mobileRecord,
  scrollLabel,
  state,
  actions,
  filters,
  pagination,
}: DataTableProps<Row>) {
  const titleId = useId();
  const identified =
    state.kind === "ready"
      ? rows.map((row) => ({ row, id: getRowId(row) }))
      : [];
  const seenIds = new Set<string>();
  for (const { id } of identified) {
    if (!id || seenIds.has(id))
      throw new Error(`DataTable requires unique nonempty row IDs: "${id}"`);
    seenIds.add(id);
  }
  const sortColumns = columns.filter(
    ({ sortLabel }) => sortLabel !== undefined,
  );

  function selectionControl(row: Row, id: string, selected: boolean) {
    if (!selection) return null;
    const { label, controlLabel, selectedIds, onChange } = selection;
    const accessibleLabel = label(row);
    return (
      <Checkbox
        density={density ?? "desktop"}
        label={controlLabel ?? accessibleLabel}
        aria-label={accessibleLabel}
        checked={selected}
        onChange={(event) => {
          const next = new Set(selectedIds);
          if (event.currentTarget.checked) next.add(id);
          else next.delete(id);
          onChange(next);
        }}
      />
    );
  }

  function sortControl(column: DataColumn<Row>, mobile: boolean) {
    const current =
      sorting?.value?.columnId === column.id
        ? sorting.value.direction
        : undefined;
    const header =
      typeof column.header === "function"
        ? column.header({ id: column.id, sort: current ?? null })
        : column.header;
    if (!sorting || column.sortLabel === undefined) return header;
    return (
      <Button
        className={styles.sortButton}
        data-direction={current}
        variant="ghost"
        size="s"
        aria-label={column.sortLabel}
        aria-pressed={mobile ? Boolean(current) : undefined}
        aria-description={
          mobile && current ? sorting.directionLabel(current) : undefined
        }
        onClick={() =>
          sorting.onChange({
            columnId: column.id,
            direction: current === "ascending" ? "descending" : "ascending",
          })
        }
      >
        {mobile ? column.sortLabel : header}
        <Icon
          decorative
          size={16}
          icon={current ? icon_chevron_down : icon_arrow_up_down}
        />
      </Button>
    );
  }

  return (
    <Card
      data-family="data-table"
      data-density={density}
      data-mobile-records={Boolean(mobileRecord) || undefined}
    >
      <CardHeader>
        <CardTitle as="h2" id={titleId}>
          {title}
        </CardTitle>
        {actions != null && <CardActions>{actions}</CardActions>}
      </CardHeader>
      {filters}
      {state.kind !== "ready" ? (
        <div className={styles.tableState}>{state.content}</div>
      ) : (
        <>
          <div
            className={styles.tableViewport}
            role={scrollLabel ? "region" : undefined}
            aria-label={scrollLabel}
            tabIndex={scrollLabel ? 0 : undefined}
          >
            <table aria-labelledby={titleId} className={styles.table}>
              <thead>
                <tr>
                  {selection && (
                    <TableCell
                      as="th"
                      scope="col"
                      className={styles.selectionCell}
                    >
                      {selection.columnLabel}
                    </TableCell>
                  )}
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      as="th"
                      scope="col"
                      variant={column.variant ?? "text"}
                      aria-sort={
                        sorting?.value?.columnId === column.id &&
                        column.sortLabel !== undefined
                          ? sorting.value.direction
                          : undefined
                      }
                    >
                      {sortControl(column, false)}
                    </TableCell>
                  ))}
                </tr>
              </thead>
              <tbody>
                {identified.map(({ row, id }) => {
                  const selected = selection?.selectedIds.has(id) ?? false;
                  return (
                    <TableRow
                      key={id}
                      data-row-id={id}
                      selected={selected}
                      {...(density ? { density } : {})}
                    >
                      {selection && (
                        <TableCell className={styles.selectionCell}>
                          {selectionControl(row, id, selected)}
                        </TableCell>
                      )}
                      {columns.map((column) => (
                        <TableCell
                          key={column.id}
                          variant={column.variant ?? "text"}
                        >
                          {column.cell(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </tbody>
            </table>
          </div>
          {mobileRecord && (
            <div className={styles.mobileRecords}>
              {sorting && sortColumns.length > 0 && (
                <div
                  role="group"
                  aria-label={sorting.mobileLabel}
                  className={styles.actions}
                >
                  {sortColumns.map((column) => (
                    <div key={column.id}>{sortControl(column, true)}</div>
                  ))}
                </div>
              )}
              <ul
                role="list"
                aria-labelledby={titleId}
                className={styles.recordList}
              >
                {identified.map(({ row, id }) => {
                  const selected = selection?.selectedIds.has(id) ?? false;
                  return (
                    <li key={id} data-row-id={id}>
                      {mobileRecord(row, { selected })}
                      {selectionControl(row, id, selected)}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {pagination && (
        <div
          className={[
            styles.tablePagination,
            "bc-type-auth-body-emphasis",
          ].join(" ")}
        >
          {pagination}
        </div>
      )}
    </Card>
  );
}
