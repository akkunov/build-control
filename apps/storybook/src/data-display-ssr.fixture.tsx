import { useState } from "react";
import { Card, CardTitle, DataTable, Progress } from "@build-control/ui";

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
