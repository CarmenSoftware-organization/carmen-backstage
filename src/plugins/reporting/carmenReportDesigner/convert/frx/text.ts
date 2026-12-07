/**
 * FastReport text -> designer content / expression. DOM-free, ES5-safe.
 *
 * FastReport treats `Text` as literal text with `[...]` references, so literal punctuation around a
 * reference stays literal. A bracket whose inside is a C# expression goes through `translateCsharp`;
 * only what that subset cannot express stays unconvertible.
 */
import { translateCsharp } from "./csharp";

/** Number / date formatting of a FastReport TextObject. `mask` is the designer Format() mask. */
export interface FrxFormat {
  kind: "Number" | "Date";
  mask: string;
}

/** What the converter knows about the report that a reference can resolve against. */
export interface TextContext {
  /** Name of the main (data band) source: its fields become `{Field}`. */
  mainSource?: string;
  /** Resolve a bare `[Name]` (a FastReport Total): formula code, an error, or null when unknown. */
  resolveTotal?: (name: string) => { code: string; exact?: boolean; int?: boolean } | { error: string } | null;
  /** True when `[Src.Field]` is a whole-number column (System.Int32 ...). */
  fieldInt?: (src: string, field: string) => boolean;
  /** Designer type of `[Src.Field]`, so a multi-piece text formats only the pieces the format fits. */
  fieldKind?: (src: string, field: string) => "number" | "date" | "string" | undefined;
  /** Called when a date mask was converted through an expression or `[Date]` (th-TH note). */
  onDateMask?: () => void;
  /** Rewrite a C# expression before it is translated (script flags -> their assignment). */
  substitute?: (csharp: string) => string;
}

export interface TextResult {
  content?: string;
  expression?: string;
  converted: boolean;
  /** Set when `converted` is false: why. */
  reason?: string;
  /** True when a C# expression was translated: the person should check the result. */
  translated?: boolean;
  /** With `translated`: every translated piece is plain (translateCsharp `plain`, not a boolean), so nothing to check. */
  plain?: boolean;
}

interface Piece {
  lit?: string;
  code?: string;
  /** True when a FrxFormat applies to this piece (data fields and totals). */
  fmt?: boolean;
  /** Type of a data field or total; a format on a multi-piece text applies only to a matching piece. */
  kind?: "number" | "date" | "string";
  /** A total whose aggregate matches FastReport's (elements.ts resolveTotal `exact`): a C# number. */
  exact?: boolean;
  /** Always a whole number (integer column, row number, count): joined to text it prints as C# does. */
  int?: boolean;
}

const REF = /^([A-Za-z_]\w*)\.(\w+)$/;
const NAME = /^[A-Za-z_]\w*$/;
/** The bracket shapes `resolveRef` handles itself; anything else is a C# expression. */
const PLAIN = /^(?:[A-Za-z_]\w*(?:\.\w+)?|Page#|TotalPages#|Row#|AbsRow#)$/;

export function quote(s: string): string {
  return "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
}

/** `[Src.Field]` as designer field code, or null when Src is not a known source. */
export function fieldCode(src: string, field: string, sources: string[], mainSource?: string): string | null {
  if (sources.indexOf(src) < 0) return null;
  return src === mainSource ? "{" + field + "}" : "{" + src + "." + field + "}";
}

function resolveRef(inner: string, sources: string[], ctx: TextContext): Piece | string {
  const ref = inner.trim();
  if (ref === "Page#") return { code: "PageNumber" };
  if (ref === "TotalPages#") return { code: "TotalPages" };
  if (ref === "Row#") return { code: "RowNumber", int: true };
  if (ref === "AbsRow#") return { code: "AbsRowNumber", int: true };
  if (ref === "Date") {
    if (ctx.onDateMask) ctx.onDateMask();
    return { code: "Format(Today(), 'dd/MM/bbbb')" };
  }
  if (ref === "ADMIN_Bu.Name") return { code: "[BU.Name]" };
  if (ref.indexOf("ADMIN_Bu.") === 0) return "[" + ref + "] has no designer equivalent";
  const m = REF.exec(ref);
  if (m) {
    const code = fieldCode(m[1], m[2], sources, ctx.mainSource);
    return code ? { code, fmt: true, kind: ctx.fieldKind ? ctx.fieldKind(m[1], m[2]) : undefined, int: ctx.fieldInt ? ctx.fieldInt(m[1], m[2]) : undefined } : "[" + ref + "] refers to an unknown data source";
  }
  if (NAME.test(ref)) {
    const t = ctx.resolveTotal ? ctx.resolveTotal(ref) : null;
    if (!t) return "[" + ref + "] is not a data field or a known total";
    if ("error" in t) return t.error;
    return { code: t.code, fmt: true, kind: "number", exact: t.exact, int: t.int };
  }
  return "[" + ref + "] is not a plain field reference";
}

/** Index of the `]` closing the `[` at `open`, skipping nested brackets and C# strings; -1 when none. */
function matchBracket(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src.charAt(i);
    if (ch === '"') {
      i++;
      while (i < src.length && src.charAt(i) !== '"') i += src.charAt(i) === "\\" ? 2 : 1;
    } else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) return i;
  }
  return -1;
}

