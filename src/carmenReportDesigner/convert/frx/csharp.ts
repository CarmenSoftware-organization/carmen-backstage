/**
 * A small subset of FastReport C# expressions -> designer formula code. DOM-free, ES5-safe.
 *
 * Covered: string/number/true/false/null literals, `[...]` references (resolved by the caller),
 * parentheses, `! -` prefixes, the binary operators the formula engine shares with C#
 * (`== != < > <= >= && || ?? + - * / %`) and the ternary `a ? b : c`, which becomes `If(a, b, c)`.
 * String members with a formula twin: `.ToLower() .ToUpper() .Trim() .ToString() .Replace(a, b)
 * .Substring(a[, b]) .Length`, plus `ToDouble(x)` and `Format("{0:mask}", x)` / `String.Format(...)`.
 * Anything else (other calls, casts, char literals) returns an error: the caller keeps the text
 * unconverted rather than guessing.
 */

/** Resolve the inside of a `[...]` reference to formula code, or a reason it cannot be resolved. */
export type RefResolver = (inner: string) => { code: string } | { error: string };

export type CsharpResult = { code: string; hasString: boolean; dateMask?: boolean } | { error: string };

type Tok = { t: "str" | "num" | "code" | "op" | "lp" | "rp" | "q" | "colon" | "id" | "dot" | "comma"; v: string };

/** `x.Method(args)` -> `Fn(x, args)`: formula function and how many arguments the C# method may take. */
const METHODS: Record<string, { fn: string; min: number; max: number }> = {
  ToLower: { fn: "Lower", min: 0, max: 0 },
  ToUpper: { fn: "Upper", min: 0, max: 0 },
  Trim: { fn: "Trim", min: 0, max: 0 },
  ToString: { fn: "ToString", min: 0, max: 0 },
  Replace: { fn: "Replace", min: 2, max: 2 },
  Substring: { fn: "Substring", min: 1, max: 2 },
};

/** `Fn(x)` conversions to a number. */
const TO_NUMBER = ["ToDouble", "ToDecimal", "ToSingle", "ToInt32", "ToInt64"];

function has(o: object, k: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, k);
}

const STD_DATE: Record<string, string> = {
  d: "[th]d/M/bbbb",
  D: "[th]d MMMM bbbb",
  g: "[th]d/M/bbbb H:mm",
  G: "[th]d/M/bbbb H:mm:ss",
  M: "[th]d MMMM",
  m: "[th]d MMMM",
  Y: "[th]MMMM bbbb",
  y: "[th]MMMM bbbb",
  t: "H:mm",
  T: "H:mm:ss",
};

/** Token per .NET custom date letter: run length -> Carmen token (null = not supported). */
function dateToken(ch: string, n: number): string | null {
  if (ch === "y") return n === 4 ? "bbbb" : n === 2 ? "bb" : null;
  if (ch === "M" || ch === "d") return n >= 1 && n <= 4 ? new Array(n + 1).join(ch) : null;
  if (ch === "H" || ch === "h" || ch === "m" || ch === "s") return n === 1 && (ch === "H" || ch === "h") ? ch : n === 2 ? ch + ch : null;
  if (ch === "t") return n === 2 ? "tt" : null;
  return null;
}

/**
 * A .NET date format spec, read as th-TH (so `yyyy` is the Buddhist year), -> a Carmen Format() mask.
 * Null when the spec is not a date spec or uses something with no Carmen token.
 */
