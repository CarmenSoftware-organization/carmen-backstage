import { devLog } from "./devLog";
import { REPORT_PARAM_KEYS } from "../engine/params";
/**
 * Sandboxed formula engine: lexer -> recursive descent parser -> AST evaluator.
 *
 * Supported syntax:
 *  - arithmetic + - * / %, comparison < > <= >= == !=, logic && || !, nullish ??
 *  - {field.path} and {items[0].price} data references, [Param] parameter references
 *  - If/IIf (lazy), Sum/Avg/Min/Max/Count (scoped), RunningSum/RunningTotal/RunningCount,
 *    Now, Concat, Upper, Lower, Trim, Replace, Substring, Length, ToString, ToNumber,
 *    Format (number masks incl. "pos;neg;zero" sections, date masks), Abs, Round, Ceil, Floor
 *  - date functions: Today, Date(y,m,d), ToDate(text[, mask]), Year, Month, Day, Hour, Minute,
 *    Second, DayOfWeek (Sunday = 1), AddDays, AddMonths, AddYears (clamped to month end),
 *    DateDiff('d'|'m'|'y', start, end). They take Dates or ISO text and give "" for a non date.
 *    A Date that reaches text (Concat, ToString, {…} substitution, a whole-cell result) prints
 *    yyyy-MM-dd HH:mm:ss.
 *  - date masks: yyyy yy (year) bbbb bb (Buddhist year) MMMM MMM MM M (month) dddd ddd dd d (day)
 *    HH H hh h (hour) mm ss tt (AM/PM). A leading [th] or [en] picks the language of month and
 *    weekday names and of tt. Quote literal text: 'Due: 'dd/MM/yyyy ('' is one quote). Unmasked
 *    dates and Now() print yyyy-MM-dd HH:mm:ss.
 *  - system identifiers PageNumber, TotalPages, RowIndex, RowNumber (1-based, restarts per innermost
 *    group), AbsRowNumber (1-based, never restarts)
 */

// ─── Tokens ──────────────────────────────────────────────────────

export type TokenType =
  | "NUMBER"
  | "STRING"
  | "IDENTIFIER"
  | "FIELD"
  | "PARAMETER"
  | "OPERATOR"
  | "LPAREN"
  | "RPAREN"
  | "COMMA"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
}

/**
 * Resolve a dotted / bracketed path ("a.b[0].c") against an object.
 * Returns undefined as soon as a segment is missing.
 */
export function getNestedProperty(obj: any, path: string): any {
  if (obj == null) return undefined;
  const normalized = path.replace(/\[(\w+)\]/g, ".$1").replace(/^\./, "");
  let cur = obj;
  for (const part of normalized.split(".")) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

// ─── Lexer ───────────────────────────────────────────────────────

// Longest operators first so ">=" wins over ">".
const OPERATORS = ["??", "&&", "||", "==", "!=", ">=", "<=", ">", "<", "+", "-", "*", "/", "%", "!"];

export class Lexer {
  private src: string;
  private i = 0;

  constructor(input: string) {
    this.src = input;
  }

  /** Read a delimited reference such as {...} or [...], honouring nesting. */
  private readNested(open: string, close: string): string {
    this.i++; // opening char
    let depth = 1;
    let out = "";
    while (this.i < this.src.length) {
      const c = this.src[this.i];
      if (c === open) depth++;
      else if (c === close) depth--;
      this.i++;
      if (depth === 0) break;
      out += c;
    }
    return out;
  }

  public tokenize(): Token[] {
    const tokens: Token[] = [];
    const s = this.src;
    while (this.i < s.length) {
      while (this.i < s.length && /\s/.test(s[this.i])) this.i++;
      if (this.i >= s.length) break;
      const ch = s[this.i];

      if (/\d/.test(ch)) {
        let num = "";
        while (this.i < s.length && (/\d/.test(s[this.i]) || s[this.i] === ".")) num += s[this.i++];
        tokens.push({ type: "NUMBER", value: num });
        continue;
      }

      if (ch === '"' || ch === "'") {
        this.i++;
        let str = "";
        while (this.i < s.length && s[this.i] !== ch) {
          if (s[this.i] === "\\") {
            this.i++;
            if (this.i < s.length) str += s[this.i++];
          } else {
            str += s[this.i++];
          }
        }
        if (s[this.i] === ch) this.i++;
        tokens.push({ type: "STRING", value: str });
        continue;
      }

      if (ch === "{") {
        tokens.push({ type: "FIELD", value: this.readNested("{", "}") });
        continue;
      }
      if (ch === "[") {
        tokens.push({ type: "PARAMETER", value: this.readNested("[", "]") });
        continue;
      }

      if (ch === "(") {
        this.i++;
        tokens.push({ type: "LPAREN", value: "(" });
        continue;
      }
      if (ch === ")") {
        this.i++;
        tokens.push({ type: "RPAREN", value: ")" });
        continue;
      }
      if (ch === ",") {
        this.i++;
        tokens.push({ type: "COMMA", value: "," });
        continue;
      }

      const op = OPERATORS.find((o) => s.startsWith(o, this.i));
      if (op) {
        this.i += op.length;
        tokens.push({ type: "OPERATOR", value: op });
        continue;
      }

      if (/[a-zA-Z_]/.test(ch)) {
        let id = "";
        while (this.i < s.length && /[a-zA-Z0-9_]/.test(s[this.i])) id += s[this.i++];
        tokens.push({ type: "IDENTIFIER", value: id });
        continue;
      }

      // unknown character: surface it as an operator token (the parser rejects it)
      tokens.push({ type: "OPERATOR", value: ch });
      this.i++;
    }
    tokens.push({ type: "EOF", value: "" });
    return tokens;
  }
}

// ─── AST ─────────────────────────────────────────────────────────

export type ASTNode =
  | { type: "Literal"; value: any }
  | { type: "Field"; path: string }
  | { type: "Parameter"; name: string }
  | { type: "Identifier"; name: string }
  | { type: "UnaryExpression"; operator: string; argument: ASTNode }
  | { type: "BinaryExpression"; operator: string; left: ASTNode; right: ASTNode }
  | { type: "FunctionCall"; name: string; arguments: ASTNode[] };

// ─── Parser ──────────────────────────────────────────────────────

/** Binary operator levels, loosest first. */
const BINARY_LEVELS: string[][] = [
  ["??"],
  ["||"],
  ["&&"],
  ["==", "!="],
  [">", "<", ">=", "<="],
  ["+", "-"],
  ["*", "/", "%"],
];

export class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private atEnd(): boolean {
    return this.peek().type === "EOF";
  }

  private take(): Token {
    const t = this.peek();
    if (!this.atEnd()) this.pos++;
    return t;
  }

  private is(type: TokenType): boolean {
    return !this.atEnd() && this.peek().type === type;
  }

  private takeOperator(ops: string[]): string | null {
    const t = this.peek();
    if (!this.atEnd() && t.type === "OPERATOR" && ops.includes(t.value)) {
      this.pos++;
      return t.value;
    }
    return null;
  }

  private expect(type: TokenType, message: string): Token {
    if (this.is(type)) return this.take();
    throw new Error(`${message} (Found token '${this.peek().type}' with value '${this.peek().value}' at index ${this.pos})`);
  }

  public parse(): ASTNode {
    return this.binary(0);
  }

  private binary(level: number): ASTNode {
    if (level >= BINARY_LEVELS.length) return this.unary();
    let left = this.binary(level + 1);
    let op: string | null;
    while ((op = this.takeOperator(BINARY_LEVELS[level]))) {
      const right = this.binary(level + 1);
      left = { type: "BinaryExpression", operator: op, left, right };
    }
    return left;
  }

  private unary(): ASTNode {
    const op = this.takeOperator(["-", "!"]);
    if (op) return { type: "UnaryExpression", operator: op, argument: this.unary() };
    return this.primary();
  }

  private primary(): ASTNode {
    if (this.is("NUMBER")) {
      const raw = this.take().value;
      return { type: "Literal", value: raw.includes(".") ? parseFloat(raw) : parseInt(raw, 10) };
    }
    if (this.is("STRING")) return { type: "Literal", value: this.take().value };
    if (this.is("FIELD")) return { type: "Field", path: this.take().value };
    if (this.is("PARAMETER")) return { type: "Parameter", name: this.take().value };

    if (this.atEnd()) throw new Error("Unexpected end of expression");

    if (this.is("IDENTIFIER")) {
      const name = this.take().value;
      if (this.is("LPAREN")) {
        this.take();
        const args: ASTNode[] = [];
        if (!this.is("RPAREN")) {
          do {
            args.push(this.parse());
          } while (this.is("COMMA") && this.take());
        }
        this.expect("RPAREN", "Expect ')' after function arguments.");
        return { type: "FunctionCall", name, arguments: args };
      }
      if (name === "true") return { type: "Literal", value: true };
      if (name === "false") return { type: "Literal", value: false };
      if (name === "null") return { type: "Literal", value: null };
      return { type: "Identifier", name };
    }

    if (this.is("LPAREN")) {
      this.take();
      const inner = this.parse();
      this.expect("RPAREN", "Expect ')' after expression.");
      return inner;
    }

    throw new Error(`Unexpected token inside expression: '${this.peek().value}'`);
  }
}

