/** Conversion state shared by the element, band and source converters. */
import type { ReportElement, ReviewNoteTarget } from "../../types";

export type ConversionIssue = {
  level: "warning" | "info";
  band?: string;
  element?: string;
  message: string;
  original?: string;
  /** The designer element/band the issue is about, resolved once the report is built. */
  target?: ReviewNoteTarget;
};

export interface TotalDef {
  name: string;
  expression: string;
  totalType: string;
  /**
   * `<Total Name="Sum_X|Group_X" Expression="0" Evaluator="…"/>` and nothing else: micro-report
   * (service/template_rewrite.go) rewrites this shape before FastReport runs, so it prints a sum of X.
   */
  printService?: boolean;
}

export interface ConvCtx {
  issues: ConversionIssue[];
  /** Names of the converted data sources (everything except ADMIN_Bu). */
  sourceNames: string[];
  mainSource?: string;
  /** Field names per source name. */
  fields: Record<string, string[]>;
  totals: Record<string, TotalDef>;
  /** Designer type per `Source.Field`. */
  fieldTypes: Record<string, "number" | "date" | "string" | "boolean">;
  /** `Src.Field` keys FastReport declares as a whole-number type (System.Int32 ...). */
  intFields?: Record<string, boolean>;
  /** The one-per-report "dates read as th-TH" info issue was emitted. */
  dateNoted?: boolean;
  /** Totals already reported as inferred from their name (one issue each). */
  inferredTotals: Record<string, boolean>;
  /** Script bool flags that qualify for substitution: name -> C# right-hand side. */
  scriptFlags?: Record<string, string>;
  elements: Record<string, ReportElement>;
  usedIds: Record<string, number>;
  /** Designer band id per FRX band name. */
  bandIds: Record<string, string>;
  z: number;
  /** FRX objects (text, picture, line, shape) that became designer elements. */
  objectCount: number;
  /** GroupFooterBand count on the converted page; micro-report resets Group_X at the first one. */
  groupFooterCount?: number;
}

export function issue(ctx: ConvCtx, level: "warning" | "info", message: string, band?: string, element?: string, original?: string): void {
  const i: ConversionIssue = { level, message };
  if (band !== undefined) i.band = band;
  if (element !== undefined) i.element = element;
  if (original !== undefined) i.original = original;
  ctx.issues.push(i);
}

/** `TitleText` -> `titleText`, de-duplicated across bands and elements. */
export function uniqueId(ctx: ConvCtx, name: string | undefined, fallback: string): string {
  let base = (name || "").replace(/[^A-Za-z0-9_]/g, "");
  base = base ? base.charAt(0).toLowerCase() + base.substring(1) : fallback;
  if (base === "__proto__") base = "proto";
  const n = ctx.usedIds[base];
  if (n === undefined) {
    ctx.usedIds[base] = 1;
    return base;
  }
  let k = n + 1;
  while (ctx.usedIds[base + k] !== undefined) k++;
  ctx.usedIds[base] = k;
  ctx.usedIds[base + k] = 1;
  return base + k;
}
