"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createModalLifecycle,
  type ModalDismissReason,
} from "./modal-lifecycle";
import styles from "./overlay-foundation.module.css";

type AccessibleName =
  { label: string; labelledBy?: never } | { label?: never; labelledBy: string };

type SurfaceOptions = {
  onOpenChange: (open: false, reason: ModalDismissReason) => void;
  initialFocus?: () => HTMLElement | null;
  fallbackFocus?: () => HTMLElement | null;
  dismissOnEscape?: boolean;
  dismissOnOutside?: boolean;
};

export type OverlaySurfaceProps = AccessibleName &
  SurfaceOptions & {
    open: boolean;
    descriptionId?: string;
    role?: "dialog" | "alertdialog";
    scrim?: "dimmed" | "transparent";
    children: ReactNode;
    hostContent?: ReactNode;
    panelClassName?: string;
    placement?: "center" | "end" | "bottom";
  };

// The parent becomes ready only after entering the native top layer.
// Child layout effects can run before parent effects on initial mount.
const ParentReady = createContext(true);

export function useOverlayParentReady() {
  return useContext(ParentReady);
}

export function OverlaySurface(props: OverlaySurfaceProps) {
  const {
    open,
    label,
    labelledBy,
    descriptionId,
    role = "dialog",
    scrim = "dimmed",
    children,
    hostContent,
    panelClassName,
    placement = "center",
  } = props;
  const parentReady = useContext(ParentReady);
  const effectiveOpen = open && parentReady;
  const [ready, setReady] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const latest = useRef(props);
  const controller = useRef<ReturnType<typeof createModalLifecycle> | null>(
    null,
  );

  // Read only committed props from native event listeners.
  useLayoutEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const lifecycle = createModalLifecycle(dialog, {
      onOpenChange(next, reason) {
        if (!dialog.open) setReady(false);
        latest.current.onOpenChange(next, reason);
      },
      initialFocus: () => latest.current.initialFocus?.() ?? null,
      fallbackFocus: () => latest.current.fallbackFocus?.() ?? null,
      dismissOnEscape: () => latest.current.dismissOnEscape !== false,
      dismissOnOutside: () => latest.current.dismissOnOutside === true,
    });
    controller.current = lifecycle;
    return () => {
      lifecycle.dispose();
      controller.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    controller.current?.setOpen(effectiveOpen);
    setReady(effectiveOpen);
  }, [effectiveOpen]);

  // Do not render the native open attribute: SSR and the first hydration
  // render must be identical. showModal owns entry into the top layer.
  // The host is a DOM descendant, not a portal to document.body.
  return (
    <dialog
      ref={dialogRef}
      className={styles.surface}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={descriptionId}
      aria-modal="true"
      role={role}
      data-overlay-scrim={scrim}
      data-overlay-placement={placement}
    >
      <ParentReady.Provider value={ready}>
        <div
          className={[styles.panel, panelClassName].filter(Boolean).join(" ")}
        >
          {children}
        </div>
        <div className={styles.host} data-overlay-host="">
          {hostContent}
        </div>
      </ParentReady.Provider>
    </dialog>
  );
}
