/**
 * Barcode and QR drawers (port of report-core pdf/barcode.rs).
 *
 * The TS generator rasterised the code on a canvas (JsBarcode / `qrcode`) and stretched that bitmap
 * into the element box. Here the code is drawn as vector paths, but the bitmap layout is
 * reproduced number for number (JsBarcode 3.12.3 canvas renderer, qrcode 1.5.4 canvas renderer)
 * and the whole canvas is scaled non-uniformly into the element box.
 *
 * JsBarcode's encoders (CODE128 auto code-set selection, EAN13 with guard bars and the split text
 * groups, CODE39) are ported directly instead of pulling in jsbarcode.
 */
import QRCode from "qrcode";
import type { Painter } from "./context";
import { BLACK, WHITE, type BoxPx, Path, drawLine, drawPath, drawRect, pushBoxTransform, rgb } from "./shapes";
import { fillText, type HAlign } from "./text";

/** `failBox` (pdfGenerator.ts): a 1 px #f87171 outline, plus a diagonal for barcodes. */
export function failBox(p: Painter, b: BoxPx, cross: boolean): void {
  const red = rgb(0xf8, 0x71, 0x71);
  drawRect(p.pdf, b, null, [red, 1]);
  if (cross) drawLine(p.pdf, [b.x, b.y], [b.x + b.w, b.y + b.h], red, 1);
}

// ── JsBarcode encoders ──────────────────────────────────────────────────────────────────

/** One JsBarcode "encoding": a run of modules plus the text printed under it. */
interface Encoding {
  /** '0' / '1' modules. */
  data: string;
  text: string;
  /** The encoding's own bar height (EAN guard bars are taller). */
  height: number;
  /** `textAlign: "left"` override (EAN13 leading digit). */
  left: boolean;
}

const BARS = [
  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100",
  "10011001000", "10011000100", "10001100100", "11001001000", "11001000100", "11000100100",
  "10110011100", "10011011100", "10011001110", "10111001100", "10011101100", "10011100110",
  "11001110010", "11001011100", "11001001110", "11011100100", "11001110100", "11101101110",
  "11101001100", "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
  "11011011000", "11011000110", "11000110110", "10100011000", "10001011000", "10001000110",
  "10110001000", "10001101000", "10001100010", "11010001000", "11000101000", "11000100010",
  "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110",
  "11101110110", "11010001110", "11000101110", "11011101000", "11011100010", "11011101110",
  "11101011000", "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
  "11101111010", "11001000010", "11110001010", "10100110000", "10100001100", "10010110000",
  "10010000110", "10000101100", "10000100110", "10110010000", "10110000100", "10011010000",
  "10011000010", "10000110100", "10000110010", "11000010010", "11001010000", "11110111010",
  "11000010100", "10001111010", "10100111100", "10010111100", "10010011110", "10111100100",
  "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
  "11011110110", "11110110110", "10101111000", "10100011110", "10001011110", "10111101000",
  "10111100010", "11110101000", "11110100010", "10111011110", "10111101110", "11101011110",
  "11110101110", "11010000100", "11010010000", "11010011100", "1100011101011",
];

/** CODE128 values longer than this draw the fail box (JsBarcode overflows the stack on them). */
const CODE128_MAX_CHARS = 4096;
const SHIFT = 98;
const STOP = 106;
const SET_A = 0;
const SET_B = 1;
const SET_C = 2;

const inA = (c: number) => c <= 0x5f || (c >= 0xc8 && c <= 0xcf);
const inB = (c: number) => (c >= 0x20 && c <= 0x7f) || (c >= 0xc8 && c <= 0xcf);
const isDigit = (c: number) => c >= 0x30 && c <= 0x39;

/** `^(\xCF*[0-9]{2}\xCF*)*` length. */
function matchSetC(s: number[]): number {
  let pos = 0;
  for (;;) {
    let p = pos;
    while (s[p] === 0xcf) p++;
    if (!(p < s.length && isDigit(s[p]) && p + 1 < s.length && isDigit(s[p + 1]))) return pos;
    p += 2;
    while (s[p] === 0xcf) p++;
    pos = p;
  }
}

function runLen(s: number[], from: number, f: (c: number) => boolean): number {
  let n = 0;
  while (from + n < s.length && f(s[from + n])) n++;
  return n;
}

type AutoMode = { kind: "ab"; isA: boolean } | { kind: "c" };

