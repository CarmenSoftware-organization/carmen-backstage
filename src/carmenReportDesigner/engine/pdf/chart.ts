/**
 * Chart drawer (port of report-core pdf/chart.rs: `pdfGenerator.ts` case "chart" +
 * `chartRenderer.ts`).
 *
 * The old TS painted `drawChart` on an offscreen canvas (2x), then stretched that bitmap into the
 * element box. Here the same canvas calls become vector paths and text in "canvas css px" (w x h),
 * scaled into the box by the same factor the bitmap rounding implies.
 *
 * Facts reproduced from the TS on purpose:
 * - `drawChart` begins with `ctx.clearRect(0, 0, w, h)` on a context already scaled 2x, which wipes
 *   the `backgroundColor` fill done just before it. The background is never visible and not drawn.
 * - Any exception inside `drawChart` (missing `chartData` / `series` / `categories`, a pie with a
 *   negative radius, ...) was caught before `addImage`, so nothing is drawn.
 * - `ctx.textBaseline = "middle"` set by the pie chart persists for the legend that follows.
 *
 * Fonts: `sans-serif` resolves to the Sarabun fallback. Trigonometry uses a fixed-iteration Taylor
 * series so geometry is bit-identical on every JS engine.
 */
import type { Painter } from "./context";
import { type BoxPx, type Paint, Path, WHITE, drawPath, drawRect, pushBoxTransform, rgb } from "./shapes";
import { type HAlign, fillText } from "./text";

const GRID_STEPS = 4;
const TAU = Math.PI * 2;
const PI = Math.PI;
/** Distance from the em-box middle to the alphabetic baseline for `textBaseline = "middle"`. */
const MIDDLE_OFFSET = 0.35;

const PALETTE: Paint[] = [rgb(0x4f, 0x46, 0xe5), rgb(0x06, 0xb6, 0xd4), rgb(0x10, 0xb9, 0x81), rgb(0xf5, 0x9e, 0x0b), rgb(0xef, 0x44, 0x44)];
const GRID = rgb(0xe5, 0xe7, 0xeb);
const TEXT_666 = rgb(0x66, 0x66, 0x66);
const TEXT_999 = rgb(0x99, 0x99, 0x99);
const TEXT_333 = rgb(0x33, 0x33, 0x33);

const colorAt = (i: number): Paint => PALETTE[i % PALETTE.length];

/** JS `Math.round` (half rounds up). */
const jsRound = (x: number): number => Math.floor(x + 0.5);

/** `(sin x, cos x)` from a Taylor series after reducing `x` to `[-pi, pi]`. */
function sinCos(x: number): [number, number] {
  const r = x - Math.floor(x / TAU + 0.5) * TAU;
  const r2 = r * r;
  let s = r;
  let c = 1;
  let ts = r;
  let tc = 1;
  for (let n = 1; n <= 16; n++) {
    const k = 2 * n;
    tc = (-tc * r2) / ((k - 1) * k);
    ts = (-ts * r2) / (k * (k + 1));
    c += tc;
    s += ts;
  }
  return [s, c];
}

/**
 * `ctx.arc(cx, cy, r, start, end)` (clockwise) appended to `path` as cubic beziers; the current
 * point is first joined to the arc start with a line, like the canvas does.
 */
function arc(path: Path, cx: number, cy: number, r: number, start: number, end: number): void {
  if (![cx, cy, r, start, end].every(Number.isFinite)) return;
  let sweep = end - start;
  if (!Number.isFinite(sweep)) return;
  if (sweep >= TAU) sweep = TAU;
  else if (sweep < 0) {
    sweep -= TAU * Math.floor(sweep / TAU);
    sweep = Math.min(TAU, Math.max(0, sweep));
  }
  const [s0, c0] = sinCos(start);
  path.lineTo(cx + r * c0, cy + r * s0);
  if (sweep === 0 || r === 0) return;
  const n = Math.max(1, Math.ceil(sweep / (PI / 2)));
  const step = sweep / n;
  const [sh, ch] = sinCos(step / 2);
  const k = sh === 0 ? 0 : ((4 / 3) * (1 - ch)) / sh;
  let a0 = start;
  for (let i = 0; i < n; i++) {
    const a1 = a0 + step;
    const [sa, ca] = sinCos(a0);
    const [sb, cb] = sinCos(a1);
    const x0 = cx + r * ca;
    const y0 = cy + r * sa;
    const x3 = cx + r * cb;
    const y3 = cy + r * sb;
    path.cubicTo(x0 - k * r * sa, y0 + k * r * ca, x3 + k * r * sb, y3 - k * r * cb, x3, y3);
    a0 = a1;
  }
}

