import {
  acquireScrollLock,
  isTopOverlay,
  registerOverlay,
} from "./document-state";
import { asHTMLElement, cycleTab, focusInitial, tryFocus } from "./focus";

export type ModalDismissReason =
  "escape" | "outside" | "close-button" | "programmatic";

type ModalOptions = {
  onOpenChange: (open: false, reason: ModalDismissReason) => void;
  initialFocus?: () => HTMLElement | null;
  fallbackFocus?: () => HTMLElement | null;
  dismissOnEscape?: () => boolean;
  dismissOnOutside?: () => boolean;
};

type CloseDescendant = () => (() => void) | undefined;
const owners = new WeakSet<HTMLDialogElement>();
const closing = new WeakSet<HTMLDialogElement>();
type ModalMap = Map<HTMLDialogElement, CloseDescendant>;
const active = new WeakMap<Document, ModalMap>();
const hosted = new WeakMap<HTMLDialogElement, Set<CloseDescendant>>();

// A nonmodal top-layer descendant must release its stack entry before
// the owning modal decides whether it is topmost and restores focus.
export function registerModalDescendant(
  dialog: HTMLDialogElement,
  close: CloseDescendant,
): () => void {
  const children = hosted.get(dialog) ?? new Set<CloseDescendant>();
  children.add(close);
  hosted.set(dialog, children);
  return () => {
    children.delete(close);
    if (children.size === 0 && hosted.get(dialog) === children) {
      hosted.delete(dialog);
    }
  };
}

function closeHosted(dialog: HTMLDialogElement): (() => void)[] {
  const notifications: (() => void)[] = [];
  for (const close of Array.from(hosted.get(dialog) ?? []).reverse()) {
    const callback = close();
    if (callback) notifications.push(callback);
  }
  return notifications;
}

type Session = {
  trigger: HTMLElement | null;
  releaseStack: () => void;
  releaseScroll: () => void;
};