/** `autoSelectFromAB` / `autoSelectFromC` as a loop; `false` where the JS regex match returns null. */
function autoSelectFrom(all: number[], mode: AutoMode, out: number[]): boolean {
  let s = all;
  for (;;) {
    if (mode.kind === "c") {
      const n = matchSetC(s);
      out.push(...s.slice(0, n));
      if (n === s.length) return true;
      s = s.slice(n);
      const isA = runLen(s, 0, inA) >= runLen(s, 0, inB);
      out.push(isA ? 206 : 205);
      mode = { kind: "ab", isA };
    } else {
      const f = mode.isA ? inA : inB;
      // ^(R+?)(([0-9]{2}){2,})([^0-9]|$): the shortest prefix after which an even run of >= 4 digits ends
      let k = 1;
      let toC = false;
      let d = 0;
      while (k <= s.length && f(s[k - 1])) {
        d = k > 1 && isDigit(s[k - 1]) ? d - 1 : runLen(s, k, isDigit);
        if (d >= 4 && d % 2 === 0) {
          toC = true;
          break;
        }
        k++;
      }
      if (toC) {
        out.push(...s.slice(0, k), 204);
        s = s.slice(k);
        mode = { kind: "c" };
        continue;
      }
      const n = runLen(s, 0, f);
      if (n === 0) return false;
      out.push(...s.slice(0, n));
      if (n === s.length) return true;
      out.push(mode.isA ? 205 : 206);
      s = s.slice(n);
      mode = { kind: "ab", isA: !mode.isA };
    }
  }
}

/** `auto.js`: start character plus mode switches. */
function autoSelectModes(s: number[]): number[] | null {
  const out: number[] = [];
  if (matchSetC(s) >= 2) {
    out.push(210);
    if (!autoSelectFrom(s, { kind: "c" }, out)) return null;
  } else {
    const isA = runLen(s, 0, inA) > runLen(s, 0, inB);
    out.push(isA ? 208 : 209);
    if (!autoSelectFrom(s, { kind: "ab", isA }, out)) return null;
  }
  // first [\xCD\xCE](.)[\xCD\xCE] becomes SHIFT + char
  for (let i = 0; i + 2 < out.length; i++) {
    if ((out[i] === 205 || out[i] === 206) && (out[i + 2] === 205 || out[i + 2] === 206)) {
      out.splice(i, 3, 203, out[i + 1]);
      break;
    }
  }
  return out;
}

const getBar = (index: number): string => BARS[index] ?? "";

/** `CODE128.next` as a loop: the module string and the weighted checksum (`null` = JS NaN). */
function code128Next(bytes: number[], startSet: number): { out: string; checksum: number | null } {
  let out = "";
  let checksum: number | null = 0;
  let set = startSet;
  let i = 0;
  let pos = 1;
  while (i < bytes.length) {
    let index: number | null;
    if (bytes[i] >= 200) {
      const code = bytes[i] - 105;
      i++;
      index = code;
      if (code === 101) set = SET_A;
      else if (code === 100) set = SET_B;
      else if (code === 99) set = SET_C;
      else if (code === SHIFT && (set === SET_A || set === SET_B) && i < bytes.length) {
        const c = bytes[i];
        bytes[i] = set === SET_A ? (c > 95 ? c - 96 : c) : c < 32 ? c + 96 : c;
      }
    } else if (set === SET_A) {
      const c = bytes[i++];
      index = c < 32 ? c + 64 : c - 32;
    } else if (set === SET_B) {
      index = bytes[i++] - 32;
    } else {
      const a = bytes[i++];
      if (i < bytes.length) {
        const b = bytes[i++];
        index = (a - 48) * 10 + b - 48;
      } else {
        index = null;
      }
    }
    out += index === null ? "" : getBar(index);
    checksum = index === null || checksum === null ? null : checksum + index * pos;
    pos++;
  }
  return { out, checksum };
}

function code128(value: string): Encoding[] | null {
  const codes = Array.from(value, (c) => c.codePointAt(0) as number);
  if (codes.length > CODE128_MAX_CHARS) return null;
  if (codes.length === 0 || !codes.every((c) => c <= 0x7f || (c >= 0xc8 && c <= 0xd3))) return null;
  const data = autoSelectModes(codes);
  if (!data || data.length < 2) return null;
  const bytes = data.slice();
  const startIndex = (bytes.shift() as number) - 105;
  const startSet = startIndex === 103 ? SET_A : startIndex === 104 ? SET_B : startIndex === 105 ? SET_C : -1;
  if (startSet < 0) return null;
  const { out, checksum } = code128Next(bytes, startSet);
  const check = checksum === null ? "" : getBar((checksum + startIndex) % 103);
  const bits = `${getBar(startIndex)}${out}${check}${BARS[STOP]}`;
  const text = data
    .slice(1)
    .filter((c) => c >= 0x20 && c <= 0x7e)
    .map((c) => String.fromCharCode(c))
    .join("");
  return [{ data: bits, text, height: 0, left: false }];
}

