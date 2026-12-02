/**
 * Colours, rectangles, lines and paths (port of report-core pdf/shapes.rs).
 *
 * Everything is in design px. The jsPDF document is created in "px" units with the
 * `px_scaling` hotfix, so 1 px = 0.75 pt exactly like the Rust page transform.
 */
import { GState, type jsPDF, type Matrix } from "jspdf";
import type { BorderStyle, Borders } from "../../types";

export interface Paint {
  r: number;
  g: number;
  b: number;
  /** 0..1 */
  a: number;
}

export const BLACK: Paint = { r: 0, g: 0, b: 0, a: 1 };
export const WHITE: Paint = { r: 255, g: 255, b: 255, a: 1 };

export const rgb = (r: number, g: number, b: number): Paint => ({ r, g, b, a: 1 });

const NAMED: Record<string, [number, number, number]> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  orange: [255, 165, 0],
  purple: [128, 0, 128],
  pink: [255, 192, 203],
  brown: [165, 42, 42],
  cyan: [0, 255, 255],
  magenta: [255, 0, 255],
  silver: [192, 192, 192],
  navy: [0, 0, 128],
};

const HEX = /^[0-9a-fA-F]+$/;

/**
 * Parse a CSS colour (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, a few names).
 * `null` for `transparent`, empty and unparseable strings (an unparseable colour is not
 * painted rather than guessed).
 */
export function parseColor(input: string | null | undefined): Paint | null {
  if (typeof input !== "string") return null;
  const s = input.trim();
  if (s === "" || s.toLowerCase() === "transparent") return null;
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (!HEX.test(hex)) return null;
    const h = (i: number, n: number) => parseInt(hex.slice(i, i + n), 16);
    switch (hex.length) {
      case 3:
        return rgb(h(0, 1) * 17, h(1, 1) * 17, h(2, 1) * 17);
      case 6:
        return rgb(h(0, 2), h(2, 2), h(4, 2));
      case 8:
        return { r: h(0, 2), g: h(2, 2), b: h(4, 2), a: h(6, 2) / 255 };
      default:
        return null;
    }
  }
  const lower = s.toLowerCase();
  const m = /^rgba?\((.*)\)$/.exec(lower);
  if (m) {
    const parts = m[1].split(/[,\s/]+/).filter((p) => p !== "");
    if (parts.length < 3) return null;
    const c = (p: string) => {
      const v = Number(p);
      return Number.isFinite(v) ? Math.min(255, Math.max(0, Math.round(v))) : NaN;
    };
    let a = 1;
    if (parts[3] !== undefined) {
      const p = parts[3];
      a = p.endsWith("%") ? Number(p.slice(0, -1)) / 100 : Number(p);
      if (!Number.isFinite(a)) return null;
    }
    const [r, g, b] = [c(parts[0]), c(parts[1]), c(parts[2])];
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b, a: Math.min(1, Math.max(0, a)) };
  }
  const n = NAMED[lower];
  return n ? rgb(n[0], n[1], n[2]) : null;
}

