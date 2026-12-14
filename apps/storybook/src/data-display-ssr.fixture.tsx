import { useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import {
  Card,
  CardTitle,
  DataTable,
  MobileRecord,
  Pagination,
  Progress,
} from "@build-control/ui";

const label = "Количество";
const title = "Перечень работ";
const records = [{ id: "foundation", quantity: "9007199254740993.17" }];
export default function DataDisplaySsrFixture() {
  const [selected, onChange] = useState<ReadonlySet<string>>(new Set());
  return (
    <main>
      <Card>
        <CardTitle>{title}</CardTitle>
        <Progress label={label} value={25} />
      </Card>
      <DataTable
        title={title}
        columns={[
          {
            id: "quantity",
            header: label,
            cell: (row) => row.quantity,
            variant: "number",
          },
        ]}
        getRowId={(row) => row.id}
        rows={records}
        state={{ kind: "ready" }}
        selection={{
          columnLabel: label,
          label: () => label,
          selectedIds: selected,
          onChange,
        }}
      />
    </main>
  );
}

const translateKy = await getTranslator("ky", "dataDisplay");
const ky = {
  table: await translateKy("table"),
  quantity: await translateKy("quantity"),
  selection: await translateKy("selection"),
  select: await translateKy("select"),
  pages: await translateKy("pages"),
  previous: await translateKy("previous"),
  next: await translateKy("next"),
  perPage: await translateKy("perPage"),
  empty: await translateKy("empty"),
  material: await translateKy("material"),
  updated: await translateKy("updated"),
};

export function KyFixture() {
  const [original] = useState(() => new Set(["other-page"]));
  const [selected, setSelected] = useState<ReadonlySet<string>>(original);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(2);
  const [pagesCalled, setPagesCalled] = useState<readonly number[]>([]);
  const [sizesCalled, setSizesCalled] = useState<readonly number[]>([]);
  return (
    <main>
      <DataTable
        title={ky.table}
        columns={[
          {
            id: "quantity",
            header: ky.quantity,
            cell: (row) => row.quantity,
            variant: "number",
          },
        ]}
        getRowId={(row) => row.id}
        rows={records}
        state={{ kind: "ready" }}
        selection={{
          columnLabel: ky.selection,
          controlLabel: ky.select,
          label: () => ky.select,
          selectedIds: selected,
          onChange: setSelected,
        }}
        mobileRecord={(row, { selected }) => (
          <MobileRecord
            title={ky.material}
            description={ky.updated}
            selected={selected}
            details={[
              { id: "quantity", label: ky.quantity, value: row.quantity },
            ]}
          />
        )}
      />
      <Pagination
        page={page}
        pageSize={pageSize}
        totalItems={5}
        pageSizes={[2, 3]}
        labels={{
          navigation: ky.pages,
          previous: ky.previous,
          next: ky.next,
          pageSize: ky.perPage,
          empty: ky.empty,
          page: (current, count) => `${current} / ${count}`,
        }}
        onPageChange={(next) => {
          setPagesCalled((current) => [...current, next]);
          setPage(next);
        }}
        onPageSizeChange={(size) => {
          setSizesCalled((current) => [...current, size]);
          setPageSize(size);
          setPage(1);
        }}
      />
      <output data-testid="source-ids">{[...original].join(",")}</output>
      <output data-testid="selected-ids">{[...selected].join(",")}</output>
      <output data-testid="pages-called">{JSON.stringify(pagesCalled)}</output>
      <output data-testid="sizes-called">{JSON.stringify(sizesCalled)}</output>
    </main>
  );
}

export function InvalidRowsFixture({ ids }: { ids: string[] }) {
  return (
    <DataTable
      title={title}
      columns={[
        {
          id: "quantity",
          header: label,
          cell: (row) => row.id,
        },
      ]}
      getRowId={(row) => row.id}
      rows={ids.map((id) => ({ id }))}
      state={{ kind: "ready" }}
    />
  );
}