// Internal controller: the caller owns the open state and the dialog element.
// Do not set its open attribute or invoke native show/close directly.
export function createModalLifecycle(
  dialog: HTMLDialogElement,
  options: ModalOptions,
) {
  if (owners.has(dialog)) throw new Error("Dialog already has a controller");
  owners.add(dialog);
  const document = dialog.ownerDocument;
  const entry = Symbol("modal");
  let session: Session | undefined;
  let disposed = false;
  let pointer: number | undefined;
  let outsideClick = false;

  const isTop = () => Boolean(session) && isTopOverlay(document, entry);
  const resetPointer = () => {
    pointer = undefined;
    outsideClick = false;
  };
  const restore = (trigger: HTMLElement | null) => {
    if (!tryFocus(trigger, document)) {
      tryFocus(options.fallbackFocus?.(), document);
    }
  };

  function requestClose(reason: ModalDismissReason): void {
    if (!isTop() || !dialog.open) return;
    if (reason === "escape" && options.dismissOnEscape?.() === false) return;
    if (reason === "outside" && options.dismissOnOutside?.() !== true) return;
    options.onOpenChange(false, reason);
  }

  function finishSession(close: boolean, restoreFocus: boolean): void {
    const current = session;
    if (!current) return;
    const wasTop = isTop();
    session = undefined;
    resetPointer();
    const sessions = active.get(document);
    sessions?.delete(dialog);
    if (sessions?.size === 0) active.delete(document);
    try {
      if (close && dialog.open) dialog.close();
    } finally {
      current.releaseStack();
      current.releaseScroll();
      if (restoreFocus && wasTop) restore(current.trigger);
    }
  }

  function closeForAncestor(): (() => void) | undefined {
    if (!session) return;
    closing.add(dialog);
    let notifications: (() => void)[] = [];
    try {
      notifications = closeHosted(dialog);
      finishSession(true, false);
    } finally {
      closing.delete(dialog);
    }
    return () => {
      for (const callback of notifications) callback();
      if (!disposed) options.onOpenChange(false, "programmatic");
    };
  }

  function finish(close: boolean, notify = true): void {
    if (!session || closing.has(dialog)) return;
    closing.add(dialog);
    const notifications: (() => void)[] = [];
    try {
      const sessions = active.get(document);
      const descendants = Array.from(sessions ?? []).reverse();
      for (const [element, closeChild] of descendants) {
        if (element !== dialog && dialog.contains(element)) {
          const callback = closeChild();
          if (callback) notifications.push(callback);
        }
      }
      notifications.push(...closeHosted(dialog));
    } finally {
      try {
        finishSession(close, true);
      } finally {
        closing.delete(dialog);
      }
    }
    // An ancestor closing invalidates child open state, even if a dismissal
    // policy would reject a user gesture. Notify only after resources unwind.
    if (notify) {
      for (const callback of notifications) callback();
    }
  }

  function setOpen(open: boolean): void {
    if (disposed) throw new Error("Modal controller disposed");
    if (!open) {
      finish(true);
      return;
    }
    if (session) return;
    if (dialog.open || !dialog.isConnected || closing.has(dialog)) {
      throw new Error("Modal requires a closed, connected dialog");
    }
    let ancestor = dialog.parentElement?.closest("dialog");
    while (ancestor) {
      if (!ancestor.open || closing.has(ancestor)) {
        throw new Error("Ancestor dialog must be open and not closing");
      }
      ancestor = ancestor.parentElement?.closest("dialog");
    }
    const trigger = asHTMLElement(document.activeElement, document);
    const releaseStack = registerOverlay(document, entry);
    try {
      const releaseScroll = acquireScrollLock(document);
      const current = { trigger, releaseStack, releaseScroll };
      session = current;
      const sessions = active.get(document) ?? new Map();
      sessions.set(dialog, closeForAncestor);
      active.set(document, sessions);
      dialog.showModal();
      if (session === current && dialog.open) {
        focusInitial(dialog, options.initialFocus?.());
      }
    } catch (error) {
      finish(true, false);
      releaseStack();
      throw error;
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!isTop() || event.defaultPrevented || event.isComposing) return;
    const modified = event.altKey || event.ctrlKey || event.metaKey;
    if (event.key === "Tab" && !modified) {
      event.preventDefault();
      cycleTab(dialog, event.shiftKey);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat) requestClose("escape");
    }
  }

  function onCancel(event: Event): void {
    event.preventDefault();
    requestClose("escape");
  }

  function outside(event: MouseEvent): boolean {
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX >= rect.right ||
      event.clientY < rect.top ||
      event.clientY >= rect.bottom
    );
  }

  function onPointerDown(event: PointerEvent): void {
    resetPointer();
    if (!isTop() || !event.isPrimary || event.button !== 0) return;
    if (outside(event)) pointer = event.pointerId;
  }

  function onPointerUp(event: PointerEvent): void {
    const same = pointer === event.pointerId;
    resetPointer();
    outsideClick = isTop() && same && outside(event);
  }

  function onClick(event: MouseEvent): void {
    const allowed = outsideClick;
    resetPointer();
    if (allowed && event.detail > 0 && outside(event)) {
      requestClose("outside");
    }
  }

  function onSubmit(event: SubmitEvent): void {
    if (!isTop() || event.defaultPrevented) return;
    const view = document.defaultView;
    if (!view || !(event.target instanceof view.HTMLFormElement)) return;
    const method = event.submitter?.getAttribute("formmethod");
    if ((method ?? event.target.method).toLowerCase() !== "dialog") return;
    event.preventDefault();
    requestClose("close-button");
  }

  function onNativeClose(): void {
    if (!session || dialog.open) return;
    // Unexpected native close: fail safe, never leave the document locked.
    finish(false);
    options.onOpenChange(false, "programmatic");
  }

  dialog.addEventListener("keydown", onKeyDown);
  dialog.addEventListener("cancel", onCancel);
  dialog.addEventListener("pointerdown", onPointerDown);
  dialog.addEventListener("pointerup", onPointerUp);
  dialog.addEventListener("pointercancel", resetPointer);
  dialog.addEventListener("click", onClick);
  dialog.addEventListener("submit", onSubmit);
  dialog.addEventListener("close", onNativeClose);

  return {
    setOpen,
    requestClose,
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        finish(true, false);
      } finally {
        owners.delete(dialog);
        dialog.removeEventListener("keydown", onKeyDown);
        dialog.removeEventListener("cancel", onCancel);
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
        dialog.removeEventListener("pointercancel", resetPointer);
        dialog.removeEventListener("click", onClick);
        dialog.removeEventListener("submit", onSubmit);
        dialog.removeEventListener("close", onNativeClose);
      }
    },
  };
}