const SANS_BOLD = true;

function text(
  p: Painter,
  t: string,
  x: number,
  baseline: number,
  size: number,
  bold: boolean,
  color: Paint,
  align: HAlign,
): void {
  fillText(p.pdf, p.fonts, t, x, baseline, size, bold, color, align);
}

function measure(p: Painter, t: string, size: number, bold: boolean): number {
  return p.fonts.width(p.fonts.resolve("", bold, false), t, size);
}

function fillRect(p: Painter, x: number, y: number, w: number, h: number, color: Paint): void {
  drawRect(p.pdf, { x, y, w, h }, color, null);
}

/** `ctx.roundRect(x, y, w, h, [tl, tr, br, bl])` filled; canvas radius clamping and mirroring included. */
function fillRoundRect(p: Painter, x0: number, y0: number, w0: number, h0: number, radii: [number, number, number, number], color: Paint): void {
  if (![x0, y0, w0, h0].every(Number.isFinite)) return;
  let [tl, tr, br, bl] = radii;
  let [x, y, w, h] = [x0, y0, w0, h0];
  if (w < 0) {
    x += w;
    w = -w;
    [tl, tr] = [tr, tl];
    [bl, br] = [br, bl];
  }
  if (h < 0) {
    y += h;
    h = -h;
    [tl, bl] = [bl, tl];
    [tr, br] = [br, tr];
  }
  let f = 1;
  for (const [len, sum] of [
    [w, tl + tr],
    [w, bl + br],
    [h, tl + bl],
    [h, tr + br],
  ]) {
    if (sum > 0 && len / sum < f) f = len / sum;
  }
  if (f < 1) {
    tl *= f;
    tr *= f;
    br *= f;
    bl *= f;
  }
  if (w === 0 || h === 0) return;
  const K = 0.5522847498307933;
  const pa = new Path();
  pa.moveTo(x + tl, y);
  pa.lineTo(x + w - tr, y);
  pa.cubicTo(x + w - tr + K * tr, y, x + w, y + tr - K * tr, x + w, y + tr);
  pa.lineTo(x + w, y + h - br);
  pa.cubicTo(x + w, y + h - br + K * br, x + w - br + K * br, y + h, x + w - br, y + h);
  pa.lineTo(x + bl, y + h);
  pa.cubicTo(x + bl - K * bl, y + h, x, y + h - bl + K * bl, x, y + h - bl);
  pa.lineTo(x, y + tl);
  pa.cubicTo(x, y + tl - K * tl, x + tl - K * tl, y, x + tl, y);
  pa.close();
  drawPath(p.pdf, pa, color, null);
}

interface Series {
  name: string;
  data: number[];
}

interface Plot {
  padTop: number;
  padLeft: number;
  w: number;
  h: number;
  max: number;
}

const yFor = (pl: Plot, v: number) => pl.padTop + pl.h - (v / pl.max) * pl.h;
const bottomOf = (pl: Plot) => pl.padTop + pl.h;

function drawGrid(p: Painter, pl: Plot): void {
  for (let i = 0; i <= GRID_STEPS; i++) {
    const y = pl.padTop + (pl.h * i) / GRID_STEPS;
    const pa = new Path();
    pa.moveTo(pl.padLeft, y);
    pa.lineTo(pl.padLeft + pl.w, y);
    drawPath(p.pdf, pa, null, [GRID, 0.5]);
  }
}

function drawPointLabels(p: Painter, pl: Plot, cats: string[], stepX: number): void {
  cats.forEach((cat, i) => text(p, cat, pl.padLeft + i * stepX, bottomOf(pl) + 14, 10, false, TEXT_666, "center"));
}

