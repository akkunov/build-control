import { isTopOverlay, registerOverlay } from "./document-state";
import { cycleTab, tryFocus } from "./focus";
import {
  registerModalDescendant,
  type ModalDismissReason,
} from "./modal-lifecycle";

type Options = {
  onOpenChange: (open: false, reason: ModalDismissReason) => void;
  initialFocus: () => HTMLElement | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function anchorAvailable(anchor: HTMLElement, panel: HTMLElement): boolean {
  return (
    anchor.isConnected &&
    panel.isConnected &&
    anchor.ownerDocument === panel.ownerDocument &&
    anchor.closest("dialog") === panel.closest("dialog") &&
    anchor.getClientRects().length > 0 &&
    anchor.ownerDocument.defaultView?.getComputedStyle(anchor).visibility ===
      "visible"
  );
}

/** Position in the visible viewport, not relative to a clipped scroll panel. */
export function positionPopover(
  panel: HTMLElement,
  anchor: HTMLElement,
): boolean {
  const document = panel.ownerDocument;
  const view = document.defaultView;
  if (!view || !anchorAvailable(anchor, panel)) return false;
  const viewport = view.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const width = Math.min(
    viewport?.width ?? view.innerWidth,
    document.documentElement.clientWidth,
  );
  const height = viewport?.height ?? view.innerHeight;
  const gutter = 16;
  const gap = 8;
  const right = left + width;
  const bottom = top + height;
  const rect = anchor.getBoundingClientRect();
  if (
    rect.right <= left ||
    rect.left >= right ||
    rect.bottom <= top ||
    rect.top >= bottom
  ) {
    return false;
  }

  panel.style.maxInlineSize = Math.max(1, width - gutter * 2) + "px";
  const below = Math.max(0, bottom - gutter - rect.bottom - gap);
  const above = Math.max(0, rect.top - gap - top - gutter);
  const desired = panel.scrollHeight;
  const useBelow = below >= desired || below >= above;
  const available = useBelow ? below : above;
  panel.style.maxBlockSize =
    Math.max(1, available || height - gutter * 2) + "px";
  const size = panel.getBoundingClientRect();
  const x = clamp(
    rect.left,
    left + gutter,
    Math.max(left + gutter, right - gutter - size.width),
  );
  const y = clamp(
    useBelow ? rect.bottom + gap : rect.top - gap - size.height,
    top + gutter,
    Math.max(top + gutter, bottom - gutter - size.height),
  );
  panel.style.left = x + "px";
  panel.style.top = y + "px";
  return true;
}

/**
 * Native manual popover, owned by React state. Shares the document stack but
 * never acquires a modal scroll lock. The containing modal retains its trap.
 */
export function openPopoverSession(
  panel: HTMLElement,
  candidate: HTMLElement | null,
  options: Options,
): () => void {
  const document = panel.ownerDocument;
  const currentView = document.defaultView;
  if (!currentView || !candidate || !anchorAvailable(candidate, panel)) {
    options.onOpenChange(false, "programmatic");
    return () => {};
  }
  const view = currentView;
  const anchor = candidate;

  const parent = panel.closest("dialog");
  if (parent && !parent.open) {
    options.onOpenChange(false, "programmatic");
    return () => {};
  }

  const entry = Symbol("popover");
  const release = registerOverlay(document, entry);
  let closed = false;
  let restoreOnClose = true;
  let frame = 0;
  let pointer: number | undefined;
  let outsideClick = false;
  let observer: MutationObserver | undefined;
  let resize: ResizeObserver | undefined;
  let releaseParent: (() => void) | undefined;
  const topmost = () => !closed && isTopOverlay(document, entry);
  const resetPointer = () => {
    pointer = undefined;
    outsideClick = false;
  };
  const inside = (target: EventTarget | null) =>
    target instanceof view.Node &&
    (panel.contains(target) || anchor.contains(target));

  function close(restore: boolean): void {
    if (closed) return;
    const focusInside = panel.contains(document.activeElement);
    closed = true;
    release();
    releaseParent?.();
    view.cancelAnimationFrame(frame);
    observer?.disconnect();
    resize?.disconnect();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("pointerup", onUp, true);
    document.removeEventListener("pointercancel", resetPointer, true);
    document.removeEventListener("click", onClick, true);
    view.removeEventListener("resize", schedule);
    document.removeEventListener("scroll", schedule, true);
    view.visualViewport?.removeEventListener("resize", schedule);
    view.visualViewport?.removeEventListener("scroll", schedule);
    panel.removeEventListener("toggle", onToggle);
    if (panel.matches(":popover-open")) panel.hidePopover();
    if (restore && focusInside) tryFocus(anchor, document);
  }

  function invalid(): void {
    close(false);
    options.onOpenChange(false, "programmatic");
  }

  function schedule(): void {
    if (closed || frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      if ((parent && !parent.open) || !positionPopover(panel, anchor))
        invalid();
    });
  }

  function onToggle(): void {
    if (!closed && !panel.matches(":popover-open")) invalid();
  }

  function onKey(event: KeyboardEvent): void {
    if (!topmost() || event.defaultPrevented || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) options.onOpenChange(false, "escape");
    } else if (event.key === "Tab" && parent?.open) {
      // Do not introduce a popover focus trap. Preserve the parent's trap.
      event.preventDefault();
      event.stopPropagation();
      cycleTab(parent, event.shiftKey);
    }
  }

  function onDown(event: PointerEvent): void {
    resetPointer();
    if (topmost() && event.isPrimary && event.button === 0) {
      if (!inside(event.target)) pointer = event.pointerId;
    }
  }

  function onUp(event: PointerEvent): void {
    const same = pointer === event.pointerId;
    resetPointer();
    outsideClick = topmost() && same && !inside(event.target);
  }

  function onClick(event: MouseEvent): void {
    const allowed = outsideClick;
    resetPointer();
    if (allowed && topmost() && event.detail > 0 && !inside(event.target)) {
      // A focusable outside target owns its focus after the click.
      restoreOnClose = false;
      options.onOpenChange(false, "outside");
    }
  }

  try {
    panel.showPopover();
    if (!positionPopover(panel, anchor)) {
      invalid();
      return () => {};
    }

    if (parent) {
      releaseParent = registerModalDescendant(parent, () => {
        close(false);
        return () => options.onOpenChange(false, "programmatic");
      });
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", resetPointer, true);
    document.addEventListener("click", onClick, true);
    view.addEventListener("resize", schedule);
    document.addEventListener("scroll", schedule, true);
    view.visualViewport?.addEventListener("resize", schedule);
    view.visualViewport?.addEventListener("scroll", schedule);
    panel.addEventListener("toggle", onToggle);
    observer = new MutationObserver(() => {
      if (!anchorAvailable(anchor, panel) || (parent && !parent.open))
        invalid();
      else schedule();
    });
    observer.observe(document, { childList: true, subtree: true });
    observer.observe(anchor, { attributes: true });
    if (parent) observer.observe(parent, { attributes: true });
    resize = new ResizeObserver(schedule);
    resize.observe(anchor);
    resize.observe(panel);
    const preferred = options.initialFocus();
    if (
      !preferred ||
      !panel.contains(preferred) ||
      !tryFocus(preferred, document)
    ) {
      const first = panel.querySelector<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']",
      );
      if (!tryFocus(first, document)) tryFocus(panel, document);
    }
  } catch (error) {
    close(false);
    throw error;
  }

  return () => close(restoreOnClose);
}
