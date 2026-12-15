const selector =
  "a[href],button,input,select,textarea,summary,[tabindex],[contenteditable]";

export function asHTMLElement(
  element: Element | null,
  document: Document,
): HTMLElement | null {
  const view = document.defaultView;
  return view && element instanceof view.HTMLElement ? element : null;
}

function isAvailable(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  if (!view || !element.isConnected) return false;
  if (element.closest("[hidden], [inert]")) return false;
  if (element.matches(":disabled")) return false;
  const style = view.getComputedStyle(element);
  return style.visibility === "visible" && element.getClientRects().length > 0;
}

export function tryFocus(
  element: HTMLElement | null | undefined,
  document: Document,
): boolean {
  if (!element || element.ownerDocument !== document) return false;
  if (!isAvailable(element)) return false;
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

function namedRadio(element: HTMLElement): element is HTMLInputElement {
  const view = element.ownerDocument.defaultView;
  return Boolean(
    view &&
      element instanceof view.HTMLInputElement &&
      element.type === "radio" &&
      element.name,
  );
}

export function tabStops(dialog: HTMLDialogElement): HTMLElement[] {
  const document = dialog.ownerDocument;
  const candidates = Array.from(dialog.querySelectorAll(selector))
    .map((element) => asHTMLElement(element, document))
    .filter((element): element is HTMLElement => {
      if (!element || element.closest("dialog") !== dialog) return false;
      return element.tabIndex >= 0 && isAvailable(element);
    });
  const stops = candidates.filter((element) => {
    if (!namedRadio(element)) return true;
    const group = candidates.filter(
      (candidate) =>
        namedRadio(candidate) &&
        candidate.name === element.name &&
        candidate.form === element.form,
    );
    const checked = group.find(
      (candidate) => namedRadio(candidate) && candidate.checked,
    );
    return element === (checked ?? group[0]);
  });
  // Positive tabindex precedes natural DOM order; stable sort preserves ties.
  return stops.sort((a, b) => {
    const rank = (element: HTMLElement) => element.tabIndex || Infinity;
    return rank(a) === rank(b) ? 0 : rank(a) - rank(b);
  });
}

export function focusInitial(
  dialog: HTMLDialogElement,
  preferred: HTMLElement | null | undefined,
): void {
  const document = dialog.ownerDocument;
  if (preferred && dialog.contains(preferred)) {
    const belongs = preferred.closest("dialog") === dialog;
    if (belongs && tryFocus(preferred, document)) {
      return;
    }
  }
  for (const element of tabStops(dialog)) {
    if (tryFocus(element, document)) return;
  }
  tryFocus(dialog, document);
}

export function cycleTab(dialog: HTMLDialogElement, backwards: boolean): void {
  const document = dialog.ownerDocument;
  const stops = tabStops(dialog);
  if (!stops.length) {
    tryFocus(dialog, document);
    return;
  }
  const current = asHTMLElement(document.activeElement, document);
  const index = current ? stops.indexOf(current) : -1;
  const start = backwards
    ? index < 0
      ? stops.length - 1
      : (index + stops.length - 1) % stops.length
    : (index + 1) % stops.length;
  for (let step = 0; step < stops.length; step += 1) {
    const offset = backwards ? -step : step;
    const next = (start + offset + stops.length) % stops.length;
    if (tryFocus(stops[next], document)) return;
  }
  tryFocus(dialog, document);
}
