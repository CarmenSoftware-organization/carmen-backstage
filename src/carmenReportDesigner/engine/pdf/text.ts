/**
 * Text wrapping and drawing (port of report-core pdf/text.rs).
 *
 * Line-break opportunities come from `Intl.Segmenter` (word granularity, which carries a Thai
 * dictionary), so Thai breaks at word boundaries and never inside a word. A single segment wider
 * than the box is split at grapheme-cluster boundaries. Hard newlines always break. Lines are
 * slices of the original text (trailing spaces kept); alignment and overflow use the width of the
 * line without its trailing whitespace. Nothing is clipped; `TextBox.v` picks the first baseline
 * (top / middle / bottom), or the caller does when it is unset.
 */
import { GState, type jsPDF } from "jspdf";
import type { FontBook, ResolvedFont } from "./fonts";
import { type BoxPx, type Paint, drawLine } from "./shapes";
import { stackMarks } from "./thai";

/** jsPDF's default `lineHeightFactor`: successive lines sit this many font sizes apart. */
export const LINE_HEIGHT = 1.15;

export type HAlign = "left" | "center" | "right";

let wordSeg: Intl.Segmenter | undefined;
let graphemeSeg: Intl.Segmenter | undefined;
const words = () => (wordSeg ??= new Intl.Segmenter(undefined, { granularity: "word" }));
const graphemes = () => (graphemeSeg ??= new Intl.Segmenter(undefined, { granularity: "grapheme" }));

const SPACE_ONLY = /^\s+$/;
/** Scripts written without spaces: a break is allowed between adjacent words. */
const NO_SPACE_SCRIPT = /[฀-๿぀-ヿ㐀-鿿가-힯]/;
const HYPHENS = new Set(["-", "‐", "–", "—"]);

/**
 * End offsets (UTF-16) after which a line may break, ascending, always ending with `text.length`.
 * Rules: after whitespace; between two adjacent words when either is Thai / CJK (the segmenter
 * already found the word boundary); after a hyphen between words; after the Thai repetition mark
 * U+0E46 when a word follows. Never before punctuation or a space.
 */
function breakOpportunities(text: string): number[] {
  const segs = Array.from(words().segment(text)) as Intl.SegmentData[];
  const out: number[] = [];
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    const n = segs[i + 1];
    const end = s.index + s.segment.length;
    const sWord = !!s.isWordLike;
    const nWord = !!n.isWordLike;
    let ok = false;
    if (SPACE_ONLY.test(s.segment)) ok = true;
    else if (nWord && sWord && (NO_SPACE_SCRIPT.test(s.segment) || NO_SPACE_SCRIPT.test(n.segment))) ok = true;
    else if (nWord && s.segment === "ๆ") ok = true;
    else if (nWord && HYPHENS.has(s.segment) && i > 0 && segs[i - 1].isWordLike) ok = true;
    if (ok) out.push(end);
  }
  out.push(text.length);
  return out;
}

type Range = readonly [number, number];

function wrapParagraph(measure: (s: string) => number, text: string, maxW: number, out: Range[]): void {
  const fits = (a: number, b: number) => measure(text.slice(a, b).trimEnd()) <= maxW;
  let start = 0;
  let lastOk: number | null = null;
  for (const b of breakOpportunities(text)) {
    if (b <= 0) continue;
    for (;;) {
      if (fits(start, b)) {
        if (b > start) lastOk = b;
        break;
      }
      if (lastOk !== null) {
        out.push([start, lastOk]);
        start = lastOk;
        lastOk = null;
        continue;
      }
      // a single segment wider than the box: split at grapheme clusters
      let cut: number | null = null;
      for (const g of Array.from(graphemes().segment(text.slice(start, b)))) {
        const end = start + g.index + g.segment.length;
        if (end <= start) continue;
        if (cut === null || fits(start, end)) cut = end;
        else break;
      }
      const c = cut ?? b;
      out.push([start, c]);
      start = c;
    }
  }
  if (start < text.length) out.push([start, text.length]);
}

/** Lines of `text`. `wrap = false` breaks only at hard newlines (`\r\n`, `\r`, `\n`). */
export function wrapLines(measure: (s: string) => number, text: string, maxW: number, wrap: boolean): string[] {
  const ranges: Range[] = [];
  let start = 0;
  for (;;) {
    let end = start;
    while (end < text.length && text[end] !== "\n" && text[end] !== "\r") end++;
    const para = text.slice(start, end);
    const before = ranges.length;
    if (wrap) {
      const local: Range[] = [];
      wrapParagraph(measure, para, maxW, local);
      for (const [a, b] of local) ranges.push([start + a, start + b]);
    } else if (para !== "") {
      ranges.push([start, end]);
    }
    if (ranges.length === before) ranges.push([start, start]); // blank line
    if (end >= text.length) break;
    start = end + (text[end] === "\r" && text[end + 1] === "\n" ? 2 : 1);
  }
  return ranges.map(([a, b]) => text.slice(a, b));
}

export interface TextStyle {
  font: ResolvedFont;
  /** px */
  size: number;
  color: Paint;
  underline?: boolean;
}

/**
 * Where `putText` puts a text: the first baseline is chosen by the caller
 * (`y + height / 2 + size / 3`), the x anchor comes from the alignment and left / right padding.
 */
