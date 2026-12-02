/**
 * BandRenderer: draws one report band and the elements that live in it.
 *
 * A band is a horizontal strip (page header, data row, group footer, ...).
 * In edit mode it also carries a hover tint and a drag handle on its bottom
 * edge for changing its height.
 */
import { memo, useMemo, type MouseEvent } from "react";
import type { Band, ReportElement, RenderContext } from "../../../types";
import { ElementRenderer } from "../Elements/ElementRenderer";
import "../Canvas/Canvas.css";

export interface BandRendererProps {
  band: Band;
  /** Elements of this band, already resolved from the element map. */
  elements: ReportElement[];
  selectedIds: string[];
  zoom: number;
  previewMode: boolean;
  /** Content width (page width minus left/right margins). */
  contentWidth: number;
  /** Page columns; more than one draws dashed guides on data-row bands. */
  columns?: number;
  columnGap?: number;
  dataRow?: Record<string, any>;
  renderContext?: RenderContext;
  onBandMouseDown?: (bandId: string, e: MouseEvent) => void;
  onBandResizeStart?: (bandId: string, e: MouseEvent) => void;
  onElementDragStart?: (elementId: string, e: MouseEvent) => void;
  onResizeStart?: (elementId: string, handle: string, e: MouseEvent) => void;
  onSelectElement?: (id: string, e: MouseEvent) => void;
}

/** Band types whose rows flow in columns; only these show the guides. */
const COLUMN_GUIDE_TYPES = new Set(["data", "detail", "groupHeader", "groupFooter"]);

/** Dashed vertical lines at the edges of every column gap. */
function ColumnGuides({ contentWidth, columns, gap }: { contentWidth: number; columns: number; gap: number }) {
  const colW = (contentWidth - gap * (columns - 1)) / columns;
  const lines: number[] = [];
  for (let c = 1; c < columns; c++) {
    const left = c * colW + (c - 1) * gap;
    lines.push(left, left + gap);
  }
  return (
    <>
      {lines.map((left, i) => (
        <div key={i} className="band-column-guide" style={{ left }} />
      ))}
    </>
  );
}

function BandRendererImpl({
  band,
  elements,
  selectedIds,
  zoom,
  previewMode,
  contentWidth,
  columns = 1,
  columnGap = 0,
  dataRow,
  renderContext,
  onBandMouseDown,
  onBandResizeStart,
  onElementDragStart,
  onResizeStart,
  onSelectElement,
}: BandRendererProps) {
  // Lower zOrder paints first (behind), higher paints last (in front).
  const ordered = useMemo(() => elements.slice().sort((a, b) => a.zOrder - b.zOrder), [elements]);
  const editing = !previewMode;

  return (
    <div
      className="band-container"
      style={{ height: band.height, backgroundColor: band.backgroundColor, width: contentWidth }}
      data-band-id={band.id}
      data-band-type={band.type}
      onMouseDown={(e) => onBandMouseDown?.(band.id, e)}
    >
      {editing && <div className="band-hover-overlay" />}

      {editing && columns > 1 && COLUMN_GUIDE_TYPES.has(band.type) && (
        <ColumnGuides contentWidth={contentWidth} columns={columns} gap={columnGap} />
      )}

      {ordered.map((el) => (
        <ElementRenderer
          key={el.id}
          element={el}
          isSelected={selectedIds.includes(el.id)}
          zoom={zoom}
          previewMode={previewMode}
          dataRow={dataRow}
          renderContext={renderContext}
          onDragStart={(e) => editing && onElementDragStart?.(el.id, e)}
          onResizeStart={(handle, e) => editing && onResizeStart?.(el.id, handle, e)}
          onSelect={(e) => editing && onSelectElement?.(el.id, e)}
        />
      ))}

      {editing && (
        <div
          className="band-resizer-handle"
          onMouseDown={(e) => {
            // The handle must not start a band marquee/creation drag.
            e.stopPropagation();
            e.preventDefault();
            onBandResizeStart?.(band.id, e);
          }}
        />
      )}
    </div>
  );
}

export const BandRenderer = memo(BandRendererImpl);
