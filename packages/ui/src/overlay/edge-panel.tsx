"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { bodyType, type Density } from "../controls/field";
import { focusInitial } from "./focus";
import { OverlayFooter, OverlayHeader } from "./overlay-chrome";
import { OverlaySurface, type OverlaySurfaceProps } from "./overlay-foundation";
import styles from "./advanced-overlay.module.css";

type Common = {
  open: boolean;
  title: string;
  description?: string;
  closeLabel: string;
  density?: Density;
  onOpenChange: OverlaySurfaceProps["onOpenChange"];
  initialFocus?: () => HTMLElement | null;
  fallbackFocus?: () => HTMLElement | null;
  hostContent?: ReactNode;
};

type Action = { actionLabel: string; onAction: () => void };
type Message = { title: string; description: string };

export type DrawerProps = Common &
  Action & { cancelLabel: string } & (
    | { state: "details" | "edit"; children: ReactNode; message?: never }
    | { state: "loading" | "error"; message: Message; children?: never }
  );

export type BottomSheetProps = Common &
  (
    | {
        state: "actions";
        children: ReactNode;
        actionLabel?: never;
        onAction?: never;
        cancelLabel?: never;
        pending?: never;
      }
    | (Action & {
        state: "details";
        children: ReactNode;
        cancelLabel?: never;
        pending?: never;
      })
    | (Action & {
        state: "form";
        children: ReactNode;
        cancelLabel: string;
        pending?: boolean;
      })
  );

type EdgeProps =
  | (DrawerProps & { family: "drawer" })
  | (BottomSheetProps & { family: "sheet" });

function EdgePanel(props: EdgeProps) {
  const id = useId();
  const layout = useRef<HTMLDivElement>(null);
  const density = props.density ?? "desktop";
  const pending =
    props.family === "drawer"
      ? props.state === "loading"
      : props.state === "form" && props.pending === true;
  const form =
    props.family === "drawer"
      ? props.state === "edit"
      : props.state === "form";
  const message = props.family === "drawer" ? props.message : undefined;
  const titleId = id + "-title";
  const descriptionId = id + "-description";
  const formId = id + "-form";

  useLayoutEffect(() => {
    const element = layout.current;
    if (!props.open || !element) return;
    if (pending) {
      element.focus({ preventScroll: true });
    } else if (element.ownerDocument.activeElement === element) {
      const dialog = element.closest("dialog");
      if (dialog) focusInitial(dialog, null);
    }
  }, [props.open, pending]);

  const close = () => {
    if (props.open && !pending) props.onOpenChange(false, "close-button");
  };
  const action = () => {
    if (props.open && !pending) props.onAction?.();
  };

  return (
    <OverlaySurface
      open={props.open}
      placement={props.family === "drawer" ? "end" : "bottom"}
      labelledBy={titleId}
      {...(props.description ? { descriptionId } : {})}
      onOpenChange={props.onOpenChange}
      initialFocus={() =>
        pending ? layout.current : (props.initialFocus?.() ?? null)
      }
      {...(props.fallbackFocus ? { fallbackFocus: props.fallbackFocus } : {})}
      hostContent={props.hostContent}
      dismissOnEscape={!pending}
      dismissOnOutside={false}
      panelClassName={styles.panel ?? ""}
    >
      <div
        ref={layout}
        className={styles.layout}
        data-advanced-family={props.family}
        data-advanced-state={props.family + "-" + props.state}
        data-density={density}
        tabIndex={-1}
      >
        {props.family === "sheet" && (
          <div className={styles.handle} aria-hidden="true" />
        )}
        <OverlayHeader
          title={props.title}
          titleId={titleId}
          {...(props.description
            ? { description: props.description, descriptionId }
            : {})}
          density={density}
          close={{ label: props.closeLabel, onClose: close, disabled: pending }}
        />
        {message ? (
          <div
            className={styles.message}
            data-tone={props.state === "error" ? "error" : "neutral"}
            role={props.state === "error" ? "alert" : "status"}
          >
            <p className="bc-type-auth-heading-card">{message.title}</p>
            <p className={bodyType[density]}>{message.description}</p>
          </div>
        ) : form ? (
          <form
            id={formId}
            className={styles.fields}
            aria-busy={pending || undefined}
            onSubmit={(event) => {
              event.preventDefault();
              action();
            }}
          >
            <fieldset className={styles.fields} disabled={pending}>
              {props.children}
            </fieldset>
          </form>
        ) : (
          <div className={styles.fields}>{props.children}</div>
        )}
        {props.family === "drawer" && (
          <div className={styles.divider} aria-hidden="true" />
        )}
        {props.actionLabel && (
          <OverlayFooter
            density={density}
            loading={pending}
            {...(props.cancelLabel
              ? {
                  secondary: {
                    label: props.cancelLabel,
                    onClick: close,
                    disabled: pending,
                  },
                }
              : {})}
            primary={
              form
                ? { label: props.actionLabel, type: "submit", form: formId }
                : { label: props.actionLabel, onClick: action }
            }
          />
        )}
      </div>
    </OverlaySurface>
  );
}

/** Controlled work-panel composition; no domain operations or persistence. */
export function Drawer(props: DrawerProps) {
  return <EdgePanel {...props} family="drawer" />;
}

/** Content-driven modal sheet; the handle is a visual affordance only. */
export function BottomSheet(props: BottomSheetProps) {
  return <EdgePanel {...props} family="sheet" />;
}
