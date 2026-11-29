import { useEffect, useRef } from "react";
import type { ChartElement } from "../../../types";
import { drawBarChart, drawLineChart, drawPieChart, drawAreaChart } from "../../../utils/chartRenderer";

const CHART_COLORS = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#ef4444"];
const CHART_PADDING = { top: 30, right: 20, bottom: 30, left: 40 };

export function ChartContent({ element }: { element: ChartElement }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Effects run after the DOM commit, so a canvas resize (which clears it) is redrawn.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const { chartData } = element;
    const w = canvas.width;
    const h = canvas.height;
    const padding = CHART_PADDING;
    const colors = CHART_COLORS;

    ctx.clearRect(0, 0, w, h);

    if (chartData.title) {
      ctx.font = "bold 12px sans-serif";
      ctx.fillStyle = "#333";
      ctx.textAlign = "center";
      ctx.fillText(chartData.title, w / 2, 16);
    }

    // Floor of 1 keeps the scale valid when every value is 0.
    const maxVal = Math.max(...chartData.series.flatMap((s) => s.data), 1);
    const params = {
      ctx,
      categories: chartData.categories,
      series: chartData.series,
      padding,
      plotW: w - padding.left - padding.right,
      plotH: h - padding.top - padding.bottom,
      maxVal,
      colors,
    };

    switch (chartData.chartType) {
      case "bar":
        drawBarChart(params);
        break;
      case "line":
        drawLineChart(params);
        break;
      case "pie":
        drawPieChart(ctx, chartData.categories, chartData.series, w, h, colors);
        break;
      case "area":
        drawAreaChart(params);
        break;
    }

    // Legend along the bottom (pie charts label their own slices).
    if (chartData.chartType !== "pie") {
      const baseline = h - 4;
      let x = padding.left;
      chartData.series.forEach((s, i) => {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(x, baseline - 6, 8, 8);
        ctx.fillStyle = "#666";
        ctx.font = "9px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(s.name, x + 12, baseline);
        x += ctx.measureText(s.name).width + 24;
      });
    }
  }, [element.chartData, element.width, element.height]);

  return (
    <div className="chart-element-content" style={{ background: element.backgroundColor }}>
      <canvas
        ref={canvasRef}
        width={element.width}
        height={element.height}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
