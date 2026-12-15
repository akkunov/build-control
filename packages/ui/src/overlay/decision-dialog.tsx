"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { bodyType, type Density } from "../controls/field";
import { Icon } from "../icon";
import {
  icon_circle_check,
  icon_info,
} from "../icons.generated";
import { OverlayFooter, OverlayHeader } from "./overlay-chrome";
import { OverlaySurface, type OverlaySurfaceProps } from "./overlay-foundation";
import styles from "./decision-dialog.module.css";

type Status =
  | { status: "ready" | "pending"; errorMessage?: never }
  | { status: "error"; errorMessage: string };

type Common = Status & {
  open: boolean;
  title: string;
  description: string;
  actionLabel: string;
  density?: Density;
  onAction: () => void;
  onOpenChange: OverlaySurfaceProps["onOpenChange"];
};

export type ConfirmationProps = Common & {
  variant: "approve" | "reject";
  cancelLabel: string;
  closeLabel: string;
  children: ReactNode;
};

export type AlertDialogProps = Common &
  (
    | { variant: "info" | "warning" | "error"; cancelLabel?: never }
    | { variant: "destructive"; cancelLabel: string }
  );

type DecisionProps =
  | (ConfirmationProps & { family: "confirmation" })
  | (AlertDialogProps & { family: "alert" });

const icons = {
  approve: icon_circle_check,
  reject: icon_circle_check,
  info: icon_info,
  warning: icon_info,
  destructive: icon_info,
  error: icon_info,
} as const;

function DecisionSurface(props: DecisionProps) {
  const id = useId();
  const layout = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const pending = props.status === "pending";
  const isConfirmation = props.family === "confirmation";
  const destructive =
    props.variant === "reject" || props.variant === "destructive";
  const density = props.density ?? "desktop";
  const formId = id + "-form";
  const titleId = id + "-title";
  const descriptionId = id + "-description";

  const safeFocus = () => cancel.current ?? primary.current;
  useLayoutEffect(() => {
    if (!props.open) return;
    if (pending) layout.current?.focus({ preventScroll: true });
    else if (document.activeElement === layout.current)
      safeFocus()?.focus({ preventScroll: true });
  }, [props.open, pending]);

  const close = () => {
    if (props.open && !pending) props.onOpenChange(false, "close-button");
  };
  const action = () => {
    if (props.open && !pending) props.onAction();
  };

  return (
    <OverlaySurface
      open={props.open}
      role={isConfirmation ? "dialog" : "alertdialog"}
      labelledBy={titleId}
      descriptionId={descriptionId}
      onOpenChange={props.onOpenChange}
      initialFocus={() => (pending ? layout.current : safeFocus())}
      dismissOnEscape={!pending}
      dismissOnOutside={false}
      panelClassName={styles.panel ?? ""}
    >
      <div
        ref={layout}
        className={styles.layout}
        data-family={props.family}
        data-density={density}
        data-decision-variant={props.variant}
        data-decision-status={props.status}
        tabIndex={-1}
      >
        {props.family === "confirmation" && (
          <OverlayHeader
            title={props.title}
            titleId={titleId}
            density={density}
            close={{
              label: props.closeLabel,
              onClose: close,
              disabled: pending,
            }}
          />
        )}
        <span className={styles.symbol} data-tone={props.variant}>
          <Icon decorative icon={icons[props.variant]} size={24} />
        </span>
        {props.family === "alert" && (
          <OverlayHeader
            title={props.title}
            titleId={titleId}
            density={density}
          />
        )}
        <p
          id={descriptionId}
          className={[bodyType[density], styles.description].join(" ")}
        >
          {props.description}
        </p>
        {props.family === "confirmation" && (
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              action();
            }}
            aria-busy={pending || undefined}
          >
            <fieldset className={styles.fields} disabled={pending}>
              {props.children}
            </fieldset>
          </form>
        )}
        {props.status === "error" && (
          <p className={styles.error} role="alert">
            {props.errorMessage}
          </p>
        )}
        {isConfirmation && (
          <div className={styles.divider} aria-hidden="true" />
        )}
        <OverlayFooter
          density={density}
          loading={pending}
          destructive={destructive}
          {...(props.cancelLabel
            ? {
                secondary: {
                  label: props.cancelLabel,
                  onClick: close,
                  disabled: pending,
                  buttonRef: cancel,
                },
              }
            : {})}
          primary={
            isConfirmation
              ? {
                  label: props.actionLabel,
                  type: "submit",
                  form: formId,
                  buttonRef: primary,
                }
              : {
                  label: props.actionLabel,
                  onClick: action,
                  buttonRef: primary,
                }
          }
        />
      </div>
    </OverlaySurface>
  );
}

/** Caller owns validation, asynchronous state and all domain operations. */
export function Confirmation(props: ConfirmationProps) {
  return <DecisionSurface {...props} family="confirmation" />;
}

/** Critical messages and explicit decisions, with no automatic dismissal. */
export function AlertDialog(props: AlertDialogProps) {
  return <DecisionSurface {...props} family="alert" />;
}
