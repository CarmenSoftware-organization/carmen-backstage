/** FastReport attribute parsing shared by the element and band converters. DOM-free, ES5-safe. */
import type { BorderConfig, Borders, BorderStyle } from "../../types";

export function num(s: string | undefined, d: number): number {
  if (s === undefined || s === "") return d;
  const v = parseFloat(s);
  return isNaN(v) ? d : v;
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function mmToPx(mm: number): number {
  return Math.round((mm * 96) / 25.4);
}

const NAMED_COLORS: Record<string, string> = {
  transparent: "transparent",
  black: "#000000",
  white: "#ffffff",
  silver: "#c0c0c0",
  gainsboro: "#dcdcdc",
  gray: "#808080",
  grey: "#808080",
  lightgray: "#d3d3d3",
  lightgrey: "#d3d3d3",
  darkgray: "#a9a9a9",
  darkgrey: "#a9a9a9",
  dimgray: "#696969",
  dimgrey: "#696969",
  darkred: "#8b0000",
  maroon: "#800000",
  orange: "#ffa500",
  navy: "#000080",
  darkblue: "#00008b",
  darkgreen: "#006400",
  whitesmoke: "#f5f5f5",
  red: "#ff0000",
  blue: "#0000ff",
  green: "#008000",
  yellow: "#ffff00",
};

function hex2(n: number): string {
  const s = Math.max(0, Math.min(255, Math.round(n))).toString(16);
  return s.length < 2 ? "0" + s : s;
}

/** FastReport colour (name, `#RRGGBB`, `r, g, b` or `a, r, g, b`) -> `#rrggbb`/`transparent`; null when unknown. */
export function mapColor(c: string): string | null {
  const t = c.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(t)) return ("#" + t.charAt(1) + t.charAt(1) + t.charAt(2) + t.charAt(2) + t.charAt(3) + t.charAt(3)).toLowerCase();
  if (/^#[0-9a-fA-F]{8}$/.test(t)) return ("#" + t.substring(3)).toLowerCase();
  const named = Object.prototype.hasOwnProperty.call(NAMED_COLORS, t.toLowerCase()) ? NAMED_COLORS[t.toLowerCase()] : undefined;
  if (named) return named;
  const nums = t.split(",");
  if (nums.length === 3 || nums.length === 4) {
    const v: number[] = [];
    for (let i = 0; i < nums.length; i++) {
      const n = parseInt(nums[i].trim(), 10);
      if (isNaN(n)) return null;
      v.push(n);
    }
    const rgb = v.length === 4 ? v.slice(1) : v;
    return "#" + hex2(rgb[0]) + hex2(rgb[1]) + hex2(rgb[2]);
  }
  return null;
}

/** Colour attribute or `fallback`; `onUnknown` is told about a value it could not map. */
export function colorAttr(v: string | undefined, fallback: string, onUnknown: (raw: string) => void): string {
  if (v === undefined || v === "") return fallback;
  const c = mapColor(v);
  if (c === null) {
    onUnknown(v);
    return fallback;
  }
  return c;
}

export interface FontInfo {
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

/** `Tahoma, 8pt, style=Bold, Italic` -> size and style flags (the family is always Sarabun). */
export function parseFont(v: string | undefined): FontInfo {
  const out: FontInfo = { size: 8, bold: false, italic: false, underline: false };
  if (!v) return out;
  const parts = v.split(",");
  if (parts.length > 1) out.size = num(parts[1].trim().replace(/pt$/i, ""), 8);
  for (let i = 2; i < parts.length; i++) {
    const tok = parts[i].trim().replace(/^style\s*=\s*/i, "").toLowerCase();
    if (tok === "bold") out.bold = true;
    else if (tok === "italic") out.italic = true;
    else if (tok === "underline") out.underline = true;
  }
  return out;
}

function borderStyle(v: string | undefined): BorderStyle {
  if (v === "Dot") return "dotted";
  if (v === "Dash" || v === "DashDot" || v === "DashDotDot") return "dashed";
  return "solid";
}

/** Edges named by `Border.Lines` ("All", "Left, Top"); empty when none. */
export function borderEdges(lines: string | undefined): string[] {
  if (!lines) return [];
  const out: string[] = [];
  const toks = lines.split(",");
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i].trim();
    if (t === "All") return ["top", "right", "bottom", "left"];
    if (t === "Top" || t === "Right" || t === "Bottom" || t === "Left") out.push(t.toLowerCase());
  }
  return out;
}

export interface BorderLook {
  color: string;
  width: number;
  style: BorderStyle;
}

export function borderLook(a: Record<string, string>, onUnknown: (raw: string) => void): BorderLook {
  return {
    color: colorAttr(a["Border.Color"], "#000000", onUnknown),
    width: num(a["Border.Width"], 1),
    style: borderStyle(a["Border.Style"]),
  };
}

/** `Border.Lines`/`Color`/`Width`/`Style` -> per-edge borders; undefined when the object has none. */
export function parseBorders(a: Record<string, string>, onUnknown: (raw: string) => void): Borders | undefined {
  const edges = borderEdges(a["Border.Lines"]);
  if (edges.length === 0) return undefined;
  const look = borderLook(a, onUnknown);
  const out: Borders = {};
  for (let i = 0; i < edges.length; i++) {
    const cfg: BorderConfig = { style: look.style, width: look.width, color: look.color };
    (out as Record<string, BorderConfig>)[edges[i]] = { ...cfg };
  }
  return out;
}