/** An axis-aligned box in px. */
export interface BoxPx {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Stroke = readonly [Paint, number];

/** Run `fn` with the given fill / stroke opacity applied (no graphics state change when opaque). */
export function withAlpha(pdf: jsPDF, fillA: number, strokeA: number, fn: () => void): void {
  if (fillA >= 1 && strokeA >= 1) {
    fn();
    return;
  }
  pdf.saveGraphicsState();
  pdf.setGState(new GState({ opacity: fillA, "stroke-opacity": strokeA }));
  fn();
  pdf.restoreGraphicsState();
}

function applyColors(pdf: jsPDF, fill: Paint | null, stroke: Stroke | null): void {
  if (fill) pdf.setFillColor(fill.r, fill.g, fill.b);
  if (stroke) {
    pdf.setDrawColor(stroke[0].r, stroke[0].g, stroke[0].b);
    pdf.setLineWidth(Math.max(0, stroke[1]));
  }
}

/**
 * Rectangle with optional fill and stroke (jsPDF "F" / "D" / "FD"); the stroke is centred on
 * the edge. A negative width / height flips the box over its origin (canvas `fillRect`);
 * non-finite boxes draw nothing.
 */
export function drawRect(pdf: jsPDF, b: BoxPx, fill: Paint | null, stroke: Stroke | null, radius = 0): void {
  if (!fill && !stroke) return;
  if (![b.x, b.y, b.w, b.h].every(Number.isFinite)) return;
  const x = b.w < 0 ? b.x + b.w : b.x;
  const y = b.h < 0 ? b.y + b.h : b.y;
  const w = Math.abs(b.w);
  const h = Math.abs(b.h);
  withAlpha(pdf, fill?.a ?? 1, stroke?.[0].a ?? 1, () => {
    applyColors(pdf, fill, stroke);
    const style = fill && stroke ? "FD" : fill ? "F" : "S";
    const r = Math.min(Number.isFinite(radius) ? radius : 0, w / 2, h / 2);
    if (r > 0) pdf.roundedRect(x, y, w, h, r, r, style);
    else pdf.rect(x, y, w, h, style);
  });
}

/** Dash pattern (design px) for a border / line style; `null` = solid (also none / undefined). */
export function dashFor(style: BorderStyle | undefined, width: number): number[] | null {
  if (!(width > 0)) return null;
  if (style === "dashed") return [3 * width, 2 * width];
  if (style === "dotted") return [width, width];
  return null;
}

/** Stroked straight line (jsPDF `line`), solid unless `dash` is given (dotted gets a round cap). */
export function drawLine(
  pdf: jsPDF,
  from: readonly [number, number],
  to: readonly [number, number],
  paint: Paint,
  width: number,
  dash: number[] | null = null,
  round = false,
): void {
  if (![...from, ...to].every(Number.isFinite)) return;
  withAlpha(pdf, 1, paint.a, () => {
    applyColors(pdf, null, [paint, width]);
    if (dash) {
      pdf.setLineDashPattern(dash, 0);
      if (round) pdf.setLineCap("round");
    }
    pdf.line(from[0], from[1], to[0], to[1], "S");
    if (dash) {
      pdf.setLineDashPattern([], 0);
      if (round) pdf.setLineCap("butt");
    }
  });
}

/**
 * Draw each present edge of `borders` inside the box with its own width and colour. Style
 * "none" (or a non-positive width / unparseable colour) draws nothing; dashed / dotted use `dashFor`.
 */
export function drawBorders(pdf: jsPDF, b: BoxPx, borders: Borders | undefined): void {
  if (!borders) return;
  const edge = (e: Borders[keyof Borders], from: (w: number) => [number, number], to: (w: number) => [number, number]) => {
    if (!e || e.style === "none") return;
    const w = Number(e.width);
    const c = parseColor(e.color);
    if (!c || !(w > 0)) return;
    drawLine(pdf, from(w), to(w), c, w, dashFor(e.style, w), e.style === "dotted");
  };
  edge(borders.top, (w) => [b.x, b.y + w / 2], (w) => [b.x + b.w, b.y + w / 2]);
  edge(borders.right, (w) => [b.x + b.w - w / 2, b.y], (w) => [b.x + b.w - w / 2, b.y + b.h]);
  edge(borders.bottom, (w) => [b.x, b.y + b.h - w / 2], (w) => [b.x + b.w, b.y + b.h - w / 2]);
  edge(borders.left, (w) => [b.x + w / 2, b.y], (w) => [b.x + w / 2, b.y + b.h]);
}

/** A path recorded in design px (move / line / cubic / close), painted with `drawPath`. */
export class Path {
  readonly ops: (readonly [string, ...number[]])[] = [];
  moveTo(x: number, y: number): void {
    this.ops.push(["M", x, y]);
  }
  lineTo(x: number, y: number): void {
    this.ops.push(["L", x, y]);
  }
  cubicTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    this.ops.push(["C", x1, y1, x2, y2, x, y]);
  }
  close(): void {
    this.ops.push(["Z"]);
  }
  /** Add a closed rectangle subpath. */
  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.close();
  }
  get isEmpty(): boolean {
    return this.ops.length === 0;
  }
}

