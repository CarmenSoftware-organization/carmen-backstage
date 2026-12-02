import { devLog } from "./devLog";
/**
 * Sandboxed formula engine: lexer -> recursive descent parser -> AST evaluator.
 *
 * Supported syntax:
 *  - arithmetic + - * / %, comparison < > <= >= == !=, logic && || !, nullish ??
 *  - {field.path} and {items[0].price} data references, [Param] parameter references
 *  - If/IIf (lazy), Sum/Avg/Min/Max/Count (scoped), RunningSum/RunningTotal/RunningCount,
 *    Now, Concat, Upper, Lower, Trim, Replace, Substring, Length, ToString, ToNumber,
 *    Format (number masks incl. "pos;neg;zero" sections, date masks), Abs, Round, Ceil, Floor
 *  - system identifiers PageNumber, TotalPages, RowIndex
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
        if (node.name.toLowerCase() === "rowindex") {
          if (this.data?.__rowIndex !== undefined) return this.data.__rowIndex;
          return this.data?.rowIndex !== undefined ? this.data.rowIndex : 0;
        }
        const params = this.ctx?.parameters;
        if (params && params[node.name] !== undefined) return params[node.name];
        if (this.ctx?.[node.name] !== undefined) return this.ctx[node.name];
        return undefined;
      }

      case "Identifier": {
        const n = node.name.toLowerCase();
        if (n === "pagenumber") return this.ctx?.pageNumber ?? 1;
        if (n === "totalpages") return this.ctx?.totalPages ?? 1;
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

    switch (op) {
      case "+":
        if (typeof l === "string" || typeof r === "string") return String(l ?? "") + String(r ?? "");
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
         
        return cl == cr;
      case "!=":
         
        return cl != cr;
      case ">":
        return compareValues(cl, cr) > 0;
      case "<":
        return compareValues(cl, cr) < 0;
      case ">=":
        return compareValues(cl, cr) >= 0;
      case "<=":
        return compareValues(cl, cr) <= 0;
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
        return typeof a[0] === "string" ? formatDateTime(d, a[0]) : d.toLocaleString("zh-CN");
      }
      case "concat":
        return a.map((v) => v ?? "").join("");
      case "upper":
        return String(a[0] ?? "").toUpperCase();
      case "lower":
        return String(a[0] ?? "").toLowerCase();
      case "trim":
        return String(a[0] ?? "").trim();
      case "replace": {
        const find = String(a[1] ?? "");
        const text = String(a[0] ?? "");
        return find === "" ? text : text.split(find).join(String(a[2] ?? ""));
      }
      case "substring": {
        const text = String(a[0] ?? "");
        const start = Math.max(0, Math.floor(Number(a[1]) || 0));
        if (a[2] === undefined || a[2] === null) return text.substring(start);
        return text.substring(start, start + Math.max(0, Math.floor(Number(a[2]) || 0)));
      }
      case "length":
        return String(a[0] ?? "").length;
      case "tostring":
        return String(a[0] ?? "");
      case "tonumber": {
        const n = Number(typeof a[0] === "string" ? a[0].replace(/,/g, "") : a[0]);
        return isNaN(n) ? 0 : n;
      }
      case "format":
        if (a[0] == null) return "";
        return typeof a[1] === "string" ? applyFormatting(a[0], a[1]) : String(a[0]);
      case "abs":
        return Math.abs(Number(a[0]) || 0);
      case "round":
        return Number((Number(a[0]) || 0).toFixed(Number(a[1]) || 0));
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
        let sum = 0;
        for (let i = 0; i <= upTo && i < list.length; i++) {
          const v = Number(getNestedProperty(list[i], field));
          if (!isNaN(v)) sum += v;
        }
        return sum;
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
        return nums.reduce((s, v) => s + v, 0);
      case "avg":
        return nums.reduce((s, v) => s + v, 0) / nums.length;
      case "min":
        return Math.min(...nums);
      case "max":
        return Math.max(...nums);
    }
    return 0;
  }
}

// ─── Formatting helpers ──────────────────────────────────────────

const DATE_TOKENS = /yyyy|yy|MM|dd|HH|mm|ss/g;

/** Format a date with the tokens yyyy yy MM dd HH mm ss (local time of the render clock). */
function formatDateTime(date: Date, fmt: string): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return formatDateParts(
    {
      yyyy: String(date.getFullYear()),
      yy: pad(date.getFullYear() % 100),
      MM: pad(date.getMonth() + 1),
      dd: pad(date.getDate()),
      HH: pad(date.getHours()),
      mm: pad(date.getMinutes()),
      ss: pad(date.getSeconds()),
    },
    fmt,
  );
}

function formatDateParts(parts: Record<string, string>, fmt: string): string {
  return fmt.replace(DATE_TOKENS, (tok) => parts[tok]);
}

