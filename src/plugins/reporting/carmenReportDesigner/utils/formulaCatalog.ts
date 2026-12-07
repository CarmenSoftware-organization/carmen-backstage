/**
 * Catalog of every function and identifier the formula evaluator understands, for the text
 * editor's function list. DOM-free, ES5-safe. Descriptions and examples live in the designer i18n
 * (`fn.items`, keyed by `CatalogKey`); `catalogMismatch()` is run by `check:report-engine` so this
 * list cannot drift from `Evaluator.FUNCTION_NAMES` + `FORMULA_IDENTIFIERS`.
 */
import { FORMULA_FUNCTIONS, FORMULA_IDENTIFIERS } from "./formulaEngine";

export type FunctionCategory = "text" | "number" | "date" | "logic" | "aggregate" | "system";

export const CATALOG_KEYS = [
  "if", "iif", "format",
  "now", "concat", "upper", "lower", "trim", "replace", "substring", "length", "tostring", "tonumber",
  "today", "date", "todate", "year", "month", "day", "hour", "minute", "second", "dayofweek",
  "adddays", "addmonths", "addyears", "datediff",
  "abs", "round", "ceil", "floor",
  "runningtotal", "runningsum", "runningcount",
  "sum", "avg", "min", "max", "count",
  "pagenumber", "totalpages", "rowindex", "rownumber", "absrownumber",
] as const;

export type CatalogKey = (typeof CATALOG_KEYS)[number];

export interface CatalogEntry {
  /** Lower-case, equals the evaluator's name. */
  key: CatalogKey;
  /** Display case: "DateDiff", "PageNumber". */
  name: string;
  category: FunctionCategory;
  /** "DateDiff(unit, start, end)". */
  signature: string;
  /** Text inserted: "DateDiff('d', , )". */
  insert: string;
  /** Caret offset inside `insert` after insertion. */
  caret: number;
  /** "iif" -> "if", "runningsum" -> "runningtotal". */
  aliasOf?: CatalogKey;
}

/** Display order of the category sub-groups. */
export const CATALOG_CATEGORIES: readonly FunctionCategory[] = ["text", "number", "date", "logic", "aggregate", "system"];

function entry(key: CatalogKey, name: string, category: FunctionCategory, signature: string, insert: string, aliasOf?: CatalogKey): CatalogEntry {
  const paren = insert.indexOf("(");
  const e: CatalogEntry = { key, name, category, signature, insert, caret: paren === -1 ? insert.length : paren + 1 };
  // A leading empty quoted argument (field name) takes the caret inside the quotes.
  if (paren !== -1 && insert.substr(paren + 1, 2) === "''") e.caret = paren + 2;
  if (aliasOf) e.aliasOf = aliasOf;
  return e;
}

