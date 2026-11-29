/**
 * Chart renderer: canvas 2D drawing routines for bar, line, pie and area charts.
 *
 * Every function receives already computed layout values (plot size, maximum
 * value, palette) and only paints; scaling and data lookup live in the callers.
 */

/** Parameters shared by the axis based charts (bar, line, area). */
interface ChartDrawParams {
  ctx: CanvasRenderingContext2D;
  categories: string[];
  series: { name: string; data: number[] }[];
  /** Space reserved around the plot area for axis labels. */
  padding: { top: number; right: number; bottom: number; left: number };
  plotW: number;
  plotH: number;
  maxVal: number;
  colors: string[];
}

const GRID_STEPS = 4;

function colorAt(colors: string[], i: number): string {
  return colors[i % colors.length];
}

/** Horizontal guide lines across the plot area. */
function drawGrid(p: ChartDrawParams): void {
  const { ctx, padding, plotW, plotH } = p;
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= GRID_STEPS; i++) {
    const y = padding.top + (plotH * i) / GRID_STEPS;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + plotW, y);
    ctx.stroke();
  }
}

/** Category captions under the x axis for the point based charts. */
function drawPointLabels(p: ChartDrawParams, stepX: number): void {
  const { ctx, categories, padding, plotH } = p;
  ctx.fillStyle = "#666";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "center";
  categories.forEach((cat, i) => {
    ctx.fillText(cat, padding.left + i * stepX, padding.top + plotH + 14);
  });
}

function yFor(p: ChartDrawParams, val: number): number {
  return p.padding.top + p.plotH - (val / p.maxVal) * p.plotH;
}

/** Grouped bar chart: one cluster per category, one bar per series. */
export function drawBarChart(params: ChartDrawParams) {
  const { ctx, categories, series, padding, plotW, plotH, maxVal, colors } = params;
  const groupW = plotW / categories.length;
  const barW = (groupW - 10) / series.length;

  drawGrid(params);

  categories.forEach((cat, ci) => {
    const groupX = padding.left + ci * groupW + 5;
    series.forEach((s, si) => {
      const val = s.data[ci] || 0;
      const barH = (val / maxVal) * plotH;
      ctx.fillStyle = colorAt(colors, si);
      ctx.beginPath();
      ctx.roundRect(groupX + si * barW, padding.top + plotH - barH, barW - 2, barH, [2, 2, 0, 0]);
      ctx.fill();
    });

    ctx.fillStyle = "#666";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cat, groupX + (groupW - 10) / 2, padding.top + plotH + 14);
  });

  // y axis scale, maxVal at the top down to 0
  ctx.fillStyle = "#999";
  ctx.font = "9px sans-serif";
  ctx.textAlign = "right";
  for (let i = 0; i <= GRID_STEPS; i++) {
    const y = padding.top + (plotH * i) / GRID_STEPS;
    ctx.fillText(String(Math.round(maxVal * (1 - i / GRID_STEPS))), padding.left - 4, y + 3);
  }
}

/** Polyline per series with a dot on every data point. */
export function drawLineChart(params: ChartDrawParams) {
  const { ctx, series, padding, plotW, categories, colors } = params;
  drawGrid(params);
  const stepX = plotW / Math.max(categories.length - 1, 1);

  series.forEach((s, si) => {
    const color = colorAt(colors, si);
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    s.data.forEach((val, di) => {
      const x = padding.left + di * stepX;
      const y = yFor(params, val);
      if (di === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    s.data.forEach((val, di) => {
      ctx.beginPath();
      ctx.arc(padding.left + di * stepX, yFor(params, val), 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  });

  drawPointLabels(params, stepX);
}

/** Pie chart of the first series, with % labels on slices over 5% and a legend. */
export function drawPieChart(
  ctx: CanvasRenderingContext2D,
  categories: string[],
  series: { name: string; data: number[] }[],
  w: number,
  h: number,
  colors: string[],
) {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(cx, cy) - 30;
  const values = series[0]?.data ?? [];
  const total = values.reduce((a, b) => a + b, 0) || 1;

  let angle = -Math.PI / 2;
  values.forEach((val, i) => {
    const sweep = (val / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angle, angle + sweep);
    ctx.closePath();
    ctx.fillStyle = colorAt(colors, i);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();

    const pct = Math.round((val / total) * 100);
    if (pct > 5) {
      const mid = angle + sweep / 2;
      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${pct}%`, cx + Math.cos(mid) * r * 0.65, cy + Math.sin(mid) * r * 0.65);
    }
    angle += sweep;
  });

  // legend row along the bottom
  const legendY = h - 16;
  let legendX = 10;
  categories.forEach((cat, i) => {
    ctx.fillStyle = colorAt(colors, i);
    ctx.fillRect(legendX, legendY - 6, 8, 8);
    ctx.fillStyle = "#666";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(cat, legendX + 12, legendY - 2);
    legendX += ctx.measureText(cat).width + 24;
  });
}

/** Area chart: translucent fill under each series plus a 2px outline. */
export function drawAreaChart(params: ChartDrawParams) {
  const { ctx, series, padding, plotW, plotH, categories, colors } = params;
  drawGrid(params);
  const stepX = plotW / Math.max(categories.length - 1, 1);

  series.forEach((s, si) => {
    const color = colorAt(colors, si);

    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top + plotH);
    s.data.forEach((val, di) => ctx.lineTo(padding.left + di * stepX, yFor(params, val)));
    ctx.lineTo(padding.left + (s.data.length - 1) * stepX, padding.top + plotH);
    ctx.closePath();
    ctx.fillStyle = color + "30"; // ~19% alpha as hex suffix
    ctx.fill();

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    s.data.forEach((val, di) => {
      const x = padding.left + di * stepX;
      const y = yFor(params, val);
      if (di === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });

  drawPointLabels(params, stepX);
}

// ─── Whole-chart helper ──────────────────────────────────────────

const PALETTE = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#ef4444"];

/**
 * Paint a complete chart (title, plot, legend) onto `ctx` in a w x h box.
 * Same layout the on-screen chart element uses.
 */
export function drawChart(
  ctx: CanvasRenderingContext2D,
  chartData: {
    chartType: "bar" | "line" | "pie" | "area";
    title?: string;
    categories: string[];
    series: { name: string; data: number[] }[];
  },
  w: number,
  h: number,
): void {
  const padding = { top: 30, right: 20, bottom: 30, left: 40 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;

  ctx.clearRect(0, 0, w, h);

  if (chartData.title) {
    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = "#333";
    ctx.textAlign = "center";
    ctx.fillText(chartData.title, w / 2, 16);
  }

  const maxVal = Math.max(...chartData.series.flatMap((s) => s.data), 1);
  const params = {
    ctx,
    categories: chartData.categories,
    series: chartData.series,
    padding,
    plotW,
    plotH,
    maxVal,
    colors: PALETTE,
  };

  switch (chartData.chartType) {
    case "bar":
      drawBarChart(params);
      break;
    case "line":
      drawLineChart(params);
      break;
    case "pie":
      drawPieChart(ctx, chartData.categories, chartData.series, w, h, PALETTE);
      break;
    case "area":
      drawAreaChart(params);
      break;
  }

  if (chartData.chartType !== "pie") {
    const legendY = h - 4;
    let lx = padding.left;
    chartData.series.forEach((s, i) => {
      ctx.fillStyle = PALETTE[i % PALETTE.length];
      ctx.fillRect(lx, legendY - 6, 8, 8);
      ctx.fillStyle = "#666";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(s.name, lx + 12, legendY);
      lx += ctx.measureText(s.name).width + 24;
    });
  }
}