export interface TextBox {
  rect: BoxPx;
  /** left, top, right, bottom padding in px (only left / right are used). */
  pad: readonly [number, number, number, number];
  h: HAlign;
  /** Baseline of the first line, absolute in px. Ignored when `v` is set. */
  baseline: number;
  /** Vertical placement of the whole line block; when set it decides the first baseline. */
  v?: "top" | "middle" | "bottom";
  /** false: break only at newlines (no wrapping at the box width). Default true. */
  wrap?: boolean;
}

/**
 * The font size for shrink-to-fit (autoShrink): `size` when the text fits (or is blank), else the
 * largest of `size - 0.5`, `size - 1`, … that fits, never below `min(minSize, size)`. Fits means every
 * line is no wider than `innerW` and, when wrapping, the lines are no taller than `innerH`.
 */
export function fitFontSize(
  measure: (s: string, size: number) => number,
  text: string,
  innerW: number,
  innerH: number,
  size: number,
  minSize: number,
  wrap: boolean,
): number {
  if (text.trim() === "" || !(size > 0)) return size;
  const lo = Math.min(minSize > 0 ? minSize : size, size);
  const fits = (z: number): boolean => {
    const lines = wrapLines((s) => measure(s, z), text, innerW, wrap && innerW > 0);
    for (let i = 0; i < lines.length; i++) if (measure(lines[i].trimEnd(), z) > innerW) return false;
    return !wrap || lines.length * z * LINE_HEIGHT <= innerH;
  };
  for (let z = size; z > lo; z -= 0.5) if (fits(z)) return z;
  return lo;
}

/** Colour of the next text (jsPDF text uses the text colour, opacity through a graphics state). */
function setTextColor(pdf: jsPDF, c: Paint): void {
  pdf.setTextColor(c.r, c.g, c.b);
}

function showRaw(pdf: jsPDF, text: string, x: number, baseline: number, color: Paint): void {
  setTextColor(pdf, color);
  if (color.a < 1) {
    pdf.saveGraphicsState();
    pdf.setGState(new GState({ opacity: color.a }));
    pdf.text(text, x, baseline);
    pdf.restoreGraphicsState();
  } else {
    pdf.text(text, x, baseline);
  }
}

/**
 * One line at (x, baseline), drawn run by run (a run is a stretch in one font face; glyphs the picked
 * family lacks come from Sarabun). Thai tone marks that follow an upper vowel are lifted as separate
 * runs (see thai.ts); everything else is a single draw per run.
 */
function showText(pdf: jsPDF, fonts: FontBook, font: ResolvedFont, size: number, text: string, x: number, baseline: number, color: Paint): void {
  let cx = x;
  for (const run of fonts.runs(font, text)) {
    fonts.use(run.font, size);
    const { rest, marks } = stackMarks(run.text, fonts.glyphBoxes(run.font));
    showRaw(pdf, rest, cx, baseline, color);
    for (const m of marks) {
      showRaw(pdf, m.char, cx + fonts.width(run.font, run.text.slice(0, m.index), size), baseline - m.raiseEm * size, color);
    }
    cx += fonts.width(run.font, run.text, size);
  }
}

/**
 * Draw `text` like jsPDF `text(text, x, baseline, { align, maxWidth })`: split at `maxWidth`
 * (no splitting when it is not positive), every line aligned on the same anchor, lines
 * `size * 1.15` apart, nothing clipped, optional underline per line.
 */
export function drawText(pdf: jsPDF, fonts: FontBook, style: TextStyle, text: string, tb: TextBox): void {
  if (text === "" || !(style.size > 0)) return;
  const r = tb.rect;
  const maxW = r.w - tb.pad[0] - tb.pad[2];
  const measure = (s: string) => fonts.width(style.font, s, style.size);
  const lines = wrapLines(measure, text, maxW, tb.wrap !== false && maxW > 0);
  const lh = style.size * LINE_HEIGHT;
  fonts.use(style.font, style.size);
  const n = lines.length;
  let first = tb.baseline;
  if (tb.v === "top") first = r.y + tb.pad[1] + style.size * 0.8;
  else if (tb.v === "bottom") first = r.y + r.h - tb.pad[3] - style.size * 0.2 - (n - 1) * lh;
  else if (tb.v === "middle") first = r.y + r.h / 2 + style.size / 3 - ((n - 1) * lh) / 2;
  lines.forEach((line, i) => {
    if (line.trim() === "") return;
    const w = measure(line.trimEnd());
    const x =
      tb.h === "left"
        ? r.x + tb.pad[0]
        : tb.h === "center"
          ? r.x + r.w / 2 - w / 2
          : r.x + r.w - tb.pad[2] - w;
    const baseline = first + i * lh;
    showText(pdf, fonts, style.font, style.size, line, x, baseline, style.color);
    if (style.underline) {
      const uy = baseline + style.size * 0.1;
      drawLine(pdf, [x, uy], [x + w, uy], style.color, Math.max(0.5, style.size / 16));
    }
  });
}

/** `ctx.fillText` with the alphabetic baseline at `baseline` (chart / barcode labels). */
export function fillText(
  pdf: jsPDF,
  fonts: FontBook,
  text: string,
  x: number,
  baseline: number,
  size: number,
  bold: boolean,
  color: Paint,
  align: HAlign,
): void {
  if (text.trim() === "") return;
  const font = fonts.resolve("", bold, false);
  const w = fonts.width(font, text, size);
  const ax = align === "left" ? x : align === "center" ? x - w / 2 : x - w;
  fonts.use(font, size);
  showText(pdf, fonts, font, size, text, ax, baseline, color);
}
