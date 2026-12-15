"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Density } from "../controls/field";
import { OverlayFooter, OverlayHeader } from "./overlay-chrome";
import {
  OverlaySurface,
  type OverlaySurfaceProps,
} from "./overlay-foundation";
import styles from "./dialog.module.css";

type DialogBase = {
  open: boolean;
  title: string;
  description?: string;
  closeLabel: string;
  cancelLabel: string;
  actionLabel: string;
  density?: Density;
  children: ReactNode;
  onAction: () => void;
  onOpenChange: OverlaySurfaceProps["onOpenChange"];
  initialFocus?: () => HTMLElement | null;
  fallbackFocus?: () => HTMLElement | null;
  hostContent?: ReactNode;
  dismissOnEscape?: boolean;
  dismissOnOutside?: boolean;
};

export type DialogProps = DialogBase &
  (
    | { state: "form" | "details"; error?: never }
    | { state: "loading"; error?: never }
    | { state: "error"; error: { title: string; description: string } }
  );

/**
 * Controlled modal composition. Callers own field state, validation,
 * persistence and transitions; rendering a state never performs an action.
 */
export function Dialog(props: DialogProps) {
  const id = useId();
  const layoutRef = useRef<HTMLDivElement>(null);
  const {
    open,
    title,
    description,
    closeLabel,
    cancelLabel,
    actionLabel,
    density = "desktop",
    children,
    onAction,
    onOpenChange,
    initialFocus,
    fallbackFocus,
    hostContent,
    dismissOnEscape = true,
    dismissOnOutside = false,
    state,
    error,
  } = props;
  const pending = state === "loading";
  const isForm = state !== "details";
  const titleId = id + "-title";
  const descriptionId = id + "-description";
  const formId = id + "-form";
  useLayoutEffect(() => {
    if (open && pending) layoutRef.current?.focus({ preventScroll: true });
  }, [open, pending]);

  const requestClose = () => {
    if (open && !pending) onOpenChange(false, "close-button");
  };
  const invokeAction = () => {
    if (open && !pending) onAction();
  };

  return (
    <OverlaySurface
      open={open}
      labelledBy={titleId}
      {...(description ? { descriptionId } : {})}
      onOpenChange={onOpenChange}
      initialFocus={() => {
        if (pending) return layoutRef.current;
        return initialFocus?.() ?? null;
      }}
      {...(fallbackFocus ? { fallbackFocus } : {})}
      hostContent={hostContent}
      dismissOnEscape={!pending && dismissOnEscape}
      dismissOnOutside={!pending && dismissOnOutside}
      panelClassName={styles.panel ?? ""}
    >
      <div
        ref={layoutRef}
        className={styles.layout}
        data-density={density}
        data-dialog-state={state}
        tabIndex={-1}
      >
        <OverlayHeader
          title={title}
          titleId={titleId}
          {...(description ? { description, descriptionId } : {})}
          density={density}
          close={{
            label: closeLabel,
            onClose: requestClose,
            disabled: pending,
          }}
        />
        {isForm ? (
          <form
            id={formId}
            className={styles.body}
            onSubmit={(event) => {
              event.preventDefault();
              invokeAction();
            }}
            aria-busy={pending || undefined}
          >
            <fieldset className={styles.fields} disabled={pending}>
              {children}
            </fieldset>
            {error && (
              <div className={styles.error} role="alert">
                <p className="bc-type-auth-heading-card">{error.title}</p>
                <p
                  className={
                    density === "mobile"
                      ? "bc-type-auth-body-mobile"
                      : "bc-type-auth-body-default"
                  }
                >
                  {error.description}
                </p>
              </div>
            )}
          </form>
        ) : (
          <div className={styles.body}>{children}</div>
        )}
        <div className={styles.divider} aria-hidden="true" />
        <OverlayFooter
          density={density}
          loading={pending}
          secondary={{
            label: cancelLabel,
            disabled: pending,
            onClick: requestClose,
          }}
          primary={
            isForm
              ? { label: actionLabel, type: "submit", form: formId }
              : { label: actionLabel, onClick: invokeAction }
          }
        />
      </div>
    </OverlaySurface>
  );
}
