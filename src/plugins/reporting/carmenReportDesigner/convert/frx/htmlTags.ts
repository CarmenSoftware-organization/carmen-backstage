/**
 * FastReport `TextRenderType="HtmlTags"` -> plain text. The designer has no rich text inside one
 * text element, so the tags are taken out: a line break becomes a newline, bold/italic/underline
 * on part of the text is dropped (the caller notes it). Templates also HTML-escape their data
 * (`[F].Replace("&", "&amp;")`) so it survives the HTML pass; those calls are removed too, or the
 * escape would print as written.
 */

export interface HtmlTagsResult {
  text: string;
  /** A b/i/u/strong/em tag was removed, so part of the text loses its formatting. */
  lostFormatting: boolean;
  /** Tags left in place because there is no plain-text meaning for them (lower case, deduplicated). */
  unknownTags: string[];
}

const FORMAT_TAG = /<\/?(?:b|i|u|strong|em)\s*>/gi;
const BREAK_TAG = /<br\s*\/?\s*>/gi;
const ANY_TAG = /<\/?([a-z][a-z0-9]*)(?:\s[^<>]*)?\/?>/gi;
const ESCAPE_CALL = /\.Replace\(\s*"(?:&|<|>|\\")"\s*,\s*"&(?:amp|lt|gt|quot);"\s*\)/g;
const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&nbsp;": " ", "&amp;": "&" };

/** Plain text outside `[...]`: tags out, `<br>` to a newline, entities decoded. */
function plainPart(s: string, state: { lost: boolean }): string {
  return s
    .replace(BREAK_TAG, "\n")
    .replace(FORMAT_TAG, () => {
      state.lost = true;
      return "";
    })
    .replace(/&(?:lt|gt|quot|nbsp|amp);/g, (m) => ENTITIES[m]);
}

/** Inside `[...]` only string literals carry tags; `<br>` becomes the C# escape `\n`. */
function exprPart(s: string, state: { lost: boolean }): string {
  const noEscapes = s.replace(ESCAPE_CALL, "");
  let out = "";
  let i = 0;
  while (i < noEscapes.length) {
    const ch = noEscapes.charAt(i);
    if (ch !== '"') {
      out += ch;
      i++;
      continue;
    }
    let j = i + 1;
    while (j < noEscapes.length && noEscapes.charAt(j) !== '"') j += noEscapes.charAt(j) === "\\" ? 2 : 1;
    const lit = noEscapes.slice(i + 1, j);
    const clean = lit.replace(BREAK_TAG, "\\n").replace(FORMAT_TAG, () => {
      state.lost = true;
      return "";
    });
    out += '"' + clean + (j < noEscapes.length ? '"' : "");
    i = j + 1;
  }
  return out;
}

export function stripHtmlTags(text: string): HtmlTagsResult {
  const state = { lost: false };
  let out = "";
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === "[") {
      if (depth === 0) {
        out += plainPart(text.slice(start, i), state);
        start = i;
      }
      depth++;
    } else if (ch === "]" && depth > 0) {
      depth--;
      if (depth === 0) {
        out += exprPart(text.slice(start, i + 1), state);
        start = i + 1;
      }
    }
  }
  out += depth > 0 ? exprPart(text.slice(start), state) : plainPart(text.slice(start), state);

  const unknown: string[] = [];
  let m: RegExpExecArray | null;
  ANY_TAG.lastIndex = 0;
  while ((m = ANY_TAG.exec(out)) !== null) {
    const tag = m[1].toLowerCase();
    if (unknown.indexOf(tag) < 0) unknown.push(tag);
  }
  return { text: out, lostFormatting: state.lost, unknownTags: unknown };
}
