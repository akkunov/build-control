import type { ComponentPropsWithRef, ReactNode } from "react";
import { bodyType, type Density } from "./field";
import styles from "./controls.module.css";

export type ChoiceProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "children" | "role"
> & {
  label: string;
  density?: Density;
};
export function Choice({
  label,
  density = "desktop",
  kind,
  className,
  children,
  ...input
}: ChoiceProps & {
  kind: "checkbox" | "radio" | "switch";
  children?: ReactNode;
}) {
  return (
    <label className={styles.choice} data-density={density} data-kind={kind}>
      <input
        {...input}
        type={kind === "switch" ? "checkbox" : kind}
        role={kind === "switch" ? "switch" : undefined}
        className={[styles.choiceInput, className].filter(Boolean).join(" ")}
      />
      <span className={styles.indicator} aria-hidden="true">
        {children}
      </span>
      <span className={bodyType[density]}>{label}</span>
    </label>
  );
}
