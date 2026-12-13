import type { ComponentPropsWithRef, ReactNode } from "react";
import { Icon, type IconDefinition } from "../icon";
import { icon_loader_circle } from "../control-icons.generated";
import styles from "./controls.module.css";

export type ControlSize = "s" | "m" | "l";
export type ButtonVariant = "primary" | "secondary" | "destructive" | "ghost";
const iconSize = { s: 16, m: 20, l: 24 } as const;

type Common = Omit<ComponentPropsWithRef<"button">, "children"> & {
  size?: ControlSize;
  loading?: boolean;
};
export type ButtonProps = Common & {
  children: ReactNode;
  variant?: ButtonVariant;
  icon?: IconDefinition;
};
export type IconButtonProps = Omit<Common, "aria-label" | "aria-labelledby"> & {
  label: string;
  variant?: "secondary" | "ghost";
  icon: IconDefinition;
};

export function Button({
  size = "m",
  variant = "primary",
  loading = false,
  disabled,
  icon,
  children,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={["bc-type-auth-button", styles.button, className]
        .filter(Boolean)
        .join(" ")}
      data-size={size}
      data-variant={variant}
      data-loading={loading || undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {icon && (
        <Icon
          decorative
          icon={loading ? icon_loader_circle : icon}
          size={iconSize[size]}
        />
      )}
      <span className={loading && !icon ? styles.loadingText : undefined}>
        {children}
      </span>
      {loading && !icon && (
        <span className={styles.loadingIndicator}>
          <Icon decorative icon={icon_loader_circle} size={iconSize[size]} />
        </span>
      )}
    </button>
  );
}

export function IconButton({
  label,
  size = "m",
  variant = "secondary",
  loading = false,
  disabled,
  icon,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  if (!label.trim()) throw new Error("IconButton requires an accessible name");
  return (
    <button
      {...props}
      type={type}
      className={[styles.button, styles.iconButton, className]
        .filter(Boolean)
        .join(" ")}
      data-size={size}
      data-variant={variant}
      data-loading={loading || undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={label}
    >
      <Icon
        decorative
        icon={loading ? icon_loader_circle : icon}
        size={iconSize[size]}
      />
    </button>
  );
}
