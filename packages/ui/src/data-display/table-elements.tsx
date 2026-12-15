import type { ComponentPropsWithRef, ReactNode } from "react";
import type { Density } from "../controls/field";
import styles from "./data-display.module.css";

export type CellVariant = "text" | "number" | "status" | "caption";
type CellAppearance = {
  variant?: CellVariant;
  tone?: "secondary" | "success";
};
export type TableCellProps =
  | (ComponentPropsWithRef<"td"> & CellAppearance & { as?: "td" })
  | (ComponentPropsWithRef<"th"> & CellAppearance & { as: "th" });

export function TableCell(props: TableCellProps) {
  if (props.as === "th") {
    const { as: Tag, variant = "text", tone, className, ...rest } = props;
    return (
      <Tag
        {...rest}
        data-variant={variant}
        data-tone={tone}
        className={[styles.cell, "bc-type-auth-table-header", className]
          .filter(Boolean)
          .join(" ")}
      />
    );
  }
  const { as: Tag = "td", variant = "text", tone, className, ...rest } = props;
  return (
    <Tag
      {...rest}
      data-variant={variant}
      data-tone={tone}
      className={[
        styles.cell,
        variant === "number"
          ? "bc-type-auth-number-table"
          : variant === "caption"
            ? "bc-type-auth-caption"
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
  layout?: "table" | "record";
};
export function TableRow({
  selected,
  density,
  layout = "table",
  className,
  ...rest
}: TableRowProps) {
  return (
    <tr
      {...rest}
      data-selected={selected || undefined}
      data-density={density}
      data-layout={layout}
      className={[styles.row, className].filter(Boolean).join(" ")}
    />
  );
}

export type TableRowSummaryProps = {
  title: ReactNode;
  description: ReactNode;
  value: ReactNode;
};

export function TableRowSummary({
  title,
  description,
  value,
}: TableRowSummaryProps) {
  return (
    <div className={styles.rowSummary} data-family="table-row-summary">
      <span className="bc-type-auth-body-emphasis">{title}</span>
      <span className={"bc-type-auth-caption " + styles.secondary}>
        {description}
      </span>
      <span className="bc-type-auth-number-table">{value}</span>
    </div>
  );
}
