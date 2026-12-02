/**
 * Font book (port of report-core pdf/mod.rs `FontBook` / `FontFamily::pick`).
 *
 * Every family falls back to Sarabun (`FALLBACK_FAMILY`), so the book holds one family with up to
 * four styles. A missing style falls back along bolditalic -> bold -> italic -> regular,
 * bold -> regular, italic -> regular. Styles are embedded into the PDF lazily: a style nobody
 * draws with is never registered with jsPDF and therefore not written.
 */
import type { jsPDF } from "jspdf";
import type { FontSet } from "./index";
import { GlyphBoxes } from "./thai";

import { FALLBACK_FAMILY } from "../fontFamilies";

export { FALLBACK_FAMILY };

type StyleName = "normal" | "bold" | "italic" | "bolditalic";

const FILES: Record<StyleName, string> = {
  normal: "Sarabun-Regular.ttf",
  bold: "Sarabun-Bold.ttf",
  italic: "Sarabun-Italic.ttf",
  bolditalic: "Sarabun-BoldItalic.ttf",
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
  /** jsPDF style key the font was registered under. */
  style: StyleName;
}

export class FontBook {
  private readonly registered = new Set<StyleName>();
  private readonly unitWidths = new Map<string, number>();
  private readonly boxes = new Map<StyleName, GlyphBoxes>();

  constructor(
    private readonly pdf: jsPDF,
    private readonly fonts: FontSet,
  ) {
    if (!hasBytes(fonts.regular)) {
      throw new Error(
        `font family "${FALLBACK_FAMILY}" is missing from the assets (PdfAssets.fonts.regular is empty)`,
      );
    }
  }

  private bytes(style: StyleName): Uint8Array | undefined {
    const f = this.fonts;
    return style === "normal" ? f.regular : style === "bold" ? f.bold : style === "italic" ? f.italic : f.boldItalic;
  }

  /** Port of `FontFamily::pick`; the family name is irrelevant (everything is Sarabun). */
  resolve(_family: string, bold: boolean, italic: boolean): ResolvedFont {
    const chain: StyleName[] =
      bold && italic
        ? ["bolditalic", "bold", "italic", "normal"]
        : bold
          ? ["bold", "normal"]
          : italic
            ? ["italic", "normal"]
            : ["normal"];
    const style = chain.find((s) => hasBytes(this.bytes(s))) ?? "normal";
    if (!this.registered.has(style)) {
      const file = FILES[style];
      this.pdf.addFileToVFS(file, toBinaryString(this.bytes(style) as Uint8Array));
      this.pdf.addFont(file, FALLBACK_FAMILY, style, undefined, "Identity-H");
      this.registered.add(style);
    }
    return { style };
  }

  /** Glyph bounding boxes of the style `font` resolved to (for Thai mark stacking). */
  glyphBoxes(font: ResolvedFont): GlyphBoxes {
    let g = this.boxes.get(font.style);
    if (!g) {
      g = new GlyphBoxes(this.bytes(font.style) as Uint8Array);
      this.boxes.set(font.style, g);
    }
    return g;
  }

  /** Select `font` at `sizePx` (px, as in the design; jsPDF wants pt). */
  use(font: ResolvedFont, sizePx: number): void {
    this.pdf.setFont(FALLBACK_FAMILY, font.style);
    this.pdf.setFontSize(sizePx * 0.75);
  }

  /**
   * Advance width of `text` in px. jsPDF applies no kerning or GPOS, so a width is the sum of
   * per-code-point advances; those are cached per style (one jsPDF measurement each).
   */
  width(font: ResolvedFont, text: string, sizePx: number): number {
    if (text === "") return 0;
    let units = 0;
    for (const ch of Array.from(text)) {
      const key = `${font.style}\u0000${ch}`;
      let u = this.unitWidths.get(key);
      if (u === undefined) {
        this.pdf.setFont(FALLBACK_FAMILY, font.style);
        u = this.pdf.getStringUnitWidth(ch);
        this.unitWidths.set(key, u);
      }
      units += u;
    }
    return units * sizePx;
  }
}