export function netDateMask(spec: string): string | null {
  if (has(STD_DATE, spec)) return STD_DATE[spec];
  let out = "";
  let lit = "";
  let inLit = false;
  let names = false;
  let hasToken = false;
  const flush = () => {
    if (inLit && lit !== "") out += "'" + lit.replace(/'/g, "''") + "'";
    lit = "";
    inLit = false;
  };
  let i = 0;
  while (i < spec.length) {
    let ch = spec.charAt(i);
    if (ch === "'" || ch === '"') {
      const close = spec.indexOf(ch, i + 1);
      if (close < 0) return null;
      lit += spec.substring(i + 1, close);
      inLit = true;
      i = close + 1;
      continue;
    }
    if (ch === "\\") {
      if (i + 1 >= spec.length) return null;
      lit += spec.charAt(i + 1);
      inLit = true;
      i += 2;
      continue;
    }
    flush();
    if (ch === "%") {
      // "%x": the next letter is one custom specifier, not a standard spec
      if (!/[A-Za-z]/.test(spec.charAt(i + 1))) return null;
      i++;
      ch = spec.charAt(i);
    }
    if (/[A-Za-z]/.test(ch)) {
      let n = 1;
      while (spec.charAt(i + n) === ch) n++;
      const tok = dateToken(ch, n);
      if (tok === null) return null;
      if ((ch === "M" && n >= 3) || (ch === "d" && n >= 3) || ch === "t") names = true;
      hasToken = true;
      out += tok;
      i += n;
      continue;
    }
    out += ch;
    i++;
  }
  flush();
  if (!hasToken) return null;
  return names ? "[th]" + out : out;
}

/** The numeric or date mask for a .NET spec, and whether it is a date one. */
export function netSpecMask(spec: string): { mask: string; date: boolean } | null {
  const std = /^([NnFf])(\d*)$/.exec(spec);
  if (std) {
    const digits = std[2] === "" ? 2 : parseInt(std[2], 10);
    let mask = std[1].toUpperCase() === "N" ? "#,##0" : "0";
    if (digits > 0) {
      mask += ".";
      for (let i = 0; i < digits; i++) mask += "0";
    }
    return { mask, date: false };
  }
  // a custom numeric mask: placeholders, separators, sections and the literals we know print as-is
  if (/^[#0,.;()\- ]+$/.test(spec) && /[#0]/.test(spec)) return { mask: spec, date: false };
  const d = netDateMask(spec);
  return d === null ? null : { mask: d, date: true };
}

/** .NET composite format `{0:spec}` -> a Format() mask, or null when it is anything else. */
function netMask(fmt: string): { mask: string; date: boolean } | null {
  const m = /^\{0:([^{}]+)\}$/.exec(fmt);
  return m ? netSpecMask(m[1]) : null;
}

const BINARY = ["??", "&&", "||", "==", "!=", ">=", "<=", ">", "<", "+", "-", "*", "/", "%"];

function quote(s: string): string {
  return "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
}

function tokenize(src: string, resolve: RefResolver): Tok[] | { error: string } {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let s = "";
      i++;
      while (i < src.length && src.charAt(i) !== '"') {
        if (src.charAt(i) === "\\" && i + 1 < src.length) {
          const e = src.charAt(i + 1);
          s += e === "n" ? "\n" : e === "t" ? "\t" : e;
          i += 2;
          continue;
        }
        s += src.charAt(i++);
      }
      if (i >= src.length) return { error: "has an unterminated string" };
      i++;
      out.push({ t: "str", v: s });
      continue;
    }
    if (ch === "[") {
      const close = src.indexOf("]", i + 1);
      const inner = close < 0 ? "" : src.substring(i + 1, close);
      if (close < 0 || inner.indexOf("[") >= 0) return { error: "has a nested or unbalanced bracket" };
      const r = resolve(inner);
      if ("error" in r) return r;
      out.push({ t: "code", v: r.code });
      i = close + 1;
      continue;
    }
    if (/\d/.test(ch)) {
      let n = "";
      while (i < src.length && /[\d.]/.test(src.charAt(i))) n += src.charAt(i++);
      // C# numeric suffixes (1m, 2.5d, 3f) carry no meaning for the formula engine
      if (i < src.length && /[mMdDfFlL]/.test(src.charAt(i))) i++;
      out.push({ t: "num", v: n });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < src.length && /\w/.test(src.charAt(i))) id += src.charAt(i++);
      if (id === "true" || id === "false") out.push({ t: "code", v: id });
      else if (id === "null") out.push({ t: "code", v: "''" });
      else out.push({ t: "id", v: id });
      continue;
    }
    if (ch === ".") {
      out.push({ t: "dot", v: ch });
      i++;
      continue;
    }
    if (ch === ",") {
      out.push({ t: "comma", v: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      out.push({ t: "lp", v: ch });
      i++;
      continue;
    }
    if (ch === ")") {
      out.push({ t: "rp", v: ch });
      i++;
      continue;
    }
    if (ch === "?" && src.charAt(i + 1) !== "?") {
      out.push({ t: "q", v: ch });
      i++;
      continue;
    }
    if (ch === ":") {
      out.push({ t: "colon", v: ch });
      i++;
      continue;
    }
    const two = src.substring(i, i + 2);
    if (BINARY.indexOf(two) >= 0) {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if (BINARY.indexOf(ch) >= 0 || ch === "!") {
      out.push({ t: "op", v: ch });
      i++;
      continue;
    }
    return { error: "uses '" + ch + "', which has no designer equivalent" };
  }
  return out;
}

class Parser {
  private p = 0;
  hasString = false;
  dateMask = false;
  constructor(private toks: Tok[]) {}

  private peek(): Tok | undefined {
    return this.toks[this.p];
  }

  done(): boolean {
    return this.p >= this.toks.length;
  }

  /** ternary := seq ('?' ternary ':' ternary)? */
  ternary(): string {
    const cond = this.seq();
    const t = this.peek();
    if (!t || t.t !== "q") return cond;
    this.p++;
    const a = this.ternary();
    const c = this.peek();
    if (!c || c.t !== "colon") throw new Error("has '?' without ':'");
    this.p++;
    const b = this.ternary();
    return "If(" + cond + ", " + a + ", " + b + ")";
  }

  /** seq := unit (binop unit)* — the engine's precedence matches C# for these operators. */
  private seq(): string {
    let s = this.unit();
    for (;;) {
      const t = this.peek();
      if (!t || t.t !== "op" || t.v === "!") return s;
      this.p++;
      s += " " + t.v + " " + this.unit();
    }
  }

  private unit(): string {
    const t = this.peek();
    if (t && t.t === "op" && (t.v === "!" || t.v === "-")) {
      this.p++;
      return t.v + this.unit();
    }
    return this.postfix(this.primary());
  }

  /** `( a, b )` after the opening parenthesis was consumed. `raw` keeps string literals unquoted. */
  private args(): Array<{ code: string; str?: string }> {
    const out: Array<{ code: string; str?: string }> = [];
    let t = this.peek();
    if (t && t.t === "rp") {
      this.p++;
      return out;
    }
    for (;;) {
      const first = this.peek();
      const next = this.toks[this.p + 1];
      const lone = first && first.t === "str" && next && (next.t === "comma" || next.t === "rp");
      const code = this.ternary();
      out.push(lone ? { code, str: (first as Tok).v } : { code });
      t = this.peek();
      if (!t || (t.t !== "comma" && t.t !== "rp")) throw new Error("has an unbalanced '('");
      this.p++;
      if (t.t === "rp") return out;
    }
  }

  /** `.Member` and `.Method(args)` chained on a value. */
  private postfix(value: string): string {
    let code = value;
    for (;;) {
      const dot = this.peek();
      if (!dot || dot.t !== "dot") return code;
      const name = this.toks[this.p + 1];
      if (!name || name.t !== "id") throw new Error("uses '.', which has no designer equivalent");
      const call = this.toks[this.p + 2];
      if (name.v === "Length" && (!call || call.t !== "lp")) {
        this.p += 2;
        code = "Length(" + code + ")";
        continue;
      }
      const m = has(METHODS, name.v) ? METHODS[name.v] : undefined;
      if (!m || !call || call.t !== "lp") throw new Error("uses '." + name.v + "', which has no designer equivalent");
      this.p += 3;
      const a = this.args();
      if (name.v === "ToString" && a.length === 1 && a[0].str !== undefined) {
        const sm = netSpecMask(a[0].str);
        if (sm === null) throw new Error("uses the format '" + a[0].str + "', which has no designer equivalent");
        if (sm.date) this.dateMask = true;
        this.hasString = true;
        code = "Format(" + code + ", " + quote(sm.mask) + ")";
        continue;
      }
      if (a.length < m.min || a.length > m.max) throw new Error("uses '." + name.v + "' with arguments that have no designer equivalent");
      const parts = [code];
      for (let i = 0; i < a.length; i++) parts.push(a[i].code);
      code = m.fn + "(" + parts.join(", ") + ")";
      if (m.fn !== "Length") this.hasString = true;
    }
  }

  /** `Format("{0:N2}", x)`, `String.Format(...)`, `ToDouble(x)`, `Convert.ToDouble(x)`. */
  private named(first: string): string {
    let name = first;
    if (name === "String" || name === "Convert") {
      const dot = this.peek();
      const member = this.toks[this.p + 1];
      if (!dot || dot.t !== "dot" || !member || member.t !== "id") throw new Error("uses '" + name + "', which has no designer equivalent");
      this.p += 2;
      name = member.v;
    }
    const lp = this.peek();
    if (!lp || lp.t !== "lp") throw new Error("uses '" + name + "', which has no designer equivalent");
    this.p++;
    const a = this.args();
    if (name === "Format" && a.length === 2 && a[0].str !== undefined) {
      const nm = netMask(a[0].str);
      if (nm === null) throw new Error("uses the format '" + a[0].str + "', which has no designer equivalent");
      this.hasString = true;
      if (nm.date) this.dateMask = true;
      return "Format(" + a[1].code + ", " + quote(nm.mask) + ")";
    }
    if (TO_NUMBER.indexOf(name) >= 0 && a.length === 1) return "ToNumber(" + a[0].code + ")";
    throw new Error("uses '" + name + "', which has no designer equivalent");
  }

  private primary(): string {
    const t = this.peek();
    if (!t) throw new Error("ends early");
    this.p++;
    if (t.t === "str") {
      this.hasString = true;
      return quote(t.v);
    }
    if (t.t === "num" || t.t === "code") return t.v;
    if (t.t === "id") return this.named(t.v);
    if (t.t === "lp") {
      const inner = this.ternary();
      const c = this.peek();
      if (!c || c.t !== "rp") throw new Error("has an unbalanced '('");
      this.p++;
      return "(" + inner + ")";
    }
    throw new Error("has an unexpected '" + t.v + "'");
  }
}

/** Translate a C# expression (the inside of a FastReport `[...]`) to designer formula code. */
export function translateCsharp(src: string, resolve: RefResolver): CsharpResult {
  const toks = tokenize(src, resolve);
  if (!Array.isArray(toks)) return toks;
  if (toks.length === 0) return { error: "is empty" };
  const parser = new Parser(toks);
  try {
    const code = parser.ternary();
    if (!parser.done()) return { error: "has trailing tokens" };
    return parser.dateMask ? { code, hasString: parser.hasString, dateMask: true } : { code, hasString: parser.hasString };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Identifiers a plain formula may contain besides `If(`: literals and system variables. */
const PLAIN_IDS = ["true", "false", "null", "PageNumber", "TotalPages", "RowNumber", "AbsRowNumber"];
/** Two-character operators a plain formula may contain. */
const PLAIN_OPS2 = ["??", "==", "!=", "<=", ">=", "&&", "||"];

/**
 * True when a translated formula cannot print differently from the C# it came from: only field
 * references (`{…}`, `[…]`), string / number / true / false / null literals, parentheses, commas,
 * `?? == != < > <= >= && || ! +` and `If(…)` (from `?:`). Any other call (Sum, Lower, Substring,
 * Format, …), `-`, `*`, `/` or `%` makes it risky: the person should check it.
 */
export function isPlainFormula(code: string): boolean {
  let i = 0;
  while (i < code.length) {
    const ch = code.charAt(i);
    if (ch === "'") {
      i++;
      while (i < code.length && code.charAt(i) !== "'") i += code.charAt(i) === "\\" ? 2 : 1;
      i++;
      continue;
    }
    if (ch === "{" || ch === "[") {
      const close = code.indexOf(ch === "{" ? "}" : "]", i);
      if (close < 0) return false;
      i = close + 1;
      continue;
    }
    if (ch === " " || ch === "(" || ch === ")" || ch === ",") {
      i++;
      continue;
    }
    const two = code.substr(i, 2);
    if (PLAIN_OPS2.indexOf(two) >= 0) {
      i += 2;
      continue;
    }
    if (ch === "!" || ch === "+" || ch === "<" || ch === ">") {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      while (i < code.length && /[0-9.]/.test(code.charAt(i))) i++;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < code.length && /\w/.test(code.charAt(j))) j++;
      const id = code.substring(i, j);
      if (id === "If" ? code.charAt(j) !== "(" : PLAIN_IDS.indexOf(id) < 0) return false;
      i = j;
      continue;
    }
    return false;
  }
  return true;
}
