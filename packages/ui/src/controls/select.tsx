"use client";

import type { ComponentPropsWithRef } from "react";
import { Icon } from "../icon";
import {
  icon_chevron_down,
  icon_circle_alert,
  icon_lock,
} from "../control-icons.generated";
import { bodyType, Field, useFieldIds, type FieldLabels } from "./field";
import styles from "./controls.module.css";

export type SelectOption = { value: string; label: string; disabled?: boolean };
type NativeSelect = Omit<
  ComponentPropsWithRef<"select">,
  "children" | "multiple" | "size" | "value" | "defaultValue" | "aria-readonly"
>;
export type SelectProps = NativeSelect &
  FieldLabels & {
    options: readonly SelectOption[];
    placeholder?: string;
  } & (
    | { readOnly?: false; value?: string; defaultValue?: string }
    | { readOnly: true; value: string; defaultValue?: never }
  );

export function Select({
  id,
  label,
  helperText,
  error,
  density = "desktop",
  required,
  options,
  placeholder,
  value,
  defaultValue,
  readOnly,
  onChange,
  onPointerDown,
  onClick,
  onKeyDown,
  className,
  "aria-describedby": description,
  "aria-invalid": invalid,
  ...rest
}: SelectProps) {
  const { inputId, describedBy } = useFieldIds(
    id,
    description,
    helperText,
    error,
  );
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
        <select
          {...rest}
          id={inputId}
          value={value}
          defaultValue={
            value === undefined
              ? (defaultValue ?? (placeholder ? "" : undefined))
              : undefined
          }
          required={required}
          aria-readonly={readOnly || undefined}
          aria-describedby={describedBy}
          aria-invalid={error ? true : invalid}
          className={[bodyType[density], styles.select, className]
            .filter(Boolean)
            .join(" ")}
          data-extra-icon={Boolean(error || readOnly) || undefined}
          onPointerDown={(event) => {
            if (readOnly) {
              event.preventDefault();
              event.currentTarget.focus();
            }
            onPointerDown?.(event);
          }}
          onClick={(event) => {
            if (readOnly) event.preventDefault();
            onClick?.(event);
          }}
          onKeyDown={(event) => {
            if (readOnly && event.key !== "Tab") event.preventDefault();
            onKeyDown?.(event);
          }}
          onChange={readOnly ? undefined : onChange}
        >
          {placeholder && (
            <option value="" disabled hidden>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className={bodyType.desktop}
            >
              {option.label}
            </option>
          ))}
        </select>
        <span
          className={styles.fieldIcon}
          data-alert={Boolean(error) || undefined}
        >
          <Icon icon={icon_chevron_down} size={20} decorative />
          {(error || readOnly) && (
            <Icon
              icon={error ? icon_circle_alert : icon_lock}
              size={16}
              decorative
            />
          )}
        </span>
      </div>
    </Field>
  );
}
