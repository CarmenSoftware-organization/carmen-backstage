/**
 * @file exprContext.tsx
 * @description React contexts shared by the property grid components.
 */
import { createContext } from "react";

/** The element/band whose `expressions` map the bindable rows edit. */
export interface ExprCtx {
  target: { id: string; expressions?: Record<string, string> };
  onUpdate: (id: string, updates: { expressions?: Record<string, string> }) => void;
}

export const ExprContext = createContext<ExprCtx | null>(null);
/** Path prefix for bindings below a nested object (e.g. one table cell). */
export const ExprPrefixContext = createContext<string>("");
/** True while a search is active or the grid is sorted A-Z: sections render open. */
export const ForceOpenContext = createContext<boolean>(false);
