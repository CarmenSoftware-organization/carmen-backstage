import { createContext, useCallback, useContext, type RefObject } from "react";

/** The instance's `.rd-root` element, so DOM lookups stay inside one designer/viewer. */
export const RootRefContext = createContext<RefObject<HTMLElement | null> | null>(null);

/** Finds the first match inside this instance's root (never another instance's). */
export function useRootQuery(): <T extends Element>(selector: string) => T | null {
  const root = useContext(RootRefContext);
  return useCallback(
    <T extends Element>(selector: string) => root?.current?.querySelector<T>(selector) ?? null,
    [root],
  );
}

/** The `.rd-root` the user last pressed a pointer in; global shortcuts go to that instance only. */
let lastActiveRoot: Element | null = null;

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (e) => {
      const hit = e.target instanceof Element ? e.target.closest(".rd-root") : null;
      if (hit) lastActiveRoot = hit;
    },
    true,
  );
}

/** Whether a window-level keydown at `target` belongs to the instance rooted at `root`. */
export function ownsKeyEvent(root: Element | null, target: EventTarget | null): boolean {
  if (!root) return true;
  if (target instanceof Node && root.contains(target)) return true;
  const idle = !(target instanceof Element) || target === document.body || target === document.documentElement;
  return idle && (lastActiveRoot === null || lastActiveRoot === root);
}
