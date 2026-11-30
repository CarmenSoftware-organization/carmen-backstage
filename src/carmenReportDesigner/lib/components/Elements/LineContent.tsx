import type { LineElement } from "../../../types";

const LINE_ENDS: Record<LineElement["direction"], { x1: string; y1: string; x2: string; y2: string }> = {
  horizontal: { x1: "0", y1: "50%", x2: "100%", y2: "50%" },
  vertical: { x1: "50%", y1: "0", x2: "50%", y2: "100%" },
  diagonal: { x1: "0", y1: "0", x2: "100%", y2: "100%" },
};

export function LineContent({ element }: { element: LineElement }) {
  const ends = LINE_ENDS[element.direction];
  const dash = element.style === "dashed" ? "8,4" : element.style === "dotted" ? "2,2" : undefined;
  return (
    <div className="line-element-content">
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        {ends && (
          <line
            x1={ends.x1}
            y1={ends.y1}
            x2={ends.x2}
            y2={ends.y2}
            stroke={element.color}
            strokeWidth={element.lineWidth || 1}
            strokeDasharray={dash}
          />
        )}
      </svg>
    </div>
  );
}