/** Trace `path` into the jsPDF current path (no paint operator yet). */
export function tracePath(pdf: jsPDF, path: Path): void {
  for (const [op, ...v] of path.ops) {
    if (op === "M") pdf.moveTo(v[0], v[1]);
    else if (op === "L") pdf.lineTo(v[0], v[1]);
    else if (op === "C") pdf.curveTo(v[0], v[1], v[2], v[3], v[4], v[5]);
    else pdf.close();
  }
}

/** Fill and / or stroke an arbitrary path (canvas `fill()` / `stroke()`). */
export function drawPath(pdf: jsPDF, path: Path, fill: Paint | null, stroke: Stroke | null): void {
  if (path.isEmpty || (!fill && !stroke)) return;
  if (!path.ops.every(([, ...v]) => v.every(Number.isFinite))) return;
  withAlpha(pdf, fill?.a ?? 1, stroke?.[0].a ?? 1, () => {
    applyColors(pdf, fill, stroke);
    tracePath(pdf, path);
    if (fill && stroke) pdf.fillStroke();
    else if (fill) pdf.fill();
    else pdf.stroke();
  });
}

/** `pdf.Matrix` is a constructor at runtime; the typings declare it as a plain method. */
type MatrixCtor = new (a: number, b: number, c: number, d: number, e: number, f: number) => Matrix;

/**
 * Map a bitmap-like `canvas` (origin 0, 0) onto the element box `b`, stretching non-uniformly,
 * clipped to the canvas (Rust `transform_into`). Returns a function that undoes it.
 *
 * jsPDF flips y itself, so the extra `cm` has to be conjugated by that flip: a design point
 * (X, Y) is emitted as (0.75 X, H - 0.75 Y) and must land where (b.x + sx X, b.y + sy Y) would.
 */
export function pushBoxTransform(pdf: jsPDF, pageHeightPt: number, b: BoxPx, canvas: BoxPx): () => void {
  const sx = b.w / canvas.w;
  const sy = b.h / canvas.h;
  pdf.saveGraphicsState();
  pdf.setCurrentTransformationMatrix(
    new (pdf.Matrix as unknown as MatrixCtor)(sx, 0, 0, sy, 0.75 * b.x, pageHeightPt * (1 - sy) - 0.75 * b.y),
  );
  const clip = new Path();
  clip.rect(canvas.x, canvas.y, canvas.w, canvas.h);
  tracePath(pdf, clip);
  pdf.clip();
  pdf.discardPath();
  return () => {
    pdf.restoreGraphicsState();
  };
}

/**
 * Rotate everything drawn until the returned function is called by `deg` degrees about the
 * design-px point (cx, cy), in the same visual direction as the canvas CSS `rotate(deg)`
 * (clockwise on screen). PDF space is y-up, so that is a negative mathematical angle; the cm is
 * conjugated by the page flip like `pushBoxTransform`.
 */
export function pushRotation(pdf: jsPDF, pageHeightPt: number, cx: number, cy: number, deg: number): () => void {
  const t = (-deg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const px = 0.75 * cx;
  const py = pageHeightPt - 0.75 * cy;
  pdf.saveGraphicsState();
  pdf.setCurrentTransformationMatrix(
    new (pdf.Matrix as unknown as MatrixCtor)(cos, sin, -sin, cos, px - cos * px + sin * py, py - sin * px - cos * py),
  );
  return () => {
    pdf.restoreGraphicsState();
  };
}
