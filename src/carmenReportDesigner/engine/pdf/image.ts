/**
 * Image drawer (port of report-core pdf/image.rs: `pdfGenerator.ts` case "image").
 *
 * The image is stretched to the element box and `objectFit` is never read. The format is sniffed
 * from the bytes, not from the data URI. Anything missing from the assets or not decodable (SVG,
 * corrupt data, unsupported colour type) draws nothing and raises no error, like the TS `catch`.
 *
 * Without a DOM, jsPDF can read:
 *  - PNG: natively, with its alpha channel kept as a soft mask (transparent pixels stay transparent).
 *  - JPEG: embedded as is.
 *  - GIF: jsPDF re-encodes the first frame as an opaque JPEG, which paints transparent pixels as a
 *    solid colour (the "green box" bug), and its RGBA-bitmap path silently drops alpha too. GIFs
 *    are therefore decoded here (first frame, same as Rust) to RGBA and wrapped in a PNG (stored
 *    deflate, no compressor) so jsPDF writes the alpha as a soft mask.
 *  - WebP: no pure-TS decoder is bundled. A WebP without alpha goes through jsPDF's own (opaque)
 *    WebP path; a WebP that carries alpha is SKIPPED, because jsPDF would paint its transparent
 *    pixels opaque.
 */
import type { RenderedBand } from "../../core/types";
import type { ImageElement } from "../../types";
import { evaluateExpression } from "../../utils/elementFactory";
import type { Painter, PreparedImage } from "./context";
import type { BoxPx } from "./shapes";

/** Largest decoded pixel buffer (bytes) accepted for one image: 128 MiB, as in Rust. */
const MAX_DECODED_BYTES = 128 * 1024 * 1024;

/**
 * `normalizeImageSrc` (pdfGenerator.ts): trim; keep `data:` / `http(s)://` / `blob:`; wrap a bare
 * base64 string sniffed by its magic prefix into a data URI; anything else is returned as is.
 */
export function normalizeImageSrc(raw: string): string {
  const src = raw.trim();
  const lower = src.slice(0, 8).toLowerCase();
  if (lower.startsWith("data:") || lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("blob:")) return src;
  const prefixes: [string, string][] = [
    ["iVBORw", "image/png"],
    ["/9j/", "image/jpeg"],
    ["R0lGOD", "image/gif"],
    ["PHN2", "image/svg+xml"],
  ];
  for (const [prefix, mime] of prefixes) if (src.startsWith(prefix)) return `data:${mime};base64,${src}`;
  if (src.length > 50 && /^[A-Za-z0-9+/=]+$/.test(src)) return `data:image/png;base64,${src}`;
  return src;
}

/**
 * The source string an image element draws: `img.src || evaluateExpression(img.dataField, ...)`,
 * only when the result is a non-empty string, then `normalizeImageSrc`.
 */
export function resolveImageSrc(img: ImageElement, rb: RenderedBand): string | null {
  let raw: unknown = img.src;
  if (!raw) {
    if (!img.dataField) return null;
    raw = evaluateExpression(img.dataField, rb.dataRow, rb.renderContext);
  }
  if (typeof raw !== "string" || raw === "") return null;
  return normalizeImageSrc(raw);
}

// ── GIF (first frame -> RGBA) ───────────────────────────────────────────────────────────

interface Bitmap {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** LZW decode of one GIF image's data into palette indices. */
function lzw(minCode: number, data: Uint8Array, pixelCount: number): Uint8Array | null {
  const out = new Uint8Array(pixelCount);
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const prefix = new Int16Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4097);
  let codeSize = minCode + 1;
  let next = eoi + 1;
  let prev = -1;
  let first = 0;
  let bits = 0;
  let acc = 0;
  let pos = 0;
  let outPos = 0;
  for (let i = 0; i < clear; i++) suffix[i] = i;
  while (outPos < pixelCount) {
    while (bits < codeSize) {
      if (pos >= data.length) return outPos > 0 ? out : null;
      acc |= data[pos++] << bits;
      bits += 8;
    }
    const code = acc & ((1 << codeSize) - 1);
    acc >>= codeSize;
    bits -= codeSize;
    if (code === clear) {
      codeSize = minCode + 1;
      next = eoi + 1;
      prev = -1;
      continue;
    }
    if (code === eoi) break;
    if (prev === -1) {
      if (code >= clear) return null;
      out[outPos++] = suffix[code];
      prev = code;
      first = code;
      continue;
    }
    let cur = code;
    let sp = 0;
    if (code >= next) {
      if (code > next) return null;
      stack[sp++] = first;
      cur = prev;
    }
    while (cur >= clear) {
      if (sp >= stack.length - 1) return null;
      stack[sp++] = suffix[cur];
      cur = prefix[cur];
    }
    first = suffix[cur];
    stack[sp++] = first;
    while (sp > 0 && outPos < pixelCount) out[outPos++] = stack[--sp];
    if (next < 4096) {
      prefix[next] = prev;
      suffix[next] = first;
      next++;
      if (next === 1 << codeSize && codeSize < 12) codeSize++;
    }
    prev = code;
  }
  return out;
}