// ─── Evaluator ───────────────────────────────────────────────────

export class Evaluator {
  private data: any;
  private ctx: any = {};

  constructor(data?: any, renderContext?: any) {
    this.data = data;
    if (renderContext) this.ctx = renderContext;
  }

  public evaluate(node: ASTNode): any {
    switch (node.type) {
      case "Literal":
        return node.value;

      case "Field": {
        const v = getNestedProperty(this.data, node.path);
        if (v === undefined && Array.isArray(this.ctx?.allData)) {
          const c = getNestedProperty(this.ctx, node.path);
          if (c !== undefined) return c;
        }
        if (v === undefined && this.ctx?.sources) {
          const dot = node.path.indexOf(".");
          if (dot > 0) {
            const src = this.ctx.sources[node.path.slice(0, dot)];
            if (src) {
              const sv = getNestedProperty(src, node.path.slice(dot + 1));
              return sv === undefined ? "" : sv;
            }
          }
        }
        return v;
      }

      case "Parameter": {
        const rn = rowNumberOf(node.name, this.data);
        if (rn !== undefined) return rn;
        if (node.name.toLowerCase() === "rowindex") {
          if (this.data?.__rowIndex !== undefined) return this.data.__rowIndex;
          return this.data?.rowIndex !== undefined ? this.data.rowIndex : 0;
        }
        const params = this.ctx?.parameters;
        if (params && params[node.name] !== undefined) return params[node.name];
        if (this.ctx?.[node.name] !== undefined) return this.ctx[node.name];
        if (REPORT_PARAM_KEYS.indexOf(node.name) >= 0) return "";
        return undefined;
      }

      case "Identifier": {
        // keep FORMULA_IDENTIFIERS (below the class) in step with the names handled here
        const n = node.name.toLowerCase();
        if (n === "pagenumber") return this.ctx?.pageNumber ?? 1;
        if (n === "totalpages") return this.ctx?.totalPages ?? 1;
        const rn = rowNumberOf(n, this.data);
        if (rn !== undefined) return rn;
        if (n === "rowindex") {
          if (this.data?.__rowIndex !== undefined) return this.data.__rowIndex;
          if (this.ctx?.rowIndices !== undefined) return this.ctx.rowIndices[0];
          return this.data?.rowIndex !== undefined ? this.data.rowIndex : 0;
        }
        return undefined;
      }

      case "UnaryExpression": {
        const v = this.evaluate(node.argument);
        if (node.operator === "-") return -Number(v);
        if (node.operator === "!") return !v;
        return v;
      }

      case "BinaryExpression":
        return this.binary(node);

      case "FunctionCall":
        return this.call(node.name, node.arguments);
    }
  }

