"use client";

import { Icon } from "../icon";
import { icon_check, icon_minus } from "../control-icons.generated";
import { Choice, type ChoiceProps } from "./choice";
import styles from "./controls.module.css";

export type CheckboxProps = ChoiceProps & { indeterminate?: boolean };

export function Checkbox({
  indeterminate = false,
  ref,
  onChange,
  ...props
}: CheckboxProps) {
  return (
    <Choice
      {...props}
      kind="checkbox"
      aria-checked={indeterminate ? "mixed" : undefined}
      onChange={(event) => {
        onChange?.(event);
        // The browser clears indeterminate when toggled; the prop remains authoritative.
        event.currentTarget.indeterminate = indeterminate;
      }}
      ref={(node) => {
        if (node) node.indeterminate = indeterminate;
        if (typeof ref === "function") return ref(node);
        if (ref) ref.current = node;
      }}
    >
      <span className={styles.checkMark}>
        <Icon decorative icon={icon_check} size={16} />
      </span>
      <span className={styles.mixedMark}>
        <Icon decorative icon={icon_minus} size={16} />
      </span>
    </Choice>
  );
}
