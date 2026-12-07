/**
 * Font book (port of report-core pdf/mod.rs `FontBook` / `FontFamily::pick`).
 *
 * The book holds Sarabun (always present) plus any catalogue families supplied in `families`. A
 * family that is unknown or absent resolves to Sarabun, and a code point the picked family has no
 * glyph for is drawn in Sarabun (see `runs`). A missing style falls back along bolditalic -> bold -> italic -> regular,
 * bold -> regular, italic -> regular. Styles are embedded into the PDF lazily: a style nobody
 * draws with is never registered with jsPDF and therefore not written.
 */
import type { jsPDF } from "jspdf";
import type { FontSet } from "./index";
import { GlyphBoxes } from "./thai";

import {
  FALLBACK_FAMILY,
  FONT_FAMILIES,
  canonicalFamily,
  fontFileName,
  type FontStyleKey,
} from "../fontFamilies";

export { FALLBACK_FAMILY };

export type StyleName = "normal" | "bold" | "italic" | "bolditalic";

const STYLE_KEY: Record<StyleName, FontStyleKey> = {
  normal: "regular",
  bold: "bold",
  italic: "italic",
  bolditalic: "boldItalic",
};

const hasBytes = (b?: Uint8Array): b is Uint8Array => !!b && b.length > 0;

/** Binary string of `bytes` for jsPDF's VFS (no Buffer: works in the browser). */
function toBinaryString(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let out = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return out;
}

export interface ResolvedFont {
  /** Canonical family the font resolved to (Sarabun when the requested one is unavailable). */
  family: string;
  /** jsPDF style key the font was registered under. */
  style: StyleName;
  /** What was asked for, kept so a fallback run can ask Sarabun for the same weight / slant. */
  bold: boolean;
  italic: boolean;
}

export interface FontRun {
  font: ResolvedFont;
  text: string;
}

const isSpace = (cp: number): boolean => /\s/.test(String.fromCodePoint(cp));
/** Thai combining marks: they belong to the base before them. */
const isThaiMark = (cp: number): boolean =>
  cp === 0x0e31 || (cp >= 0x0e34 && cp <= 0x0e3a) || (cp >= 0x0e47 && cp <= 0x0e4e);

export class FontBook {
  private readonly registered = new Set<string>();
  private readonly unitWidths = new Map<string, number>();
  private readonly boxes = new Map<string, GlyphBoxes>();
  private readonly sets = new Map<string, FontSet>();

  constructor(
    private readonly pdf: jsPDF,
    fonts: FontSet,
    families?: Record<string, FontSet>,
  ) {
    if (!hasBytes(fonts.regular)) {
      throw new Error(
        `font family "${FALLBACK_FAMILY}" is missing from the assets (PdfAssets.fonts.regular is empty)`,
      );
    }
    this.sets.set(FALLBACK_FAMILY, fonts);
    for (const def of FONT_FAMILIES) {
      if (def.name === FALLBACK_FAMILY) continue;
      const set = families?.[def.name];
      if (set && hasBytes(set.regular)) this.sets.set(def.name, set);
    }
  }

  private bytes(family: string, style: StyleName): Uint8Array | undefined {
    const f = this.sets.get(family) as FontSet;
    return style === "normal" ? f.regular : style === "bold" ? f.bold : style === "italic" ? f.italic : f.boldItalic;
  }

  /** Port of `FontFamily::pick`; an unknown or unsupplied family is Sarabun. */
  resolve(family: string, bold: boolean, italic: boolean): ResolvedFont {
    const canon = canonicalFamily(family);
    const fam = this.sets.has(canon) ? canon : FALLBACK_FAMILY;
    const chain: StyleName[] =
      bold && italic
        ? ["bolditalic", "bold", "italic", "normal"]
        : bold
          ? ["bold", "normal"]
          : italic
            ? ["italic", "normal"]
            : ["normal"];
    const style = chain.find((s) => hasBytes(this.bytes(fam, s))) ?? "normal";
    const key = `${fam}\u0000${style}`;
    if (!this.registered.has(key)) {
      const def = FONT_FAMILIES.find((d) => d.name === fam) as (typeof FONT_FAMILIES)[number];
      const file = fontFileName(def, STYLE_KEY[style]);
      this.pdf.addFileToVFS(file, toBinaryString(this.bytes(fam, style) as Uint8Array));
      this.pdf.addFont(file, fam, style, undefined, "Identity-H");
      this.registered.add(key);
    }
    return { family: fam, style, bold, italic };
  }

  /** Glyph bounding boxes of the face `font` resolved to (for Thai mark stacking, glyph coverage). */
  glyphBoxes(font: ResolvedFont): GlyphBoxes {
    const key = `${font.family}\u0000${font.style}`;
    let g = this.boxes.get(key);
    if (!g) {
      g = new GlyphBoxes(this.bytes(font.family, font.style) as Uint8Array);
      this.boxes.set(key, g);
    }
    return g;
  }

  /**
   * Split `text` into maximal runs by face. A code point the resolved family lacks goes to Sarabun
   * (same bold / italic); one both lack, whitespace and Thai combining marks stay with the run
   * before them. A Sarabun font is a single run.
   */
  runs(font: ResolvedFont, text: string): FontRun[] {
    if (text === "") return [];
    if (font.family === FALLBACK_FAMILY) return [{ font, text }];
    const fallback = this.resolve(FALLBACK_FAMILY, font.bold, font.italic);
    const primary = this.glyphBoxes(font);
    const backup = this.glyphBoxes(fallback);
    const out: FontRun[] = [];
    let cur = font;
    let buf = "";
    for (const ch of Array.from(text)) {
      const cp = ch.codePointAt(0) as number;
      let target = cur;
      if (!isSpace(cp) && !isThaiMark(cp)) {
        if (primary.has(cp)) target = font;
        else if (backup.has(cp)) target = fallback;
      }
      if (target !== cur && buf !== "") {
        out.push({ font: cur, text: buf });
        buf = "";
      }
      cur = target;
      buf += ch;
    }
    if (buf !== "") out.push({ font: cur, text: buf });
    return out;
  }

  /** Select `font` at `sizePx` (px, as in the design; jsPDF wants pt). */
  use(font: ResolvedFont, sizePx: number): void {
    this.pdf.setFont(font.family, font.style);
    this.pdf.setFontSize(sizePx * 0.75);
  }

  /**
   * Advance width of `text` in px, summed over its runs. jsPDF applies no kerning or GPOS, so a
   * run's width is the sum of per-code-point advances; those are cached per face (one jsPDF
   * measurement each).
   */
  width(font: ResolvedFont, text: string, sizePx: number): number {
    let units = 0;
    for (const run of this.runs(font, text)) {
      for (const ch of Array.from(run.text)) {
        const key = `${run.font.family}\u0000${run.font.style}\u0000${ch}`;
        let u = this.unitWidths.get(key);
        if (u === undefined) {
          this.pdf.setFont(run.font.family, run.font.style);
          u = this.pdf.getStringUnitWidth(ch);
          this.unitWidths.set(key, u);
        }
        units += u;
      }
    }
    return units * sizePx;
  }
}