  private binary(node: Extract<ASTNode, { type: "BinaryExpression" }>): any {
    const op = node.operator;
    // lazy operators
    if (op === "??") {
      const l = this.evaluate(node.left);
      return l !== undefined && l !== null ? l : this.evaluate(node.right);
    }
    if (op === "&&") return this.evaluate(node.left) && this.evaluate(node.right);
    if (op === "||") return this.evaluate(node.left) || this.evaluate(node.right);

    const l = this.evaluate(node.left);
    const r = this.evaluate(node.right);
    // "true"/"false" strings compare like booleans
    const asBool = (v: any) => (v === "true" || v === true ? true : v === "false" || v === false ? false : v);
    const cl = asBool(l);
    const cr = asBool(r);
    // two dates (Date or ISO text) compare by instant
    const dl = toDate(l);
    const dr = dl ? toDate(r) : null;
    const bothDates = dl !== null && dr !== null;

    // Date objects are not numbers: arithmetic on them is bad input -> blank (AddDays etc. exist)
    if (
      (l instanceof Date || r instanceof Date) &&
      (op === "+" || op === "-" || op === "*" || op === "/" || op === "%")
    ) {
      return "";
    }

    switch (op) {
      case "+":
        if (typeof l === "string" || typeof r === "string") return toText(l) + toText(r);
        return Number(l ?? 0) + Number(r ?? 0);
      case "-":
        return Number(l ?? 0) - Number(r ?? 0);
      case "*":
        return Number(l ?? 0) * Number(r ?? 0);
      case "/": {
        const d = Number(r);
        return d === 0 ? 0 : Number(l ?? 0) / d;
      }
      case "%": {
        const d = Number(r);
        return d === 0 ? 0 : Number(l ?? 0) % d;
      }
      case "==":
        if (bothDates) return dl!.getTime() === dr!.getTime();
         
        return cl == cr;
      case "!=":
        if (bothDates) return dl!.getTime() !== dr!.getTime();
         
        return cl != cr;
      case ">":
        return bothDates ? dl!.getTime() > dr!.getTime() : compareValues(cl, cr) > 0;
      case "<":
        return bothDates ? dl!.getTime() < dr!.getTime() : compareValues(cl, cr) < 0;
      case ">=":
        return bothDates ? dl!.getTime() >= dr!.getTime() : compareValues(cl, cr) >= 0;
      case "<=":
        return bothDates ? dl!.getTime() <= dr!.getTime() : compareValues(cl, cr) <= 0;
    }
    return undefined;
  }

  /** The record list a running function walks: group or whole report. */
  private runningList(scope: any): any[] {
    return (scope === "group" ? this.ctx?.groupData : this.ctx?.allData) || [];
  }

  /** Position of the current record inside `list`. */
  private currentIndex(list: any[]): number {
    let idx = list.indexOf(this.data);
    if (idx === -1 && this.data?.__rowIndex !== undefined) idx = this.data.__rowIndex;
    if (idx === -1) idx = list.length - 1;
    return idx;
  }

  // Lower-case names `call()` understands. EVERY `case` in the switch below, plus the names it
  // handles before the switch (if/iif/format), must be listed here: the validator reads this list.
  static readonly FUNCTION_NAMES: readonly string[] = [
    "if", "iif", "format",
    "now", "concat", "upper", "lower", "trim", "replace", "substring", "length", "tostring", "tonumber",
    "today", "date", "todate", "year", "month", "day", "hour", "minute", "second", "dayofweek",
    "adddays", "addmonths", "addyears", "datediff",
    "abs", "round", "ceil", "floor",
    "runningtotal", "runningsum", "runningcount",
    "sum", "avg", "min", "max", "count",
  ];

  private call(name: string, args: ASTNode[]): any {
    const fn = name.toLowerCase();

    // If / IIf evaluate only the taken branch
    if (fn === "if" || fn === "iif") {
      if (args.length < 3) return "";
      return this.evaluate(args[0]) ? this.evaluate(args[1]) : this.evaluate(args[2]);
    }

    // Format(Now(), 'dd/MM/yyyy'): format the instant itself, not Now()'s default text
    if (fn === "format" && args.length >= 2) {
      const first = args[0];
      if (first.type === "FunctionCall" && first.name.toLowerCase() === "now" && first.arguments.length === 0) {
        const mask = this.evaluate(args[1]);
        if (typeof mask === "string" && isDateMask(mask)) return formatDateTime(new Date(), mask);
      }
    }

    const a = args.map((n) => this.evaluate(n));

    switch (fn) {
      case "now": {
        const d = new Date();
        return typeof a[0] === "string" ? formatDateTime(d, a[0]) : defaultDateText(datePartsOfDate(d));
      }
      case "concat":
        return a.map((v) => toText(v)).join("");
      case "upper":
        return toText(a[0]).toUpperCase();
      case "lower":
        return toText(a[0]).toLowerCase();
      case "trim":
        return toText(a[0]).trim();
      case "replace": {
        const find = toText(a[1]);
        const text = toText(a[0]);
        return find === "" ? text : text.split(find).join(toText(a[2]));
      }
      case "substring": {
        const text = toText(a[0]);
        const start = Math.max(0, Math.floor(Number(a[1]) || 0));
        if (a[2] === undefined || a[2] === null) return text.substring(start);
        return text.substring(start, start + Math.max(0, Math.floor(Number(a[2]) || 0)));
      }
      case "length":
        return toText(a[0]).length;
      case "tostring":
        return toText(a[0]);
      case "tonumber": {
        const n = Number(typeof a[0] === "string" ? a[0].replace(/,/g, "") : a[0]);
        return isNaN(n) ? 0 : n;
      }
      case "format":
        if (a[0] == null) return "";
        return typeof a[1] === "string" ? applyFormatting(a[0], a[1]) : toText(a[0]);
      case "today": {
        const n = new Date();
        return makeDate(n.getFullYear(), n.getMonth() + 1, n.getDate(), 0, 0, 0);
      }
      case "date": {
        if (!a.every(isFiniteArg) || a.length < 3) return "";
        return makeDate(whole(a[0]), whole(a[1]), whole(a[2]), 0, 0, 0);
      }
      case "todate": {
        if (typeof a[1] === "string" && a[1] !== "") return parseDateMask(a[0], a[1]) ?? "";
        return toDate(a[0]) ?? "";
      }
      case "year":
      case "month":
      case "day":
      case "hour":
      case "minute":
      case "second":
      case "dayofweek": {
        const p = partsOf(a[0]);
        if (!p) return "";
        return fn === "year" ? p.y : fn === "month" ? p.mo : fn === "day" ? p.d : fn === "hour" ? p.h : fn === "minute" ? p.mi : fn === "second" ? p.s : p.dow + 1;
      }
      case "adddays":
      case "addmonths":
      case "addyears": {
        const p = partsOf(a[0]);
        if (!p || !isFiniteArg(a[1])) return "";
        const n = whole(a[1]);
        if (fn === "adddays") return makeDate(p.y, p.mo, p.d + n, p.h, p.mi, p.s);
        const months = fn === "addmonths" ? n : n * 12;
        const idx = p.y * 12 + (p.mo - 1) + months;
        const y = Math.floor(idx / 12);
        const mo = idx - y * 12 + 1;
        const last = makeDate(y, mo + 1, 0, 0, 0, 0).getDate();
        return makeDate(y, mo, Math.min(p.d, last), p.h, p.mi, p.s);
      }
      case "datediff": {
        const unit = typeof a[0] === "string" ? a[0].toLowerCase() : "";
        const s = partsOf(a[1]);
        const e = partsOf(a[2]);
        if (!s || !e || (unit !== "d" && unit !== "m" && unit !== "y")) return "";
        if (unit === "d") return Math.round((Date.UTC(e.y, e.mo - 1, e.d) - Date.UTC(s.y, s.mo - 1, s.d)) / 86400000);
        const tod = (p: DateParts) => p.d * 86400 + p.h * 3600 + p.mi * 60 + p.s;
        let months = (e.y - s.y) * 12 + (e.mo - s.mo);
        if (months > 0 && tod(e) < tod(s)) months--;
        else if (months < 0 && tod(e) > tod(s)) months++;
        return unit === "m" ? months : months < 0 ? Math.ceil(months / 12) : Math.floor(months / 12);
      }
      case "abs":
        return Math.abs(Number(a[0]) || 0);
      case "round":
        return roundHalfAway(Number(a[0]) || 0, Number(a[1]) || 0);
      case "ceil":
        return Math.ceil(Number(a[0]) || 0);
      case "floor":
        return Math.floor(Number(a[0]) || 0);

      case "runningtotal":
      case "runningsum": {
        const field = a[0];
        const list = this.runningList(a[1] || "report");
        if (list.length === 0 || typeof field !== "string") return 0;
        const upTo = this.currentIndex(list);
        const nums: number[] = [];
        for (let i = 0; i <= upTo && i < list.length; i++) {
          const v = Number(getNestedProperty(list[i], field));
          if (!isNaN(v)) nums.push(v);
        }
        return decimalSum(nums);
      }
      case "runningcount": {
        const list = this.runningList(a[0] || "report");
        if (list.length === 0) return 0;
        return Math.min(this.currentIndex(list) + 1, list.length);
      }

      case "sum":
      case "avg":
      case "min":
      case "max":
      case "count":
        return this.aggregate(fn, a);

      default:
        return `[Unknown function: ${name}]`;
    }
  }

