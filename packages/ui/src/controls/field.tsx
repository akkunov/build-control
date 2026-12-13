import { useId, type ReactNode } from "react";
import styles from "./controls.module.css";

export type Density = "desktop" | "mobile";
export const bodyType = {
  desktop: "bc-type-auth-body-default",
  mobile: "bc-type-auth-body-mobile",
} satisfies Record<Density, string>;
export type FieldLabels = {
  density?: Density | undefined;
  label: string;
  helperText?: string | undefined;
  error?: string | undefined;
};

export function Field({
  id,
  label,
  helperText,
  error,
  density = "desktop",
  required,
  children,
}: FieldLabels & {
  id: string;
  required?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.field} data-density={density}>
      <label htmlFor={id} className="bc-type-auth-label-default">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {helperText && (
        <p
          className={["bc-type-auth-caption", styles.helper].join(" ")}
          id={id + "-help"}
        >
          {helperText}
        </p>
      )}
      {error && (
        <p
          className={["bc-type-auth-caption", styles.error].join(" ")}
          id={id + "-error"}
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function useFieldIds(
  id: string | undefined,
  description: string | undefined,
  helper: string | undefined,
  error: string | undefined,
) {
  const generated = useId();
  const inputId = id ?? generated;
  return {
    inputId,
    describedBy:
      [description, helper && inputId + "-help", error && inputId + "-error"]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}