function drawBar(p: Painter, pl: Plot, cats: string[], series: Series[]): void {
  const groupW = pl.w / cats.length;
  const barW = (groupW - 10) / series.length;
  drawGrid(p, pl);
  cats.forEach((cat, ci) => {
    const groupX = pl.padLeft + ci * groupW + 5;
    series.forEach((s, si) => {
      const v = s.data[ci];
      const val = v !== undefined && v !== 0 && !Number.isNaN(v) ? v : 0;
      const barH = (val / pl.max) * pl.h;
      fillRoundRect(p, groupX + si * barW, bottomOf(pl) - barH, barW - 2, barH, [2, 2, 0, 0], colorAt(si));
    });
    text(p, cat, groupX + (groupW - 10) / 2, bottomOf(pl) + 14, 10, false, TEXT_666, "center");
  });
  for (let i = 0; i <= GRID_STEPS; i++) {
    const y = pl.padTop + (pl.h * i) / GRID_STEPS;
    text(p, String(jsRound(pl.max * (1 - i / GRID_STEPS))), pl.padLeft - 4, y + 3, 9, false, TEXT_999, "right");
  }
}

function polyline(pl: Plot, s: Series, stepX: number): Path {
  const pa = new Path();
  s.data.forEach((val, di) => {
    const x = pl.padLeft + di * stepX;
    const y = yFor(pl, val);
    if (di === 0) pa.moveTo(x, y);
    else pa.lineTo(x, y);
  });
  return pa;
}

function drawLineChart(p: Painter, pl: Plot, cats: string[], series: Series[]): void {
  drawGrid(p, pl);
  const stepX = pl.w / Math.max(cats.length - 1, 1);
  series.forEach((s, si) => {
    const color = colorAt(si);
    drawPath(p.pdf, polyline(pl, s, stepX), null, [color, 2]);
    s.data.forEach((val, di) => {
      const cx = pl.padLeft + di * stepX;
      const cy = yFor(pl, val);
      const pa = new Path();
      pa.moveTo(cx + 3, cy);
      arc(pa, cx, cy, 3, 0, TAU);
      pa.close();
      drawPath(p.pdf, pa, color, null);
    });
  });
  drawPointLabels(p, pl, cats, stepX);
}

function drawArea(p: Painter, pl: Plot, cats: string[], series: Series[]): void {
  drawGrid(p, pl);
  const stepX = pl.w / Math.max(cats.length - 1, 1);
  series.forEach((s, si) => {
    const color = colorAt(si);
    const pa = new Path();
    pa.moveTo(pl.padLeft, bottomOf(pl));
    s.data.forEach((val, di) => pa.lineTo(pl.padLeft + di * stepX, yFor(pl, val)));
    pa.lineTo(pl.padLeft + (s.data.length - 1) * stepX, bottomOf(pl));
    pa.close();
    // color + "30": 0x30 / 255 alpha
    drawPath(p.pdf, pa, { ...color, a: 0x30 / 255 }, null);
    drawPath(p.pdf, polyline(pl, s, stepX), null, [color, 2]);
  });
  drawPointLabels(p, pl, cats, stepX);
}

function drawPie(p: Painter, cats: string[], first: number[], w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(cx, cy) - 30;
  let total = first.reduce((a, b) => a + b, 0);
  if (total === 0 || Number.isNaN(total)) total = 1;
  let angle = -PI / 2;
  first.forEach((val, i) => {
    const sweep = (val / total) * TAU;
    const pa = new Path();
    pa.moveTo(cx, cy);
    arc(pa, cx, cy, r, angle, angle + sweep);
    pa.close();
    drawPath(p.pdf, pa, colorAt(i), [WHITE, 2]);
    const pct = jsRound((val / total) * 100);
    if (pct > 5) {
      const mid = angle + sweep / 2;
      const [sm, cm] = sinCos(mid);
      text(p, `${pct}%`, cx + cm * r * 0.65, cy + sm * r * 0.65 + MIDDLE_OFFSET * 10, 10, SANS_BOLD, WHITE, "center");
    }
    angle += sweep;
  });
  const legendY = h - 16;
  let legendX = 10;
  cats.forEach((cat, i) => {
    fillRect(p, legendX, legendY - 6, 8, 8, colorAt(i));
    text(p, cat, legendX + 12, legendY - 2 + MIDDLE_OFFSET * 9, 9, false, TEXT_666, "left");
    legendX += measure(p, cat, 9, false) + 24;
  });
}

