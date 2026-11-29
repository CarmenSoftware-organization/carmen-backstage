/**
 * Stroke icon set used by the ribbon, toolbox, dock tabs and status bar.
 * Every glyph is drawn on a 24x24 grid and strokes with `currentColor`, so
 * icons pick up the colour of the surrounding text.
 */
import type { ReactElement } from "react";
import { GLYPHS, type Shape } from "./glyphs";

export type IconName = keyof typeof GLYPHS;

/** Overlapping squares in toFront/toBack use a light tint rather than solid fill. */
const renderShape = (s: Shape, i: number): ReactElement => {
  const tint = "fill" in s ? { fill: "currentColor", fillOpacity: 0.2 } : {};
  if ("d" in s) return <path key={i} d={s.d} {...tint} />;
  if ("rect" in s) {
    const [x, y, width, height, rx] = s.rect;
    return <rect key={i} x={x} y={y} width={width} height={height} rx={rx} {...tint} />;
  }
  if ("circle" in s) {
    const [cx, cy, r] = s.circle;
    return <circle key={i} cx={cx} cy={cy} r={r} />;
  }
  const [cx, cy, rx, ry] = s.ellipse;
  return <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} />;
};

export interface IconProps {
  name: IconName;
  /** Default 16. */
  size?: number;
  /** Default 1.75. */
  strokeWidth?: number;
}

/** `<Icon name="text" size={16} strokeWidth={1.75} />` */
export function Icon({ name, size = 16, strokeWidth = 1.75 }: IconProps) {
  const shapes: Shape[] = GLYPHS[name] ?? [];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {shapes.map((sh, i) => renderShape(sh, i))}
    </svg>
  );
}
