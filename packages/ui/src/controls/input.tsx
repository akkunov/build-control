import type { ComponentPropsWithRef } from "react";
import { Icon, type IconDefinition } from "../icon";
import { icon_circle_alert, icon_lock } from "../control-icons.generated";
import { bodyType, Field, useFieldIds, type FieldLabels } from "./field";
import styles from "./controls.module.css";

export type InputProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "size" | "children"
> &
  FieldLabels & {
    type?: "text" | "email" | "number" | "password" | "search" | "tel" | "url";
    trailingIcon?: IconDefinition;
  };

export function Input({
  id,
  label,
  helperText,
  error,
  density = "desktop",
  required,
  readOnly,
  type = "text",
  trailingIcon,
  className,
  "aria-describedby": description,
  "aria-invalid": invalid,
  ...input
}: InputProps) {
  const { inputId, describedBy } = useFieldIds(
    id,
    description,
    helperText,
    error,
  );
  const icon =
    trailingIcon ??
    (error ? icon_circle_alert : readOnly ? icon_lock : undefined);
  return (
    <Field
      id={inputId}
      label={label}
      required={required}
      {...{ helperText, error, density }}
    >
      <div
        className={styles.fieldControl}
        data-readonly={readOnly || undefined}
        data-error={Boolean(error) || undefined}
      >
        <input
          {...input}
          id={inputId}
          type={type}
          required={required}
          readOnly={readOnly}
          aria-invalid={error ? true : invalid}
          aria-describedby={describedBy}
          className={[bodyType[density], styles.textInput, className]
            .filter(Boolean)
            .join(" ")}
        />
        {icon && (
          <span
            className={styles.fieldIcon}
            data-alert={Boolean(error) || undefined}
          >
            <Icon icon={icon} size={16} decorative />
          </span>
        )}
      </div>
    </Field>
  );
}
