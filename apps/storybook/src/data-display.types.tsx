import {
  Badge,
  DataTable,
  Pagination,
  Progress,
  type DataColumn,
  type DataTableProps,
  type DataTableState,
} from "@build-control/ui";

type Item = { uid: string; quantity: string };
const rows: Item[] = [
  { uid: "stable-identifier", quantity: "9007199254740993.17" },
];
const quantity: DataColumn<Item> = {
  id: "quantity",
  header: ({ id, sort }) => id + (sort ?? ""),
  variant: "number",
  cell: (row) => row.quantity,
};
const invalid = {
  id: "missing",
  header: "Поле",
  // @ts-expect-error A renderer cannot access fields outside the row type.
  cell: (row: Item) => row.missing,
} satisfies DataColumn<Item>;
const label = "Количество";
// @ts-expect-error A stable row ID must be a string supplied by the consumer.
const numericId: DataTableProps<Item>["getRowId"] = () => 1;
// @ts-expect-error Errors require an explicit composition.
const incompleteError: DataTableState = { kind: "error" };
export const negativeContracts = { numericId, incompleteError, invalid };
export const contracts = [
  <DataTable
    key="typed"
    rows={rows}
    getRowId={(row) => row.uid}
    title={label}
    columns={[quantity]}
    state={{ kind: "ready" }}
  />,
  // @ts-expect-error Financial variants are outside this component contract.
  <Badge key="badge" variant="payment">
    {label}
  </Badge>,
  // @ts-expect-error Progress needs an accessible name.
  <Progress key="progress" value={25} />,
  // @ts-expect-error Controlled pagination requires change handler and localized labels.
  <Pagination key="pagination" page={1} pageSize={20} totalItems={20} />,
];