/**
 * FastReport hands a C# expression "" / 0 for a null field (ConvertNulls); the designer hands it null.
 * Coalesce data fields so comparisons such as `[A.TaxId] == ""` keep their FastReport meaning.
 */
function nullSafe(p: Piece): string {
  const code = p.code as string;
  if (code.charAt(0) !== "{") return code;
  if (p.kind === "number") return "(" + code + " ?? 0)";
  if (p.kind === "string") return "(" + code + " ?? '')";
  return code;
}

/**
 * A bare C# expression (VisibleExpression, a Highlight condition, a data band Filter) as formula
 * code without the leading `=`, or the reason it has no designer equivalent.
 */
export function convertCondition(
  expr: string,
  sources: string[],
  ctx: TextContext = {},
): { code: string; plain: boolean; type?: "s" | "n" | "b"; arith?: boolean } | { error: string } {
  const t = translateCsharp(ctx.substitute ? ctx.substitute(expr) : expr, (ref) => {
    const p = resolveRef(ref, sources, ctx);
    if (typeof p === "string") return { error: p };
    return p.int ? { code: nullSafe(p), ty: "i" } : p.exact ? { code: nullSafe(p), ty: "n" } : { code: nullSafe(p) };
  });
  if ("error" in t) return t;
  if (t.dateMask && ctx.onDateMask) ctx.onDateMask();
  return { code: t.code, plain: t.plain, type: t.type, arith: t.arith };
}

/** A format always applies to a lone reference; among other pieces only to a field/total of its own type. */
function applyFmt(p: Piece, format: FrxFormat | null, single: boolean): string {
  const code = p.code as string;
  if (!format || !p.fmt) return code;
  if (!single && !(format.kind === "Number" ? p.kind === "number" : p.kind === "date")) return code;
  return "Format(" + code + ", " + quote(format.mask) + ")";
}

export function convertText(text: string, format: FrxFormat | null, sources: string[], ctx: TextContext = {}): TextResult {
  const src = text.replace(/\r\n/g, "\n");
  if (src.indexOf("[") < 0) return { content: src, converted: true };

  const pieces: Piece[] = [];
  let translated = false;
  let allPlain = true;
  let lit = "";
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch !== "[") {
      lit += ch;
      i++;
      continue;
    }
    const close = matchBracket(src, i);
    if (close < 0) return { converted: false, reason: "contains an unbalanced bracket" };
    const inner = src.substring(i + 1, close);
    let r: Piece | string;
    if (PLAIN.test(inner.trim())) {
      r = resolveRef(inner, sources, ctx);
    } else {
      const t = translateCsharp(ctx.substitute ? ctx.substitute(inner) : inner, (ref) => {
        const p = resolveRef(ref, sources, ctx);
        if (typeof p === "string") return { error: p };
        return p.int ? { code: nullSafe(p), ty: "i" } : p.exact ? { code: nullSafe(p), ty: "n" } : { code: nullSafe(p) };
      });
      if ("error" in t) return { converted: false, reason: "C# expression [" + inner + "] " + t.error };
      translated = true;
      // printed booleans differ (C# True / engine true); a Format over a non-number result is a guess
      if (!t.plain || t.type === "b" || (format && !t.hasString && t.type !== "n")) allPlain = false;
      if (t.dateMask && ctx.onDateMask) ctx.onDateMask();
      // a format fits the whole value only when the expression builds no text of its own
      r = { code: t.code, fmt: !t.hasString };
    }
    if (typeof r === "string") return { converted: false, reason: r };
    if (lit) pieces.push({ lit });
    lit = "";
    pieces.push(r);
    i = close + 1;
  }
  if (lit) pieces.push({ lit });

  const flag = translated ? { translated: true, plain: allPlain } : {};
  if (pieces.length === 1) return { expression: "=" + applyFmt(pieces[0], format, true), converted: true, ...flag };
  const parts: string[] = [];
  for (let k = 0; k < pieces.length; k++) {
    const p = pieces[k];
    parts.push(p.lit !== undefined ? quote(p.lit) : applyFmt(p, format, false));
  }
  return { expression: "=Concat(" + parts.join(", ") + ")", converted: true, ...flag };
}
