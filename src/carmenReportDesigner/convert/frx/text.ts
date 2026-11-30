/**
 * FastReport text -> designer content / expression. DOM-free, ES5-safe.
 *
 * FastReport treats `Text` as literal text with `[...]` references, so literal punctuation around a
 * reference stays literal; only a bracket whose inside is not a plain reference (a C# expression,
 * nested brackets) is unconvertible.
 */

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
  resolveTotal?: (name: string) => { code: string } | { error: string } | null;
}

export interface TextResult {
  content?: string;
  expression?: string;
  converted: boolean;
  /** Set when `converted` is false: why. */
  reason?: string;
}

interface Piece {
  lit?: string;
  code?: string;
  /** True when a FrxFormat applies to this piece (data fields and totals). */
  fmt?: boolean;
}

const REF = /^([A-Za-z_]\w*)\.(\w+)$/;
const NAME = /^[A-Za-z_]\w*$/;

function quote(s: string): string {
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
  if (ref === "Date") return { code: "Format(Now(), 'dd/MM/yyyy')" };
  if (ref === "ADMIN_Bu.Name") return { code: "[BU.Name]" };
  if (ref.indexOf("ADMIN_Bu.") === 0) return "[" + ref + "] has no designer equivalent";
  const m = REF.exec(ref);
  if (m) {
    const code = fieldCode(m[1], m[2], sources, ctx.mainSource);
    return code ? { code, fmt: true } : "[" + ref + "] refers to an unknown data source";
  }
  if (NAME.test(ref)) {
    const t = ctx.resolveTotal ? ctx.resolveTotal(ref) : null;
    if (!t) return "[" + ref + "] is not a data field or a known total";
    if ("error" in t) return t.error;
    return { code: t.code, fmt: true };
  }
  return "[" + ref + "] is not a plain field reference";
}

function applyFmt(p: Piece, format: FrxFormat | null): string {
  const code = p.code as string;
  if (!format || !p.fmt) return code;
  return "Format(" + code + ", " + quote(format.mask) + ")";
}

export function convertText(text: string, format: FrxFormat | null, sources: string[], ctx: TextContext = {}): TextResult {
  const src = text.replace(/\r\n/g, "\n");
  if (src.indexOf("[") < 0) return { content: src, converted: true };

  const pieces: Piece[] = [];
  let lit = "";
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch !== "[") {
      lit += ch;
      i++;
      continue;
    }
    const close = src.indexOf("]", i + 1);
    const inner = close < 0 ? "" : src.substring(i + 1, close);
    if (close < 0 || inner.indexOf("[") >= 0) {
      return { converted: false, reason: "contains a nested or unbalanced bracket (a FastReport expression)" };
    }
    const r = resolveRef(inner, sources, ctx);
    if (typeof r === "string") return { converted: false, reason: r };
    if (lit) pieces.push({ lit });
    lit = "";
    pieces.push(r);
    i = close + 1;
  }
  if (lit) pieces.push({ lit });

  if (pieces.length === 1) return { expression: "=" + applyFmt(pieces[0], format), converted: true };
  const parts: string[] = [];
  for (let k = 0; k < pieces.length; k++) {
    const p = pieces[k];
    parts.push(p.lit !== undefined ? quote(p.lit) : applyFmt(p, format));
  }
  return { expression: "=Concat(" + parts.join(", ") + ")", converted: true };
}