interface LooseChart {
  chartType?: string;
  title?: string;
  categories?: string[] | null;
  series?: { name?: string | null; data?: unknown[] | null }[] | null;
}

/** `case "chart"`. */
export function drawChart(p: Painter, chartData: unknown, b: BoxPx): void {
  const w = b.w;
  const h = b.h;
  const cd = chartData as LooseChart | null | undefined;
  if (!cd || !cd.series) return;
  const kind = cd.chartType ?? "";
  const drawnKind = kind === "bar" || kind === "line" || kind === "pie" || kind === "area";
  const cats: string[] = cd.categories ? cd.categories.map(String) : [];
  // TypeErrors in drawChart: categories are read by every known chart type
  if (drawnKind && !cd.categories) return;
  const series: Series[] = [];
  // `Math.max(...series.flatMap(s => s.data), 1)` sees an absent `data` as one `undefined`
  // element, so the maximum is NaN (no throw there); only the later `s.data.forEach` /
  // `s.data[ci]` of a chart that actually walks its points throws
  let nanMax = false;
  for (const s of cd.series) {
    const name = s.name ?? "undefined";
    if (Array.isArray(s.data)) {
      series.push({ name, data: s.data.map((n) => (typeof n === "number" ? n : 0)) });
    } else if (kind === "pie") {
      series.push({ name, data: [] });
    } else if (kind === "bar" && cats.length === 0) {
      // a bar chart without categories never reads `s.data`: grid, NaN axis labels and the legend
      nanMax = true;
      series.push({ name, data: [] });
    } else if (drawnKind) {
      return;
    } else {
      series.push({ name, data: [] });
    }
  }
  const pieR = Math.min(w / 2, h / 2) - 30;
  if (kind === "pie" && pieR < 0 && series[0] && series[0].data.length > 0) return; // ctx.arc with a negative radius throws
  if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return;

  // canvas of round(2w) x round(2h) device px, drawn at 2x: the bitmap is stretched into the box
  const canvas: BoxPx = { x: 0, y: 0, w: Math.max(jsRound(w * 2), 1) / 2, h: Math.max(jsRound(h * 2), 1) / 2 };
  const pop = pushBoxTransform(p.pdf, p.pageHeightPt, b, canvas);
  try {
    paint(p, kind, cd.title, cats, series, nanMax, w, h);
  } finally {
    pop();
  }
}

function paint(p: Painter, kind: string, title: string | undefined, cats: string[], series: Series[], nanMax: boolean, w: number, h: number): void {
  const padTop = 30;
  const padLeft = 40;
  const pl: Plot = {
    padTop,
    padLeft,
    w: w - padLeft - 20,
    h: h - padTop - 30,
    max: nanMax ? NaN : series.reduce((m, s) => s.data.reduce((a, v) => Math.max(a, v), m), 1),
  };
  if (title) text(p, title, w / 2, 16, 12, true, TEXT_333, "center");
  if (kind === "bar") drawBar(p, pl, cats, series);
  else if (kind === "line") drawLineChart(p, pl, cats, series);
  else if (kind === "pie") drawPie(p, cats, series[0]?.data ?? [], w, h);
  else if (kind === "area") drawArea(p, pl, cats, series);
  if (kind !== "pie") {
    const legendY = h - 4;
    let lx = pl.padLeft;
    series.forEach((s, i) => {
      fillRect(p, lx, legendY - 6, 8, 8, colorAt(i));
      text(p, s.name, lx + 12, legendY, 9, false, TEXT_666, "left");
      lx += measure(p, s.name, 9, false) + 24;
    });
  }
}