/** First frame of a GIF as RGBA (`gif` crate `ColorOutput::RGBA`): the transparent index is alpha 0. */
function decodeGif(b: Uint8Array): Bitmap | null {
  if (b.length < 13) return null;
  let p = 6;
  const u16 = (i: number) => b[i] | (b[i + 1] << 8);
  const packed = b[10];
  p = 13;
  let globalTable: Uint8Array | null = null;
  if (packed & 0x80) {
    const n = 3 * (1 << ((packed & 7) + 1));
    globalTable = b.subarray(p, p + n);
    p += n;
  }
  let transparent = -1;
  while (p < b.length) {
    const tag = b[p++];
    if (tag === 0x21) {
      const label = b[p++];
      if (label === 0xf9 && b[p] >= 4) {
        if (b[p + 1] & 1) transparent = b[p + 4];
      }
      for (let n = b[p++]; n > 0 && p < b.length; n = b[p++]) p += n;
    } else if (tag === 0x2c) {
      const w = u16(p + 4);
      const h = u16(p + 6);
      const ip = b[p + 8];
      p += 9;
      if (w === 0 || h === 0 || w * h * 4 > MAX_DECODED_BYTES) return null;
      let table = globalTable;
      if (ip & 0x80) {
        const n = 3 * (1 << ((ip & 7) + 1));
        table = b.subarray(p, p + n);
        p += n;
      }
      if (!table) return null;
      const minCode = b[p++];
      if (minCode < 1 || minCode > 11) return null;
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (let n = b[p++]; n > 0 && p < b.length; n = b[p++]) {
        chunks.push(b.subarray(p, p + n));
        total += n;
        p += n;
      }
      const raw = new Uint8Array(total);
      let o = 0;
      for (const c of chunks) {
        raw.set(c, o);
        o += c.length;
      }
      const idx = lzw(minCode, raw, w * h);
      if (!idx) return null;
      const rgba = new Uint8ClampedArray(w * h * 4);
      // interlaced rows are stored in four passes
      const rowOf = (i: number): number => {
        if (!(ip & 0x40)) return i;
        const pass1 = Math.ceil(h / 8);
        const pass2 = Math.ceil((h - 4) / 8);
        const pass3 = Math.ceil((h - 2) / 4);
        if (i < pass1) return i * 8;
        if (i < pass1 + pass2) return (i - pass1) * 8 + 4;
        if (i < pass1 + pass2 + pass3) return (i - pass1 - pass2) * 4 + 2;
        return (i - pass1 - pass2 - pass3) * 2 + 1;
      };
      for (let row = 0; row < h; row++) {
        const dstRow = rowOf(row);
        for (let x = 0; x < w; x++) {
          const ci = idx[row * w + x];
          const d = (dstRow * w + x) * 4;
          if (ci === transparent) continue; // stays 0,0,0,0
          rgba[d] = table[ci * 3] ?? 0;
          rgba[d + 1] = table[ci * 3 + 1] ?? 0;
          rgba[d + 2] = table[ci * 3 + 2] ?? 0;
          rgba[d + 3] = 255;
        }
      }
      return { data: rgba, width: w, height: h };
    } else if (tag === 0x3b) {
      return null;
    } else {
      return null;
    }
  }
  return null;
}

// ── sniffing ────────────────────────────────────────────────────────────────────────────

