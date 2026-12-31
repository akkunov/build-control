type StackEntry = symbol;

const stacks = new WeakMap<Document, StackEntry[]>();

export function registerOverlay(
  document: Document,
  entry: StackEntry,
): () => void {
  const stack = stacks.get(document) ?? [];
  if (stack.includes(entry)) throw new Error("Overlay already registered");
  stacks.set(document, stack);
  stack.push(entry);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const index = stack.indexOf(entry);
    if (index !== -1) stack.splice(index, 1);
    if (stack.length === 0) stacks.delete(document);
  };
}

export function isTopOverlay(document: Document, entry: StackEntry): boolean {
  return stacks.get(document)?.at(-1) === entry;
}

type SavedProperty = { name: string; value: string; priority: string };
type Lock = { count: number; restore: () => void };
const locks = new WeakMap<Document, Lock>();

export function acquireScrollLock(document: Document): () => void {
  let lock = locks.get(document);
  if (!lock) {
    const root = document.documentElement;
    const view = document.defaultView;
    if (!view) throw new Error("Scroll lock requires a window");
    const style = root.style;
    const properties = ["overflow-x", "overflow-y", "padding-right"];
    const saved: SavedProperty[] = properties.map((name) => ({
      name,
      value: style.getPropertyValue(name),
      priority: style.getPropertyPriority(name),
    }));
    // clientWidth rounds to whole CSS pixels. At fractional display scales
    // compensate only the space actually released, including stable gutters.
    const before = root.getBoundingClientRect().width;
    const padding = view.getComputedStyle(root).paddingRight;
    style.setProperty("overflow-x", "hidden", "important");
    style.setProperty("overflow-y", "hidden", "important");
    const gutter =
      (root.getBoundingClientRect().width - before) /
      (root.currentCSSZoom || 1);
    if (gutter > 0) {
      style.setProperty(
        "padding-right",
        `calc(${padding} + ${gutter}px)`,
        "important",
      );
    }
    lock = {
      count: 0,
      restore: () => {
        for (const { name, value, priority } of saved) {
          if (value) style.setProperty(name, value, priority);
          else style.removeProperty(name);
        }
      },
    };
    locks.set(document, lock);
  }
  const acquired = lock;
  acquired.count += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    acquired.count -= 1;
    if (acquired.count === 0) {
      acquired.restore();
      locks.delete(document);
    }
  };
}