  /**
   * Sum/Avg/Min/Max/Count over the scope's records: (field?, scope?). A field written as a
   * formula (`'={Net} + {Tax}'`) is evaluated for every record.
   */
  private aggregate(fn: string, a: any[]): any {
    let field = a[0];
    let scope = a[1];
    if (fn === "count" && a.length === 1 && ["group", "page", "report"].includes(a[0])) {
      scope = a[0];
      field = undefined;
    }

    let list: any[] = [];
    if (scope === "group") {
      list = this.ctx?.groupData || this.ctx?.allData || [];
    } else if (scope === "report") {
      list = this.ctx?.allData || [];
    } else if (scope === "page") {
      list = this.ctx?.pageData || this.ctx?.allData || [];
    } else if (Array.isArray(this.ctx?.groupData)) {
      list = this.ctx.groupData;
    } else if (Array.isArray(this.ctx?.allData)) {
      list = this.ctx.allData;
    } else if (Array.isArray(this.data)) {
      list = this.data;
    }

    if (list.length === 0) return 0;

    if (fn === "count") {
      if (typeof field === "string") {
        return list.filter((row) => {
          const v = getNestedProperty(row, field);
          return v !== undefined && v !== null;
        }).length;
      }
      return list.length;
    }

    if (typeof field !== "string") return 0;
    const perRow = field.charAt(0) === "=" ? new Parser(new Lexer(field.substring(1)).tokenize()).parse() : null;
    const nums = list
      .map((row) => Number(perRow ? new Evaluator(row, this.ctx).evaluate(perRow) : getNestedProperty(row, field)))
      .filter((v) => !isNaN(v));
    if (nums.length === 0) return 0;

    switch (fn) {
      case "sum":
        return decimalSum(nums);
      case "avg":
        return decimalSum(nums) / nums.length;
      case "min":
        return Math.min(...nums);
      case "max":
        return Math.max(...nums);
    }
    return 0;
  }
}

// ─── Formatting helpers ──────────────────────────────────────────

const TH_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const TH_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const TH_DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const TH_DAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Date mask tokens, longest first at each position. */
const DATE_TOKEN_LIST = ["yyyy", "yy", "bbbb", "bb", "MMMM", "MMM", "MM", "M", "dddd", "ddd", "dd", "d", "HH", "H", "hh", "h", "mm", "ss", "tt"];
const MASK_LANG_TAG = /^\[(th|en)\]/i;

type DateParts = { y: number; mo: number; d: number; h: number; mi: number; s: number; dow: number };

const pad2 = (n: number) => String(n).padStart(2, "0");

function datePartsOfDate(date: Date): DateParts {
  return {
    y: date.getFullYear(),
    mo: date.getMonth() + 1,
    d: date.getDate(),
    h: date.getHours(),
    mi: date.getMinutes(),
    s: date.getSeconds(),
    dow: date.getDay(),
  };
}

