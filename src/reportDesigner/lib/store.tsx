import { createContext, useContext, type ReactNode } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";
import { useStore } from "zustand";
import { createState, type DesignerState, type SetFn } from "../store/designerState";
import type { Report } from "../types";

/** Per-instance designer store (no module singleton, so several designers can coexist). */
export function createDesignerStore(initial?: Report): StoreApi<DesignerState> {
  const store = createStore<DesignerState>((set, get) => createState(set as SetFn, get));
  if (initial) {
    store.getState().loadReport(initial);
  }
  return store;
}

const StoreContext = createContext<StoreApi<DesignerState> | null>(null);

export function DesignerStoreProvider({
  store,
  children,
}: {
  store: StoreApi<DesignerState>;
  children: ReactNode;
}) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useDesignerStoreApi(): StoreApi<DesignerState> {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useDesignerStore must be used inside <DesignerStoreProvider>");
  return store;
}

export function useDesignerStore<T>(selector: (s: DesignerState) => T): T {
  return useStore(useDesignerStoreApi(), selector);
}