const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const EAN_R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const EAN13_STRUCTURE = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

function ean13Checksum(d: number[]): number {
  const sum = d.slice(0, 12).reduce((a, n, i) => a + n * (i % 2 === 1 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

function ean13(value: string, display: boolean, guardHeight: number): Encoding[] | null {
  if (!/^[0-9]*$/.test(value)) return null;
  const d = Array.from(value, (c) => c.charCodeAt(0) - 48);
  if (d.length === 12) d.push(ean13Checksum(d));
  if (d.length !== 13 || d[12] !== ean13Checksum(d)) return null;
  const text = d.join("");
  const structure = EAN13_STRUCTURE[d[0]];
  const left = d
    .slice(1, 7)
    .map((n, i) => (structure[i] === "L" ? EAN_L[n] : EAN_G[n]))
    .join("");
  const right = d
    .slice(7, 13)
    .map((n) => EAN_R[n])
    .join("");
  const enc = (data: string, t: string, height: number, leftAlign: boolean): Encoding => ({ data, text: t, height, left: leftAlign });
  const out: Encoding[] = [];
  if (display) out.push(enc("000000000000", text.slice(0, 1), 0, true));
  out.push(enc("101", "", guardHeight, false));
  out.push(enc(left, text.slice(1, 7), 0, false));
  out.push(enc("01010", "", guardHeight, false));
  out.push(enc(right, text.slice(7, 13), 0, false));
  out.push(enc("101", "", guardHeight, false));
  return out;
}

const CODE39_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*";
const CODE39_ENC = [
  20957, 29783, 23639, 30485, 20951, 29813, 23669, 20855, 29789, 23645, 29975, 23831, 30533, 22295, 30149, 24005, 21623, 29981, 23837, 22301,
  30023, 23879, 30545, 22343, 30161, 24017, 21959, 30065, 23921, 22385, 29015, 18263, 29141, 17879, 29045, 18293, 17783, 29021, 18269, 17477,
  17489, 17681, 20753, 35770,
];

function code39(value: string): Encoding[] | null {
  const data = value.toUpperCase();
  if (data === "" || !Array.from(data).every((c) => c !== "*" && CODE39_CHARS.includes(c))) return null;
  const bin = (c: string) => CODE39_ENC[CODE39_CHARS.indexOf(c)].toString(2);
  let bits = bin("*");
  for (const c of Array.from(data)) bits += bin(c) + "0";
  bits += bin("*");
  return [{ data: bits, text: data, height: 0, left: false }];
}

// ── JsBarcode canvas layout ────────────────────────────────────────────────────────────

const MODULE_W = 2;
const BAR_H = 50;
const MARGIN = 4;
const FONT_SIZE = 14;
const TEXT_MARGIN = 2;
/** Canvas `monospace` advance per character, as a fraction of the font size (the browser's real font is unknown). */
const MONO_ADVANCE = 0.6;

const monoWidth = (text: string): number =>
  Array.from(text).reduce((a, c) => a + ((c.codePointAt(0) as number) > 0xffff ? 2 : 1), 0) * MONO_ADVANCE * FONT_SIZE;

/**
 * `barcode` case. `format` is `b.format || "CODE128"`; JsBarcode registers each name as written,
 * UPPER and lower case, so anything else (including `QR`, which the designer allows) throws and
 * the TS draws the fail box.
 */
export function drawBarcode(p: Painter, format: string, value: string, showText: boolean, b: BoxPx): void {
  const guardHeight = BAR_H + FONT_SIZE / 2 + TEXT_MARGIN;
  let encodings: Encoding[] | null;
  switch (format) {
    case "CODE128":
    case "code128":
      encodings = code128(value);
      break;
    case "EAN13":
    case "ean13":
      encodings = ean13(value, showText, guardHeight);
      break;
    case "CODE39":
    case "code39":
      encodings = code39(value);
      break;
    default:
      encodings = null;
  }
  if (!encodings) {
    failBox(p, b, true);
    return;
  }
  for (const e of encodings) if (e.height === 0) e.height = BAR_H;

  // calculateEncodingAttributes
  const laid = encodings.map((e) => {
    const textW = showText ? monoWidth(e.text) : 0;
    const barW = e.data.length * MODULE_W;
    const hasText = showText && e.text !== "";
    const padding = showText && barW < textW && !e.left ? Math.floor((textW - barW) / 2) : 0;
    return {
      width: Math.ceil(Math.max(textW, barW)),
      height: e.height + (hasText ? FONT_SIZE + TEXT_MARGIN : 0) + MARGIN * 2,
      padding,
    };
  });
  const canvasW = laid.reduce((a, l) => a + l.width, 0) + MARGIN * 2;
  const canvasH = laid.reduce((a, l) => Math.max(a, l.height), 0);
  if (!(canvasW > 0) || !(canvasH > 0) || !(b.w > 0) || !(b.h > 0)) return;

  const canvas: BoxPx = { x: 0, y: 0, w: canvasW, h: canvasH };
  const pop = pushBoxTransform(p.pdf, p.pageHeightPt, b, canvas);
  drawRect(p.pdf, canvas, WHITE, null);

  const bars = new Path();
  let offset = MARGIN;
  encodings.forEach((e, idx) => {
    const l = laid[idx];
    let i = 0;
    while (i < e.data.length) {
      if (e.data[i] !== "1") {
        i++;
        continue;
      }
      const start = i;
      while (i < e.data.length && e.data[i] === "1") i++;
      bars.rect(offset + start * MODULE_W + l.padding, MARGIN, (i - start) * MODULE_W, e.height);
    }
    offset += l.width;
  });
  drawPath(p.pdf, bars, BLACK, null);

  if (showText) {
    offset = MARGIN;
    encodings.forEach((e, idx) => {
      const l = laid[idx];
      if (e.text !== "") {
        const baseline = e.height + TEXT_MARGIN + MARGIN + FONT_SIZE;
        const [x, align]: [number, HAlign] =
          e.left || l.padding > 0 ? [offset, "left"] : [offset + l.width / 2, "center"];
        fillText(p.pdf, p.fonts, e.text, x, baseline, FONT_SIZE, false, BLACK, align);
      }
      offset += l.width;
    });
  }
  pop();
}

/**
 * `qrcode` case: `QRCode.toDataURL(value, { margin: 1, width: 300 })`, error level from the element (default M). The module matrix comes from `QRCode.create` (no canvas).
 */
export function drawQr(p: Painter, value: string, b: BoxPx, level: "L" | "M" | "Q" | "H" = "M"): void {
  let size: number;
  let dark: (row: number, col: number) => boolean;
  try {
    const m = QRCode.create(value, { errorCorrectionLevel: level === "L" || level === "Q" || level === "H" ? level : "M" }).modules;
    size = m.size;
    dark = (row, col) => row < size && col < size && m.get(row, col) === 1;
  } catch {
    failBox(p, b, false);
    return;
  }
  // qrcode/lib/renderer/utils.js getScale / getImageWidth / qrToImageData
  const margin = 1;
  const total = size + margin * 2;
  const scale = 300 >= total ? 300 / total : 4;
  const symbol = Math.floor(total * scale);
  const scaledMargin = margin * scale;
  const moduleOf: (number | null)[] = [];
  for (let i = 0; i < symbol; i++) {
    moduleOf.push(i >= scaledMargin && i < symbol - scaledMargin ? Math.floor((i - scaledMargin) / scale) : null);
  }
  // pixel segments with the same module index
  const segs: { a: number; b: number; m: number | null }[] = [];
  moduleOf.forEach((m, i) => {
    const last = segs[segs.length - 1];
    if (last && last.m === m) last.b = i + 1;
    else segs.push({ a: i, b: i + 1, m });
  });
  const path = new Path();
  for (const row of segs) {
    if (row.m === null) continue;
    let run: [number, number] | null = null;
    const flush = () => {
      if (run) path.rect(run[0], row.a, run[1] - run[0], row.b - row.a);
      run = null;
    };
    for (const col of segs) {
      if (col.m !== null && dark(row.m, col.m)) {
        if (run && run[1] === col.a) run[1] = col.b;
        else {
          flush();
          run = [col.a, col.b];
        }
      } else flush();
    }
    flush();
  }
  if (symbol === 0 || !(b.w > 0) || !(b.h > 0)) return;
  const canvas: BoxPx = { x: 0, y: 0, w: symbol, h: symbol };
  const pop = pushBoxTransform(p.pdf, p.pageHeightPt, b, canvas);
  drawRect(p.pdf, canvas, WHITE, null);
  drawPath(p.pdf, path, BLACK, null);
  pop();
}