/** A mask that formats a date: it has a date token and no number placeholder. */
function isDateMask(mask: string): boolean {
  return mask.indexOf("#") < 0 && mask.indexOf("0") < 0 && mask.search(DATE_TOKENS) >= 0;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Format a Date or an ISO 8601 string with a date mask; null when the value is not a date.
 * A string without a zone is wall-clock time and is formatted as written; one with a zone is
 * converted to the render clock's zone first.
 */
function formatDateValue(value: any, mask: string): string | null {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : formatDateTime(value, mask);
  if (typeof value !== "string") return null;
  const m = ISO_DATE.exec(value.trim());
  if (!m) return null;
  if (m[7]) {
    const d = new Date(value.trim());
    return isNaN(d.getTime()) ? null : formatDateTime(d, mask);
  }
  return formatDateParts(
    { yyyy: m[1], yy: m[1].substring(2), MM: m[2], dd: m[3], HH: m[4] || "00", mm: m[5] || "00", ss: m[6] || "00" },
    mask,
  );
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

/** Number mask ('#', '0', ',', '.00', leading $ or ￥); non numeric values pass through. */
function applyFormatting(value: any, mask: string): string {
  if (value == null) return "";
  if (isDateMask(mask)) {
    const d = formatDateValue(value, mask);
    if (d !== null) return d;
  }
  if (mask.indexOf(";") >= 0) return applySectionedMask(value, mask);
  const num = Number(value);
  if (isNaN(num) || !(mask.includes("#") || mask.includes("0"))) return String(value);

  const decimals = mask.match(/\.(0+)/)?.[1].length ?? 0;
  let text = num.toFixed(decimals);
  if (mask.includes(",")) {
    const [int, frac] = text.split(".");
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    text = frac !== undefined ? `${grouped}.${frac}` : grouped;
  }
  if (mask.startsWith("￥") || mask.startsWith("\\￥")) return "￥" + text;
  if (mask.startsWith("$")) return "$" + text;
  return text;
}

/**
 * .NET style "positive;negative;zero" mask. The negative section formats the absolute value and
 * keeps its own literals, so '#,##0.00;(#,##0.00)' prints -5 as (5.00). A missing or empty
 * section falls back to the first one.
 */
function applySectionedMask(value: any, mask: string): string {
  const sections = mask.split(";");
  const num = Number(value);
  if (isNaN(num)) return String(value);
  const section = (s: string, n: number): string => {
    const m = /[#0][#0,.]*/.exec(s);
    if (!m) return s;
    return s.substring(0, m.index) + applyFormatting(n, m[0]) + s.substring(m.index + m[0].length);
  };
  const decimals = sections[0].match(/\.(0+)/)?.[1].length ?? 0;
  const rounded = Number(Math.abs(num).toFixed(decimals));
  if (rounded === 0) return sections.length > 2 && sections[2] !== "" ? section(sections[2], 0) : section(sections[0], 0);
  if (num < 0 && sections[1]) return section(sections[1], Math.abs(num));
  return applyFormatting(num, sections[0]);
}

// ─── Public entry ────────────────────────────────────────────────

const SIMPLE_REF = /^[A-Za-z0-9_$.[\]]+$/;

/**
 * Evaluate an expression string.
 *  - "=expr"          full formula
 *  - "{path}"         single field (falls back to context, then "[path]")
 *  - "[Param]"        single parameter (falls back to "[Param]")
 *  - "text {f} [p]"   template substitution
 *  - anything else    returned as is
 */
export function evaluateFormula(expression: string, data?: any, renderContext?: any): any {
  if (expression == null) return "";
  const trimmed = String(expression).trim();

  try {
    if (trimmed.startsWith("=")) {
      const ast = new Parser(new Lexer(trimmed.substring(1).trim()).tokenize()).parse();
      return new Evaluator(data, renderContext).evaluate(ast);
    }

    if (trimmed.startsWith("{") && trimmed.endsWith("}") && !trimmed.slice(1, -1).includes("{")) {
      const path = trimmed.slice(1, -1).trim();
      const v = getNestedProperty(data, path);
      if (v === undefined && renderContext) {
        return getNestedProperty(renderContext, path) ?? `[${path}]`;
      }
      return v !== undefined ? v : `[${path}]`;
    }

    if (trimmed.startsWith("[") && trimmed.endsWith("]") && !trimmed.slice(1, -1).includes("[")) {
      const path = trimmed.slice(1, -1).trim();
      if (path.toLowerCase() === "rowindex") {
        if (data?.__rowIndex !== undefined) return data.__rowIndex;
        return data?.rowIndex !== undefined ? data.rowIndex : 0;
      }
      const params = renderContext?.parameters;
      if (params && params[path] !== undefined) return params[path];
      if (renderContext && renderContext[path] !== undefined) return renderContext[path];
      return `[${path}]`;
    }

    let out = trimmed;
    if (out.includes("{") && out.includes("}")) {
      out = out.replace(/\{([^{}]+)\}/g, (_m, inner: string) => {
        const sub = SIMPLE_REF.test(inner.trim()) ? `{${inner}}` : `=${inner}`;
        const v = evaluateFormula(sub, data, renderContext);
        return v !== undefined && v !== null ? String(v) : "";
      });
    }

    if (out.includes("[") && out.includes("]")) {
      out = out.replace(/\[([^[\]]+)\]/g, (match, inner: string) => {
        const key = inner.trim();
        const params = renderContext?.parameters;
        if (params && params[key] !== undefined) return String(params[key]);
        if (renderContext && renderContext[key] !== undefined) return String(renderContext[key]);
        const sub = SIMPLE_REF.test(key) ? `[${inner}]` : `=${inner}`;
        const v = evaluateFormula(sub, data, renderContext);
        return v !== undefined && v !== null ? String(v) : match;
      });
    }

    if (out !== trimmed) return out;
    return expression;
  } catch (err: any) {
    devLog(`Formula Engine Error evaluating [${expression}]:`, err.message);
    return `[Expression Error]`;
  }
}
