import type { Density } from "../controls/field";
import styles from "./skeleton.module.css";

export type SkeletonVariant = "card" | "list" | "table" | "form";

type SkeletonProps = {
  variant: SkeletonVariant;
  label: string;
  density?: Density;
};

/** Static placeholders. The caller owns loading transitions and busy state. */
export function Skeleton({
  variant,
  label,
  density = "desktop",
}: SkeletonProps) {
  const rows = [0, 1, 2];
  return (
    <div
      role="status"
      data-system-family="skeleton"
      data-variant={variant}
      data-density={density}
      className={styles.root}
    >
      <span className={styles.srOnly}>{label}</span>
      <div aria-hidden="true" className={styles.shapes}>
        {variant === "card" ? (
          <>
            <span className={styles.bar} data-part="card-title" />
            <span className={styles.bar} data-part="card-value" />
            <span className={styles.bar} data-part="card-detail" />
          </>
        ) : variant === "form" ? (
          rows.map((row) => (
            <div key={row} className={styles.field}>
              <span className={styles.bar} data-part="field-label" />
              <span className={styles.bar} data-part="field-control" />
            </div>
          ))
        ) : (
          <>
            <span className={styles.bar} data-part="list-title" />
            {rows.map((row) => (
              <div key={row} className={styles.row}>
                <span className={styles.bar} data-part="row-icon" />
                <div className={styles.lines}>
                  <span className={styles.bar} data-part="row-title" />
                  <span className={styles.bar} data-part="row-detail" />
                </div>
                {variant === "table" && (
                  <span className={styles.bar} data-part="row-value" />
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
