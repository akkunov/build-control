"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Density } from "../controls/field";
import type { OverlaySurfaceProps } from "./overlay-foundation";
import { useOverlayParentReady } from "./overlay-foundation";
import { openPopoverSession } from "./popover-lifecycle";
import styles from "./advanced-overlay.module.css";

export type PopoverProps = {
  id: string;
  open: boolean;
  anchor: () => HTMLElement | null;
  title: string;
  state: "info" | "actions" | "filter";
  density?: Density;
  children: ReactNode;
  onOpenChange: OverlaySurfaceProps["onOpenChange"];
  initialFocus?: () => HTMLElement | null;
};

/** Render adjacent to the trigger, or inside the containing modal host. */
export function Popover(props: PopoverProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const parentReady = useOverlayParentReady();
  const effectiveOpen = props.open && parentReady;
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    if (!effectiveOpen) {
      if (wasOpen.current && latest.current.open && !parentReady) {
        latest.current.onOpenChange(false, "programmatic");
      }
      wasOpen.current = false;
      return;
    }
    const element = panel.current;
    if (!element) return;
    wasOpen.current = true;
    return openPopoverSession(element, latest.current.anchor(), {
      onOpenChange: (next, reason) => {
        if (reason === "programmatic") wasOpen.current = false;
        latest.current.onOpenChange(next, reason);
      },
      initialFocus: () => latest.current.initialFocus?.() ?? null,
    });
  }, [effectiveOpen, parentReady]);

  return (
    <div
      id={props.id}
      ref={panel}
      popover="manual"
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.popover}
      data-density={props.density ?? "desktop"}
      data-advanced-family="popover"
      data-advanced-state={"popover-" + props.state}
    >
      <h2 id={titleId} className="bc-type-auth-heading-section">
        {props.title}
      </h2>
      {props.children}
    </div>
  );
}