const startsWith = (b: Uint8Array, sig: number[]) => b.length >= sig.length && sig.every((v, i) => b[i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode.apply(null, Array.from(b.subarray(from, to)));

/** Does this WebP carry an alpha channel (VP8X alpha flag, VP8L alpha_is_used, or an ALPH chunk)? */
function webpHasAlpha(b: Uint8Array): boolean {
  const kind = ascii(b, 12, 16);
  if (kind === "VP8X") return (b[20] & 0x10) !== 0;
  if (kind === "VP8L") return (b[24] & 0x10) !== 0;
  return false;
}

// ── RGBA -> PNG (stored deflate blocks) ────────────────────────────────────────────────
//
// jsPDF's "RGBA" bitmap path drops the alpha channel (it fills a field the PDF writer never reads),
// while its PNG path turns alpha into a proper soft mask. A decoded bitmap is therefore wrapped in
// a PNG whose zlib stream uses uncompressed ("stored") blocks: no compressor needed, jsPDF
// re-compresses it when writing the document.

let crcTable: Uint32Array | undefined;
function crc32(parts: Uint8Array[]): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const part of parts) for (let i = 0; i < part.length; i++) crc = crcTable[(crc ^ part[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

const be32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];

function chunk(type: string, data: Uint8Array): Uint8Array {
  const t = Uint8Array.from([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]);
  const out = new Uint8Array(12 + data.length);
  out.set(be32(data.length), 0);
  out.set(t, 4);
  out.set(data, 8);
  out.set(be32(crc32([t, data])), 8 + data.length);
  return out;
}

/** An 8-bit RGBA PNG of `bmp` (filter 0, stored deflate). */
function encodePngRgba(bmp: Bitmap): Uint8Array {
  const { width, height } = bmp;
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(bmp.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const z = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  z[0] = 0x78;
  z[1] = 0x01;
  let o = 2;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, Math.min(raw.length, (i + 1) * 65535));
    z[o++] = i === blocks - 1 ? 1 : 0;
    z[o++] = part.length & 255;
    z[o++] = part.length >>> 8;
    z[o++] = ~part.length & 255;
    z[o++] = (~part.length >>> 8) & 255;
    z.set(part, o);
    o += part.length;
  }
  z.set(be32(adler32(raw)), o);
  const ihdr = Uint8Array.from([...be32(width), ...be32(height), 8, 6, 0, 0, 0]);
  const parts = [Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const c of parts) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

let counter = 0;

/** Decode (or validate) `bytes` for jsPDF; `null` = skip the image. */
function prepare(bytes: Uint8Array): PreparedImage | null {
  const alias = `img${counter++}`;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return { alias, format: "PNG", data: bytes };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { alias, format: "JPEG", data: bytes };
  if (ascii(bytes, 0, 4) === "GIF8") {
    const bmp = decodeGif(bytes);
    return bmp ? { alias, format: "PNG", data: encodePngRgba(bmp) } : null;
  }
  if (bytes.length > 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    if (webpHasAlpha(bytes)) return null;
    return { alias, format: "WEBP", data: bytes };
  }
  return null;
}

export function drawImage(p: Painter, img: ImageElement, b: BoxPx, rb: RenderedBand): void {
  const src = resolveImageSrc(img, rb);
  if (src === null) return;
  drawImageSrc(p, src, b, img.objectFit);
}

/** Draw the already-resolved `src` (a key of `assets.images`) into `b` with the given fit; no-op when missing/undecodable. */
export function drawImageSrc(p: Painter, src: string, b: BoxPx, fit: "fill" | "contain" | "cover" | undefined): void {
  const bytes = p.assets.images.get(src);
  if (!bytes) return;
  let prepared = p.images.get(src);
  if (prepared === undefined) {
    try {
      prepared = prepare(bytes);
    } catch {
      prepared = null;
    }
    p.images.set(src, prepared);
  }
  if (!prepared || !(b.w > 0) || !(b.h > 0)) return;
  try {
    let box = b;
    let pop: (() => void) | null = null;
    if (fit === "contain" || fit === "cover") {
      const props = p.pdf.getImageProperties(prepared.data);
      const iw = props.width;
      const ih = props.height;
      if (iw > 0 && ih > 0) {
        const sx = b.w / iw;
        const sy = b.h / ih;
        const scale = fit === "contain" ? Math.min(sx, sy) : Math.max(sx, sy);
        const w = iw * scale;
        const h = ih * scale;
        box = { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
        if (fit === "cover") {
          p.pdf.saveGraphicsState();
          p.pdf.rect(b.x, b.y, b.w, b.h, null).clip().discardPath();
          pop = () => p.pdf.restoreGraphicsState();
        }
      }
    }
    try {
      p.pdf.addImage(prepared.data, prepared.format, box.x, box.y, box.w, box.h, prepared.alias, "FAST");
    } finally {
      pop?.();
    }
  } catch {
    // a decoder rejecting the file draws nothing, like the TS `catch`; remember it
    p.images.set(src, null);
  }
}
