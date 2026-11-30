/** Provides the ExprContext to its children. */
import { useMemo, type ReactNode } from "react";
import { ExprContext } from "./exprContext";

export interface ExprProviderProps {
  target: { id: string; expressions?: Record<string, string> };
  onUpdate: (id: string, updates: { expressions?: Record<string, string> }) => void;
  children?: ReactNode;
}

export function ExprProvider({ target, onUpdate, children }: ExprProviderProps) {
  const value = useMemo(() => ({ target, onUpdate }), [target, onUpdate]);
  return <ExprContext.Provider value={value}>{children}</ExprContext.Provider>;
}