function formatDateMask(p: DateParts, mask: string): string {
  let th = false;
  let i = 0;
  const tag = MASK_LANG_TAG.exec(mask);
  if (tag) {
    th = tag[1].toLowerCase() === "th";
    i = tag[0].length;
  }
  const months = th ? TH_MONTHS : EN_MONTHS;
  const monthsShort = th ? TH_MONTHS_SHORT : EN_MONTHS_SHORT;
  const days = th ? TH_DAYS : EN_DAYS;
  const daysShort = th ? TH_DAYS_SHORT : EN_DAYS_SHORT;
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  const value = (tok: string): string => {
    switch (tok) {
      case "yyyy": return String(p.y).padStart(4, "0");
      case "yy": return pad2(p.y % 100);
      case "bbbb": return String(p.y + 543);
      case "bb": return pad2((p.y + 543) % 100);
      case "MMMM": return months[p.mo - 1];
      case "MMM": return monthsShort[p.mo - 1];
      case "MM": return pad2(p.mo);
      case "M": return String(p.mo);
      case "dddd": return days[p.dow];
      case "ddd": return daysShort[p.dow];
      case "dd": return pad2(p.d);
      case "d": return String(p.d);
      case "HH": return pad2(p.h);
      case "H": return String(p.h);
      case "hh": return pad2(h12);
      case "h": return String(h12);
      case "mm": return pad2(p.mi);
      case "ss": return pad2(p.s);
      default: return p.h < 12 ? (th ? "ก่อนเที่ยง" : "AM") : th ? "หลังเที่ยง" : "PM"; // tt
    }
  };
  let out = "";
  while (i < mask.length) {
    const c = mask[i];
    if (c === "'") {
      i++;
      while (i < mask.length) {
        if (mask[i] === "'") {
          if (mask[i + 1] === "'") {
            out += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        out += mask[i++];
      }
      continue;
    }
    const tok = DATE_TOKEN_LIST.find((t) => mask.startsWith(t, i));
    if (tok) {
      out += value(tok);
      i += tok.length;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** Text of a date with no mask: yyyy-MM-dd HH:mm:ss. */
function defaultDateText(p: DateParts): string {
  return formatDateMask(p, "yyyy-MM-dd HH:mm:ss");
}

/** Format a Date in the local time of the render clock; "" when it is invalid. */
function formatDateTime(date: Date, fmt: string): string {
  const p = partsOf(date);
  return p ? formatDateMask(p, fmt) : "";
}

/** A mask that formats a date: it has a date token and no number placeholder outside quotes. */
function isDateMask(mask: string): boolean {
  const bare = mask.replace(/'[^']*(?:''[^']*)*'/g, "").replace(MASK_LANG_TAG, "");
  return bare.indexOf("#") < 0 && bare.indexOf("0") < 0 && DATE_TOKEN_LIST.some((t) => bare.includes(t));
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Calendar parts of a Date or an ISO 8601 string; null when the value is not a date.
 * A string without a zone is wall-clock time and is read as written; one with a zone is
 * converted to the render clock's zone first.
 */
function partsOf(value: unknown): DateParts | null {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : datePartsOfDate(value);
  if (typeof value !== "string") return null;
  const m = ISO_DATE.exec(value.trim());
  if (!m) return null;
  if (m[7]) {
    const d = new Date(value.trim());
    return isNaN(d.getTime()) ? null : datePartsOfDate(d);
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const h = Number(m[4] || 0);
  const mi = Number(m[5] || 0);
  const sec = Number(m[6] || 0);
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || sec > 59) return null;
  const check = new Date(Date.UTC(2000, mo - 1, d));
  check.setUTCFullYear(y); // Date.UTC maps years 0-99 to 1900+
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return { y, mo, d, h, mi, s: sec, dow: check.getUTCDay() };
}

/** A Date in the render clock's zone (years 0-99 kept as written); month/day overflow rolls like JS. */
function makeDate(y: number, mo: number, d: number, h: number, mi: number, s: number): Date {
  const dt = new Date(2000, 0, 1, h, mi, s);
  dt.setFullYear(y, mo - 1, d);
  return dt;
}

/** A Date from a Date or ISO text; null when the value is not a date. */
function toDate(value: unknown): Date | null {
  const p = partsOf(value);
  return p ? makeDate(p.y, p.mo, p.d, p.h, p.mi, p.s) : null;
}

/** Text of a value at the boundary: a Date prints yyyy-MM-dd HH:mm:ss, null/undefined print nothing. */
function toText(value: unknown): string {
  if (value instanceof Date) {
    const p = partsOf(value);
    return p ? defaultDateText(p) : "";
  }
  return value === null || value === undefined ? "" : String(value);
}

/** True for a number argument that is finite (blank text is not a number here). */
function isFiniteArg(v: unknown): boolean {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return false;
  return isFinite(Number(v));
}

function whole(v: unknown): number {
  const n = Number(v);
  return n < 0 ? Math.ceil(n) : Math.floor(n);
}

/** Parse text written to a mask of d dd M MM yyyy bbbb H HH mm ss; null when it does not fit or is no real date. */
function parseDateMask(text: unknown, mask: string): Date | null {
  if (typeof text !== "string") return null;
  const src = text.trim();
  let pos = 0;
  let y = NaN;
  let mo = 1;
  let d = 1;
  let h = 0;
  let mi = 0;
  let sec = 0;
  let i = 0;
  while (i < mask.length) {
    const rest = mask.substring(i);
    const tok = /^(yyyy|bbbb|dd|MM|HH|mm|ss|d|M|H)/.exec(rest);
    if (!tok) {
      if (src.charAt(pos) !== mask.charAt(i)) return null;
      pos++;
      i++;
      continue;
    }
    const t = tok[1];
    const width = t === "yyyy" || t === "bbbb" ? 4 : 2;
    const fixed = t.length > 1;
    const m = new RegExp("^\\d{" + (fixed ? width : 1) + "," + width + "}").exec(src.substring(pos));
    if (!m) return null;
    const n = Number(m[0]);
    pos += m[0].length;
    i += t.length;
    if (t === "yyyy") y = n;
    else if (t === "bbbb") y = n - 543;
    else if (t === "dd" || t === "d") d = n;
    else if (t === "MM" || t === "M") mo = n;
    else if (t === "HH" || t === "H") h = n;
    else if (t === "mm") mi = n;
    else sec = n;
  }
  if (pos !== src.length || isNaN(y)) return null;
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || sec > 59) return null;
  const dt = makeDate(y, mo, d, h, mi, sec);
  return dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}

/** Format a Date or an ISO 8601 string with a date mask; null when the value is not a date. */
function formatDateValue(value: any, mask: string): string | null {
  const p = partsOf(value);
  return p ? formatDateMask(p, mask) : null;
}

/**
 * Order two values for < > <= >=: numerically when both are numbers (or numeric text),
 * otherwise as text, so ISO dates and codes compare. NaN (always false) when only one side is numeric.
 */
function compareValues(l: any, r: any): number {
  const textual = (v: any) => typeof v === "string" && (v.trim() === "" || isNaN(Number(v)));
  if (textual(l) && textual(r)) return l < r ? -1 : l > r ? 1 : 0;
  const a = Number(l);
  const b = Number(r);
  if (isNaN(a) || isNaN(b)) return NaN;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Number mask, .NET style: '#', '0', ',' and '.' placeholders, '%' (multiplies by 100), and any
 * other text around them printed as is ('฿#,##0.00', '#,##0.00 บาท', '0.0%'). Quoted text and
 * a backslash-escaped character are always literal. A date mask formats dates; non numeric values
 * pass through.
 */
function applyFormatting(value: any, mask: string): string {
  if (value == null) return "";
  if (isDateMask(mask)) {
    const d = formatDateValue(value, mask);
    if (d !== null) return d;
  }
  if (value instanceof Date) return toText(value);
  if (splitSections(mask).length > 1) return applySectionedMask(value, mask);
  const num = Number(value);
  if (isNaN(num) || numberCore(mask) === "") return String(value);
  const text = formatNumberSection(Math.abs(num), mask);
  // .NET puts the sign before the whole section, literals included: -฿5.00
  return num < 0 && Number(text.replace(/[^0-9]/g, "")) !== 0 ? "-" + text : text;
}

/** The mask split on ';' outside quotes and escapes. */
function splitSections(mask: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < mask.length; i++) {
    const c = mask.charAt(i);
    if (c === "'" || c === '"') {
      const end = mask.indexOf(c, i + 1);
      const stop = end < 0 ? mask.length - 1 : end;
      cur += mask.substring(i, stop + 1);
      i = stop;
    } else if (c === "\\") {
      cur += mask.substring(i, i + 2);
      i++;
    } else if (c === ";") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** One section read as literal text before the number, the placeholders, literal text after, and whether it has '%'. */
function readSection(section: string): { pre: string; core: string; post: string; percent: boolean } {
  let pre = "";
  let core = "";
  let post = "";
  let percent = false;
  let phase = 0; // 0 before the placeholders, 1 inside, 2 after
  let i = 0;
  while (i < section.length) {
    const c = section.charAt(i);
    let lit: string;
    if (c === "'" || c === '"') {
      const end = section.indexOf(c, i + 1);
      const stop = end < 0 ? section.length : end;
      lit = section.substring(i + 1, stop);
      i = stop + 1;
    } else if (c === "\\") {
      lit = section.charAt(i + 1);
      i += 2;
    } else if (phase < 2 && (c === "#" || c === "0" || (phase === 1 && (c === "," || c === ".")))) {
      phase = 1;
      core += c;
      i++;
      continue;
    } else {
      if (c === "%") percent = true;
      lit = c;
      i++;
    }
    if (phase === 0) pre += lit;
    else {
      phase = 2;
      post += lit;
    }
  }
  return { pre, core, post, percent };
}

function numberCore(section: string): string {
  return readSection(section).core;
}

/**
 * `value` rounded to `decimals` places the way .NET Framework and Excel print it: first reduced to 15
 * significant digits (so 1.005, stored as 1.00499999…, counts as 1.005), then a half rounds away from
 * zero (1.005 → 1.01, -2.5 → -3). `toFixed` alone works on the binary value and prints 1.00.
 * Magnitudes of 1e15 and up, and non-finite values, fall back to `toFixed`.
 */
export function roundHalfAway(value: number, decimals: number): number {
  const d = Math.max(0, Math.min(15, Math.floor(decimals) || 0));
  if (!isFinite(value) || Math.abs(value) >= 1e15) return Number(value.toFixed(d));
  const abs = Math.abs(Number(value.toPrecision(15)));
  const r = shiftDecimal(Math.round(shiftDecimal(abs, d)), -d);
  return value < 0 && r !== 0 ? -r : r;
}

/**
 * Sum the way C# `decimal` (FastReport totals) does: each value is first reduced to 15 significant
 * digits, then the values are added as whole numbers of their smallest decimal place, so 0.1 + 0.2
 * is 0.3 and 5.10 + -5.10 is exactly 0. Plain float addition leaves 0.30000000000000004 or 1e-16
 * behind, which prints as noise and breaks `Sum(...) == 0`. Values written in exponent form, more
 * than 9 decimals, or a total past 2^53 fall back to float addition.
 */
export function decimalSum(nums: number[]): number {
  let scale = 0;
  const trimmed: number[] = [];
  for (let i = 0; i < nums.length; i++) {
    const t = Number(nums[i].toPrecision(15));
    const s = String(t);
    if (!isFinite(t) || /e/i.test(s)) return floatSum(nums);
    const dot = s.indexOf(".");
    if (dot >= 0) scale = Math.max(scale, s.length - dot - 1);
    trimmed.push(t);
  }
  if (scale > 9) return floatSum(nums);
  const f = Math.pow(10, scale);
  let acc = 0;
  for (let i = 0; i < trimmed.length; i++) acc += Math.round(trimmed[i] * f);
  return Number.isSafeInteger(acc) ? acc / f : floatSum(nums);
}

function floatSum(nums: number[]): number {
  let s = 0;
  for (let i = 0; i < nums.length; i++) s += nums[i];
  return s;
}

/** `x` × 10^k by moving the decimal exponent in text, so no binary multiplication error creeps in. */
function shiftDecimal(x: number, k: number): number {
  const parts = x.toExponential().split("e");
  return Number(parts[0] + "e" + (Number(parts[1]) + k));
}

/**
 * A non-negative number written to one mask section. Decimals: at least the '0's after the point,
 * at most the '0's and '#'s; integer digits padded to the '0's before the point; ',' groups thousands.
 */
function formatNumberSection(num: number, section: string): string {
  const { pre, core, post, percent } = readSection(section);
  if (core === "") return pre + post;
  const value = percent ? num * 100 : num;
  const dot = core.indexOf(".");
  const intPart = dot >= 0 ? core.substring(0, dot) : core;
  const fracPart = dot >= 0 ? core.substring(dot + 1).replace(/[^0#]/g, "") : "";
  const minFrac = (fracPart.match(/0/g) || []).length;
  const maxFrac = fracPart.length;
  let text = roundHalfAway(value, maxFrac).toFixed(maxFrac);
  if (maxFrac > minFrac) {
    let end = text.length;
    while (end > text.length - (maxFrac - minFrac) && text.charAt(end - 1) === "0") end--;
    text = text.substring(0, end);
    if (text.charAt(text.length - 1) === ".") text = text.substring(0, text.length - 1);
  }
  const parts = text.split(".");
  let int = parts[0];
  const frac = parts[1];
  const minInt = (intPart.match(/0/g) || []).length;
  while (int.length < minInt) int = "0" + int;
  if (minInt === 0 && int === "0" && frac !== undefined && intPart.indexOf("#") >= 0 && intPart.indexOf("0") < 0) int = "";
  if (intPart.indexOf(",") >= 0) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return pre + (frac !== undefined ? int + "." + frac : int) + post;
}

/**
 * .NET style "positive;negative;zero" mask. The negative section formats the absolute value and
 * keeps its own literals, so '#,##0.00;(#,##0.00)' prints -5 as (5.00). A missing or empty
 * section falls back to the first one (with a leading '-' for a negative value).
 */
function applySectionedMask(value: any, mask: string): string {
  const sections = splitSections(mask);
  const num = Number(value);
  if (isNaN(num)) return String(value);
  const first = readSection(sections[0]);
  const decimals = first.core.indexOf(".") >= 0 ? first.core.substring(first.core.indexOf(".") + 1).replace(/[^0#]/g, "").length : 0;
  const rounded = roundHalfAway(Math.abs(first.percent ? num * 100 : num), decimals);
  if (rounded === 0) return formatNumberSection(0, sections.length > 2 && sections[2] !== "" ? sections[2] : sections[0]);
  if (num < 0 && sections[1]) return formatNumberSection(Math.abs(num), sections[1]);
  return applyFormatting(num, sections[0]);
}

/** A number written to a number mask (see applyFormatting), for callers outside formulas. */
export function formatNumberMask(value: number, mask: string): string {
  return applyFormatting(value, mask);
}

// ─── Public entry ────────────────────────────────────────────────

/** Lower-case names of the function calls the evaluator knows. */
export const FORMULA_FUNCTIONS: readonly string[] = Evaluator.FUNCTION_NAMES;

/** Bare identifiers the evaluator knows (`=PageNumber`, `[RowIndex]` is a parameter form). */
export const FORMULA_IDENTIFIERS: readonly string[] = ["pagenumber", "totalpages", "rowindex", "rownumber", "absrownumber"];

/**
 * `RowNumber` / `AbsRowNumber` (any case) for the data row, else undefined for any other name.
 * The renderer stores both on the row as non-enumerable `__rowNumber` / `__absRowNumber`; a row
 * without them (detail rows, a hand-made context) falls back to `__rowIndex + 1`, else 1.
 */
function rowNumberOf(name: string, data: any): number | undefined {
  const n = name.toLowerCase();
  if (n !== "rownumber" && n !== "absrownumber") return undefined;
  const v = data?.[n === "rownumber" ? "__rowNumber" : "__absRowNumber"];
  if (v !== undefined) return v;
  return data?.__rowIndex !== undefined ? data.__rowIndex + 1 : 1;
}

const SIMPLE_REF = /^[A-Za-z0-9_$.[\]]+$/;

/**
 * One piece of a text expression. `raw` (a `{…}`/`[…]` match as written) and `whole` (the piece is
 * the entire expression) are extras the evaluator needs to stay byte-for-byte faithful.
 *
 * `lookupKey` is set on a `formula` part that came from a `[…]` reference whose inner is not a
 * simple name (spaces, Thai: `[Report Title]`). At run time it is tried first as a key of
 * `renderContext.parameters` and then of `renderContext`; only if neither has it is `source`
 * parsed as a formula. So a checker must treat `lookupKey` as a possible parameter name and not
 * syntax-check `source` as a formula unless the key is known to be absent.
 */
export type TextPart =
  | { kind: "text"; text: string }
  | { kind: "formula"; source: string; raw?: string; whole?: boolean; lookupKey?: string }
  | { kind: "field"; path: string; raw?: string; whole?: boolean }
  | { kind: "param"; path: string; raw?: string; whole?: boolean };

/** The expression forms that take the whole text: `=formula`, `{field}`, `[param]`; else null. */
function splitWhole(trimmed: string): TextPart | null {
  if (trimmed.startsWith("=")) return { kind: "formula", source: trimmed.substring(1).trim(), whole: true };
  if (trimmed.startsWith("{") && trimmed.endsWith("}") && !trimmed.slice(1, -1).includes("{")) {
    return { kind: "field", path: trimmed.slice(1, -1).trim(), whole: true };
  }
  if (trimmed.startsWith("[") && trimmed.endsWith("]") && !trimmed.slice(1, -1).includes("[")) {
    return { kind: "param", path: trimmed.slice(1, -1).trim(), whole: true };
  }
  return null;
}

/** Inline references of one kind: `{…}` (braces) or `[…]`; a non-simple inner is a formula. */
function splitRefs(text: string, braces: boolean): TextPart[] {
  const re = braces ? /\{([^{}]+)\}/g : /\[([^[\]]+)\]/g;
  const parts: TextPart[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ kind: "text", text: text.substring(last, m.index) });
    const inner = m[1];
    const key = inner.trim();
    if (SIMPLE_REF.test(key)) parts.push({ kind: braces ? "field" : "param", path: key, raw: m[0] });
    else parts.push({ kind: "formula", source: inner, raw: m[0], ...(braces ? {} : { lookupKey: key }) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.substring(last) });
  return parts;
}

/**
 * Describe how `evaluateFormula` reads a text: the `=` prefix, a whole `{…}` or `[…]`, or inline
 * `{…}` then `[…]` references. This is a static view; at run time the `[…]` pass reads the text
 * left after the `{…}` values were substituted (evaluateFormula uses the same helpers).
 */
export function splitFormulaText(text: string): TextPart[] {
  const trimmed = String(text == null ? "" : text).trim();
  const whole = splitWhole(trimmed);
  if (whole) return [whole];
  const out: TextPart[] = [];
  const braced = splitRefs(trimmed, true);
  for (let i = 0; i < braced.length; i++) {
    const p = braced[i];
    if (p.kind === "text") {
      const inner = splitRefs(p.text, false);
      for (let j = 0; j < inner.length; j++) out.push(inner[j]);
    } else out.push(p);
  }
  return out;
}

/** Lex and parse only (never evaluates): the AST, or the lexer/parser message. */
export function parseFormulaSyntax(source: string): { ast?: unknown; error?: string } {
  try {
    return { ast: new Parser(new Lexer(source).tokenize()).parse() };
  } catch (err: any) {
    return { error: err && err.message ? String(err.message) : String(err) };
  }
}

/** Visit every node of a parsed formula (parents before children). */
export function walkFormula(
  ast: unknown,
  visit: (node: { type: string; name?: string; path?: string }) => void,
): void {
  const node = ast as ASTNode | null | undefined;
  if (!node || typeof node !== "object") return;
  const named = node as { type: string; name?: string; path?: string };
  visit({ type: named.type, name: named.name, path: named.path });
  switch (node.type) {
    case "UnaryExpression":
      walkFormula(node.argument, visit);
      break;
    case "BinaryExpression":
      walkFormula(node.left, visit);
      walkFormula(node.right, visit);
      break;
    case "FunctionCall":
      for (let i = 0; i < node.arguments.length; i++) walkFormula(node.arguments[i], visit);
      break;
  }
}

function evalField(path: string, data: any, renderContext: any): any {
  const v = getNestedProperty(data, path);
  if (v === undefined && renderContext) {
    return getNestedProperty(renderContext, path) ?? `[${path}]`;
  }
  return v !== undefined ? v : `[${path}]`;
}

function evalParam(path: string, data: any, renderContext: any): any {
  const rn = rowNumberOf(path, data);
  if (rn !== undefined) return rn;
  if (path.toLowerCase() === "rowindex") {
    if (data?.__rowIndex !== undefined) return data.__rowIndex;
    return data?.rowIndex !== undefined ? data.rowIndex : 0;
  }
  const params = renderContext?.parameters;
  if (params && params[path] !== undefined) return params[path];
  if (renderContext && renderContext[path] !== undefined) return renderContext[path];
  if (REPORT_PARAM_KEYS.indexOf(path) >= 0) return "";
  return `[${path}]`;
}

/** Options of `evaluateFormula`. */
export interface FormulaOptions {
  /** A numerically-zero value prints as "" (FastReport HideZeros): a whole value, a `{field}` or `{=formula}` piece of a text, or a top-level `Format(zero, mask)`. */
  hideZeros?: boolean;
}

/** True for the number 0 or a numeric string that parses to exactly 0 ("0", "0.00"); not "", null, "0 items". */
export function isNumericZero(v: unknown): boolean {
  if (typeof v === "number") return v === 0;
  if (typeof v !== "string") return false;
  const s = v.trim();
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(s) && Number(s) === 0;
}

/**
 * Evaluate an expression string.
 *  - "=expr"          full formula
 *  - "{path}"         single field (falls back to context, then "[path]")
 *  - "[Param]"        single parameter (falls back to "[Param]")
 *  - "text {f} [p]"   template substitution
 *  - anything else    returned as is
 * The recognisers (`splitWhole`, `splitRefs`) are shared with `splitFormulaText`.
 */
export function evaluateFormula(expression: string, data?: any, renderContext?: any, options?: FormulaOptions): any {
  const result = evaluateFormulaRaw(expression, data, renderContext, options);
  // a number result only: text a formula built (Format(-0.001, '0.00') = "-0.00") is not a zero value
  return options && options.hideZeros && typeof result === "number" && result === 0 ? "" : result;
}

function evaluateFormulaRaw(expression: string, data?: any, renderContext?: any, options?: FormulaOptions): any {
  if (expression == null) return "";
  const trimmed = String(expression).trim();

  try {
    const whole = splitWhole(trimmed);
    if (whole) {
      if (whole.kind === "formula") {
        const ast = new Parser(new Lexer(whole.source).tokenize()).parse();
        const evaluator = new Evaluator(data, renderContext);
        let node: ASTNode = ast;
        if (options && options.hideZeros && ast.type === "FunctionCall" && ast.name.toLowerCase() === "format" && ast.arguments.length >= 2) {
          // Format(0, '#,##0.00') prints blank; a non-zero that merely formats to "0.00" still prints.
          // The first argument is evaluated once and handed on as a literal (Sum(...) scans are not repeated).
          const first = ast.arguments[0];
          const isNow = first.type === "FunctionCall" && first.name.toLowerCase() === "now";
          if (!isNow) {
            const v = evaluator.evaluate(first);
            if (isNumericZero(v)) return "";
            node = { type: "FunctionCall", name: ast.name, arguments: [{ type: "Literal", value: v } as ASTNode].concat(ast.arguments.slice(1)) };
          }
        }
        const result = evaluator.evaluate(node);
        return result instanceof Date ? toText(result) : result;
      }
      if (whole.kind === "field") {
        const fv = evalField(whole.path, data, renderContext);
        return options && options.hideZeros && isNumericZero(fv) ? "" : fv;
      }
      if (whole.kind === "param") return evalParam(whole.path, data, renderContext);
    }

    // pass 1: {…} references
    let out = "";
    const braced = splitRefs(trimmed, true);
    for (let i = 0; i < braced.length; i++) {
      const p = braced[i];
      if (p.kind === "text") out += p.text;
      else if (p.kind === "field") out += toText(evaluateFormula(`{${p.path}}`, data, renderContext, options));
      else if (p.kind === "formula") out += toText(evaluateFormula(`=${p.source}`, data, renderContext, options));
    }

    // pass 2: [...] references, over the text pass 1 produced
    const bracketed = splitRefs(out, false);
    let result = "";
    for (let i = 0; i < bracketed.length; i++) {
      const p = bracketed[i];
      if (p.kind === "text") {
        result += p.text;
        continue;
      }
      const key = p.kind === "param" ? p.path : p.kind === "formula" ? p.lookupKey ?? p.source.trim() : "";
      const params = renderContext?.parameters;
      if (params && params[key] !== undefined) {
        result += toText(params[key]);
        continue;
      }
      if (renderContext && renderContext[key] !== undefined) {
        result += toText(renderContext[key]);
        continue;
      }
      const v = evaluateFormula(p.kind === "param" ? `[${p.path}]` : `=${(p as any).source}`, data, renderContext, options);
      result += v !== undefined && v !== null ? toText(v) : (p as any).raw;
    }

    if (result !== trimmed) return result;
    return expression;
  } catch (err: any) {
    devLog(`Formula Engine Error evaluating [${expression}]:`, err.message);
    return `[Expression Error]`;
  }
}
