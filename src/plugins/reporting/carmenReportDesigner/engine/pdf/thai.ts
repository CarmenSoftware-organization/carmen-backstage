/**
 * Thai tone-mark stacking.
 *
 * jsPDF maps characters to glyphs through the cmap only: there is no GSUB / GPOS, so a tone mark
 * (U+0E48..U+0E4C) written after an upper vowel (U+0E31, U+0E34..U+0E37, U+0E47) is drawn at the
 * default mark position, on top of the vowel. The Rust renderer shapes with rustybuzz and gets
 * the mark placed above the vowel.
 *
 * This module reproduces the common case by geometry instead of by OpenType lookups: the mark is
 * lifted by (vowel top - mark bottom + gap), read from the font's own glyph bounding boxes, and
 * drawn as a separate text run (marks have zero advance, so removing them does not move the rest
 * of the line). Not handled (drawn at the font's default position, like the rest of the GPOS
 * repertoire): marks on tall consonants (ป ฝ ฟ ฬ), SARA AM, and mark-to-base anchors in general.
 */

const UPPER_VOWELS = new Set([0x0e31, 0x0e34, 0x0e35, 0x0e36, 0x0e37, 0x0e47]);
const isTone = (cp: number) => cp >= 0x0e48 && cp <= 0x0e4c;

/** Gap between the vowel top and the mark bottom, in 1/1000 em. */
const GAP = 30;

/** Just enough of a TrueType file to read a glyph's bounding box. */
export class GlyphBoxes {
  private readonly dv: DataView;
  private readonly tables = new Map<string, { o: number; l: number }>();
  private readonly upem: number;
  private readonly longLoca: boolean;
  private readonly cmap = new Map<number, number>();
  private cmapStart = 0;

  constructor(bytes: Uint8Array) {
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = this.dv.getUint16(4);
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 16;
      const tag = String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
      this.tables.set(tag, { o: this.dv.getUint32(o + 8), l: this.dv.getUint32(o + 12) });
    }
    const head = this.tables.get("head");
    this.upem = head ? this.dv.getUint16(head.o + 18) : 1000;
    this.longLoca = head ? this.dv.getInt16(head.o + 50) !== 0 : false;
    this.locateCmap();
  }

  private locateCmap(): void {
    const t = this.tables.get("cmap");
    if (!t) return;
    const count = this.dv.getUint16(t.o + 2);
    for (let i = 0; i < count; i++) {
      const pid = this.dv.getUint16(t.o + 4 + i * 8);
      const eid = this.dv.getUint16(t.o + 6 + i * 8);
      const off = this.dv.getUint32(t.o + 8 + i * 8);
      if (pid === 3 && eid === 1 && this.dv.getUint16(t.o + off) === 4) this.cmapStart = t.o + off;
    }
  }

  private glyphOf(cp: number): number {
    const cached = this.cmap.get(cp);
    if (cached !== undefined) return cached;
    let gid = 0;
    const base = this.cmapStart;
    if (base) {
      const dv = this.dv;
      const segX2 = dv.getUint16(base + 6);
      const end = base + 14;
      const start = end + segX2 + 2;
      const delta = start + segX2;
      const range = delta + segX2;
      for (let i = 0; i < segX2 / 2; i++) {
        if (cp > dv.getUint16(end + i * 2)) continue;
        const s = dv.getUint16(start + i * 2);
        if (cp >= s) {
          const ro = dv.getUint16(range + i * 2);
          if (ro === 0) gid = (cp + dv.getInt16(delta + i * 2)) & 0xffff;
          else {
            const g = dv.getUint16(range + i * 2 + ro + (cp - s) * 2);
            gid = g ? (g + dv.getInt16(delta + i * 2)) & 0xffff : 0;
          }
        }
        break;
      }
    }
    this.cmap.set(cp, gid);
    return gid;
  }

  /** Whether the font maps `cp` to a real glyph (not .notdef). */
  has(cp: number): boolean {
    return this.glyphOf(cp) !== 0;
  }

  /** `[yMin, yMax]` of the glyph for `cp` in font units, or null when it has no outline. */
  yExtent(cp: number): [number, number] | null {
    const loca = this.tables.get("loca");
    const glyf = this.tables.get("glyf");
    if (!loca || !glyf) return null;
    const gid = this.glyphOf(cp);
    const at = (g: number) => (this.longLoca ? this.dv.getUint32(loca.o + g * 4) : this.dv.getUint16(loca.o + g * 2) * 2);
    const a = at(gid);
    if (at(gid + 1) === a) return null;
    return [this.dv.getInt16(glyf.o + a + 4), this.dv.getInt16(glyf.o + a + 8)];
  }

  get unitsPerEm(): number {
    return this.upem;
  }
}

export interface StackedMark {
  /** Code-unit index in the line of the mark. */
  index: number;
  char: string;
  /** Lift in em (positive = up). */
  raiseEm: number;
}

/**
 * The tone marks of `line` that sit directly after an upper vowel, with the lift each needs, and the
 * line with those marks removed (they have no advance, so the remaining glyphs keep their places).
 */
export function stackMarks(line: string, boxes: GlyphBoxes): { rest: string; marks: StackedMark[] } {
  if (!/[่-์]/.test(line)) return { rest: line, marks: [] };
  const chars = Array.from(line);
  const marks: StackedMark[] = [];
  let rest = "";
  let index = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cp = ch.codePointAt(0) as number;
    const prev = i > 0 ? (chars[i - 1].codePointAt(0) as number) : 0;
    if (isTone(cp) && UPPER_VOWELS.has(prev)) {
      const v = boxes.yExtent(prev);
      const t = boxes.yExtent(cp);
      if (v && t) {
        marks.push({ index, char: ch, raiseEm: Math.max(0, v[1] - t[0] + GAP) / boxes.unitsPerEm });
        index += ch.length;
        continue;
      }
    }
    rest += ch;
    index += ch.length;
  }
  return { rest, marks };
}
