import { useId, type ComponentPropsWithRef } from "react";
import { Choice, type ChoiceProps } from "./choice";
import type { Density } from "./field";
import styles from "./controls.module.css";

export type RadioProps = ChoiceProps;
export function Radio(props: RadioProps) {
  return (
    <Choice {...props} kind="radio">
      <span className={styles.radioDot} />
    </Choice>
  );
}

export type RadioGroupProps = Omit<
  ComponentPropsWithRef<"fieldset">,
  "children" | "onChange"
> & {
  label: string;
  options: readonly { value: string; label: string; disabled?: boolean }[];
  density?: Density;
  value?: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
};
export function RadioGroup({
  label,
  options,
  name,
  density = "desktop",
  value,
  defaultValue,
  required,
  onValueChange,
  className,
  ...fieldset
}: RadioGroupProps) {
  const fallbackName = useId();
  return (
    <fieldset
      {...fieldset}
      className={[styles.radioGroup, className].filter(Boolean).join(" ")}
    >
      <legend className="bc-type-auth-label-default">{label}</legend>
      {options.map((option) => (
        <Radio
          key={option.value}
          value={option.value}
          label={option.label}
          name={name ?? fallbackName}
          density={density}
          disabled={option.disabled}
          required={required}
          checked={value === undefined ? undefined : option.value === value}
          defaultChecked={
            value === undefined && defaultValue !== undefined
              ? option.value === defaultValue
              : undefined
          }
          onChange={
            onValueChange &&
            ((event) => onValueChange(event.currentTarget.value))
          }
        />
      ))}
    </fieldset>
  );
}
