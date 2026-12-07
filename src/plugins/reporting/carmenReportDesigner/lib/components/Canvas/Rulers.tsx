/**
 * Rulers drawn along the top and left edges of the design page.
 *
 * Zero is placed at the content edge (inside the margins) so ruler values line
 * up with element coordinates; the margin strips are shaded. Tick spacing
 * follows the zoom: the major step doubles until two majors are at least
 * MIN_MAJOR_PX apart on screen, then the finest subdivision that still leaves
 * MIN_MINOR_PX between minor ticks is chosen.
 */
import { useMemo } from "react";
import { PX_PER_UNIT, type RulerUnit } from "../../../store/designerState";

export interface RulersProps {
  width: number;
  height: number;
  marginLeft: number;
  marginRight: number;
  marginTop: number;
  marginBottom: number;
  zoom: number;
  unit: RulerUnit;
}

const RULER_SIZE = 20;

/** First major step per unit, expressed in that unit. */
const BASE_MAJOR: Record<RulerUnit, number> = { cm: 1, mm: 10, px: 100 };
const MIN_MAJOR_PX = 36;
const MIN_MINOR_PX = 5;

type TickKind = "major" | "mid" | "minor";

interface Tick {
  /** Screen pixels from the page edge. */
  pos: number;
  kind: TickKind;
  label?: string;
}

const TICK_LEN: Record<TickKind, number> = { major: 9, mid: 6, minor: 3 };

function makeTicks(
  lengthPx: number,
  originPx: number,
  trailingMarginPx: number,
  unit: RulerUnit,
  zoom: number,
): Tick[] {
  const screenPerUnit = PX_PER_UNIT[unit] * zoom;

  let majorStep = BASE_MAJOR[unit];
  while (majorStep * screenPerUnit < MIN_MAJOR_PX) majorStep *= 2;
  const majorScreen = majorStep * screenPerUnit;

  const subdivisions = [10, 5, 4, 2, 1].find((n) => majorScreen / n >= MIN_MINOR_PX) ?? 1;

  const zeroAt = originPx * zoom;
  const total = lengthPx * zoom;
  const lastLabelPos = (lengthPx - trailingMarginPx) * zoom + 0.5;
  const from = Math.floor(-zeroAt / majorScreen) * subdivisions;
  const to = Math.ceil((total - zeroAt) / majorScreen) * subdivisions;

  const out: Tick[] = [];
  for (let i = from; i <= to; i++) {
    const pos = zeroAt + (i / subdivisions) * majorScreen;
    if (pos < 0 || pos > total) continue;

    const onMajor = i % subdivisions === 0;
    const onMid = !onMajor && subdivisions % 2 === 0 && i % (subdivisions / 2) === 0;
    const value = (i / subdivisions) * majorStep;

    out.push({
      pos,
      kind: onMajor ? "major" : onMid ? "mid" : "minor",
      label: onMajor && value >= 0 && pos <= lastLabelPos ? String(value) : undefined,
    });
  }
  return out;
}

export function Rulers({
  width,
  height,
  marginLeft,
  marginRight,
  marginTop,
  marginBottom,
  zoom,
  unit,
}: RulersProps) {
  /** One entry per ruler (horizontal, vertical) with everything its <svg> needs. */
  const rulers = useMemo(
    () =>
      (["h", "v"] as const).map((orientation) => {
        const horizontal = orientation === "h";
        const length = horizontal ? width : height;
        const start = horizontal ? marginLeft : marginTop;
        const end = horizontal ? marginRight : marginBottom;
        return {
          orientation,
          horizontal,
          length,
          start,
          end,
          span: length * zoom,
          ticks: makeTicks(length, start, end, unit, zoom),
        };
      }),
    [width, height, marginLeft, marginRight, marginTop, marginBottom, zoom, unit],
  );

  return (
    <>
      <div className="ruler-corner" />
      {rulers.map((r) => (
        <div key={r.orientation} className={`ruler-wrap ruler-wrap-${r.orientation}`}>
          <svg
            className={`ruler ruler-${r.orientation}`}
            width={r.horizontal ? r.span : RULER_SIZE}
            height={r.horizontal ? RULER_SIZE : r.span}
            aria-hidden="true"
          >
            {/* Shaded margin strips at both ends */}
            <rect
              className="ruler-margin"
              x={0}
              y={0}
              width={r.horizontal ? r.start * zoom : RULER_SIZE}
              height={r.horizontal ? RULER_SIZE : r.start * zoom}
            />
            <rect
              className="ruler-margin"
              x={r.horizontal ? (r.length - r.end) * zoom : 0}
              y={r.horizontal ? 0 : (r.length - r.end) * zoom}
              width={r.horizontal ? r.end * zoom : RULER_SIZE}
              height={r.horizontal ? RULER_SIZE : r.end * zoom}
            />
            {r.ticks.map((tick, i) => (
              <g key={i}>
                {r.horizontal ? (
                  <line x1={tick.pos} x2={tick.pos} y1={RULER_SIZE - TICK_LEN[tick.kind]} y2={RULER_SIZE} />
                ) : (
                  <line y1={tick.pos} y2={tick.pos} x1={RULER_SIZE - TICK_LEN[tick.kind]} x2={RULER_SIZE} />
                )}
                {tick.label !== undefined &&
                  (r.horizontal ? (
                    <text x={tick.pos + 2} y={9}>
                      {tick.label}
                    </text>
                  ) : (
                    <text
                      x={9}
                      y={tick.pos + 2}
                      transform={`rotate(-90 9 ${tick.pos + 2})`}
                      textAnchor="end"
                    >
                      {tick.label}
                    </text>
                  ))}
              </g>
            ))}
          </svg>
        </div>
      ))}
    </>
  );
}
