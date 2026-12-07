/**
 * @file normalizeTextFields.ts
 * @description Folds the legacy `expression` / `dataField` of text elements and table cells
 * into `content`, so the designer edits one Text field. Runs on load (`loadReport`); the
 * engine keeps reading `expression || content || dataField`, so templates nobody re-saved
 * still print the same.
 */
import type { Report, ReportElement, TableCell, TableElement, TextElement } from "../types";

type TextFields = { content?: string; dataField?: string; expression?: string };

const filled = (v: string | undefined): v is string => typeof v === "string" && v.trim() !== "";

/**
 * One item's rule, matching the engine's display precedence: `expression`, else `content`,
 * else `dataField` moved verbatim (a bare name prints as literal text today, so it is not
 * wrapped in `{}`). Returns the same object when there is nothing to fold.
 */
export function foldTextFields<T extends TextFields>(item: T): T {
  if (item.expression === undefined && item.dataField === undefined) return item;
  const { expression, dataField, ...rest } = item;
  let content: string;
  if (filled(expression)) content = expression;
  else if (filled(item.content)) content = item.content;
  else if (filled(dataField)) content = dataField;
  else content = item.content ?? "";
  return { ...rest, content } as T;
}

function foldTable(el: TableElement): TableElement {
  let changed = false;
  const cells = el.tableData.cells.map((row) =>
    row.map((cell: TableCell) => {
      const next = foldTextFields(cell);
      if (next !== cell) changed = true;
      return next;
    }),
  );
  return changed ? { ...el, tableData: { ...el.tableData, cells } } : el;
}

/** Fold every text element and table cell; returns the same report when nothing changed. */
export function normalizeTextFields(report: Report): Report {
  if (!report || !report.elements) return report;
  let changed = false;
  const elements: Record<string, ReportElement> = {};
  Object.keys(report.elements).forEach((id) => {
    const el = report.elements[id];
    let next: ReportElement = el;
    if (el && el.type === "text") next = foldTextFields(el as TextElement);
    else if (el && el.type === "table" && (el as TableElement).tableData?.cells) next = foldTable(el as TableElement);
    if (next !== el) changed = true;
    elements[id] = next;
  });
  return changed ? { ...report, elements } : report;
}
