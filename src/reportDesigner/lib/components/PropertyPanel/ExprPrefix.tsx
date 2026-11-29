/** Provides the ExprPrefix to its children. */
import type { ReactNode } from "react";
import { ExprPrefixContext } from "./exprContext";

export function ExprPrefix({ value, children }: { value: string; children?: ReactNode }) {
  return <ExprPrefixContext.Provider value={value}>{children}</ExprPrefixContext.Provider>;
}