export const FORMULA_CATALOG: readonly CatalogEntry[] = [
  // text
  entry("format", "Format", "text", "Format(value, mask)", "Format(, '')"),
  entry("concat", "Concat", "text", "Concat(a, b, ...)", "Concat(, )"),
  entry("upper", "Upper", "text", "Upper(text)", "Upper()"),
  entry("lower", "Lower", "text", "Lower(text)", "Lower()"),
  entry("trim", "Trim", "text", "Trim(text)", "Trim()"),
  entry("replace", "Replace", "text", "Replace(text, find, with)", "Replace(, , )"),
  entry("substring", "Substring", "text", "Substring(text, start, length?)", "Substring(, 0)"),
  entry("length", "Length", "text", "Length(text)", "Length()"),
  entry("tostring", "ToString", "text", "ToString(value)", "ToString()"),
  entry("tonumber", "ToNumber", "text", "ToNumber(text)", "ToNumber()"),
  // number
  entry("abs", "Abs", "number", "Abs(number)", "Abs()"),
  entry("round", "Round", "number", "Round(number, digits)", "Round(, 2)"),
  entry("ceil", "Ceil", "number", "Ceil(number)", "Ceil()"),
  entry("floor", "Floor", "number", "Floor(number)", "Floor()"),
  // date
  entry("now", "Now", "date", "Now(mask?)", "Now()"),
  entry("today", "Today", "date", "Today()", "Today()"),
  entry("date", "Date", "date", "Date(year, month, day)", "Date(, , )"),
  entry("todate", "ToDate", "date", "ToDate(value, mask?)", "ToDate()"),
  entry("year", "Year", "date", "Year(date)", "Year()"),
  entry("month", "Month", "date", "Month(date)", "Month()"),
  entry("day", "Day", "date", "Day(date)", "Day()"),
  entry("hour", "Hour", "date", "Hour(date)", "Hour()"),
  entry("minute", "Minute", "date", "Minute(date)", "Minute()"),
  entry("second", "Second", "date", "Second(date)", "Second()"),
  entry("dayofweek", "DayOfWeek", "date", "DayOfWeek(date)", "DayOfWeek()"),
  entry("adddays", "AddDays", "date", "AddDays(date, n)", "AddDays(, )"),
  entry("addmonths", "AddMonths", "date", "AddMonths(date, n)", "AddMonths(, )"),
  entry("addyears", "AddYears", "date", "AddYears(date, n)", "AddYears(, )"),
  entry("datediff", "DateDiff", "date", "DateDiff(unit, start, end)", "DateDiff('d', , )"),
  // logic
  entry("if", "If", "logic", "If(condition, then, else)", "If(, , )"),
  entry("iif", "IIf", "logic", "IIf(condition, then, else)", "IIf(, , )", "if"),
  // aggregate
  entry("sum", "Sum", "aggregate", "Sum(field, scope?)", "Sum('', 'group')"),
  entry("avg", "Avg", "aggregate", "Avg(field, scope?)", "Avg('', 'group')"),
  entry("min", "Min", "aggregate", "Min(field, scope?)", "Min('', 'group')"),
  entry("max", "Max", "aggregate", "Max(field, scope?)", "Max('', 'group')"),
  entry("count", "Count", "aggregate", "Count(field?, scope?)", "Count('group')"),
  entry("runningtotal", "RunningTotal", "aggregate", "RunningTotal(field, scope?)", "RunningTotal('', 'group')"),
  entry("runningsum", "RunningSum", "aggregate", "RunningSum(field, scope?)", "RunningSum('', 'group')", "runningtotal"),
  entry("runningcount", "RunningCount", "aggregate", "RunningCount(scope?)", "RunningCount('group')"),
  // system (identifiers: no parentheses)
  entry("pagenumber", "PageNumber", "system", "PageNumber", "PageNumber"),
  entry("totalpages", "TotalPages", "system", "TotalPages", "TotalPages"),
  entry("rowindex", "RowIndex", "system", "RowIndex", "RowIndex"),
  entry("rownumber", "RowNumber", "system", "RowNumber", "RowNumber"),
  entry("absrownumber", "AbsRowNumber", "system", "AbsRowNumber", "AbsRowNumber"),
];

/** Names the engine knows that the catalog lacks (`missing`), and catalog keys the engine does not know (`extra`). Empty = in sync. */
export function catalogMismatch(): { missing: string[]; extra: string[] } {
  const engine: Record<string, true> = Object.create(null);
  const have: Record<string, true> = Object.create(null);
  const missing: string[] = [];
  const extra: string[] = [];
  const names = FORMULA_FUNCTIONS.concat(FORMULA_IDENTIFIERS);
  for (let i = 0; i < names.length; i++) engine[names[i]] = true;
  for (let i = 0; i < FORMULA_CATALOG.length; i++) {
    const k: string = FORMULA_CATALOG[i].key;
    have[k] = true;
    if (!engine[k]) extra.push(k);
  }
  for (let i = 0; i < names.length; i++) if (!have[names[i]]) missing.push(names[i]);
  return { missing, extra };
}
