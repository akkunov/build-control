import type { ComponentPropsWithRef } from "react";
import type { Density } from "../controls/field";
import styles from "./data-display.module.css";

export type CellVariant = "text" | "number" | "status";
export type TableCellProps =
  | (ComponentPropsWithRef<"td"> & { as?: "td"; variant?: CellVariant })
  | (ComponentPropsWithRef<"th"> & { as: "th"; variant?: CellVariant });

export function TableCell(props: TableCellProps) {
  if (props.as === "th") {
    const { as: Tag, variant = "text", className, ...rest } = props;
    return (
      <Tag
        {...rest}
        data-variant={variant}
        className={[styles.cell, "bc-type-auth-table-header", className]
          .filter(Boolean)
          .join(" ")}
      />
    );
  }
  const { as: Tag = "td", variant = "text", className, ...rest } = props;
  return (
    <Tag
      {...rest}
      data-variant={variant}
      className={[
        styles.cell,
        variant === "number"
          ? "bc-type-auth-number-table"
          : "bc-type-auth-table-body",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type TableRowProps = ComponentPropsWithRef<"tr"> & {
  selected?: boolean;
  density?: Density;
};
export function TableRow({
  selected,
  density,
  className,
  ...rest
}: TableRowProps) {
  return (
    <tr
      {...rest}
      data-selected={selected || undefined}
      data-density={density}
      className={[styles.row, className].filter(Boolean).join(" ")}
    />
  );
}
