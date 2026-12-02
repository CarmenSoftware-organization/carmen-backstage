/** One rendered band of the paginated preview output. */
import { useMemo } from "react";
import type { BandType } from "../../../types";
import type { RenderedBand } from "../../../core/types";
import { ElementRenderer } from "../Elements/ElementRenderer";

export interface PreviewBandProps {
  renderedBand: RenderedBand;
  contentWidth: number;
  /** Width of one column; used for bands the engine placed in a column. */
  columnWidth?: number;
}

const noop = () => {};

export function PreviewBand({ renderedBand, contentWidth, columnWidth }: PreviewBandProps) {
  // An element with a printOn list is only drawn on those band types.
  const visible = useMemo(
    () =>
      renderedBand.elements
        .filter(
          (el) =>
            !el.printOn || el.printOn.length === 0 || el.printOn.includes(renderedBand.bandType as BandType),
        )
        .sort((a, b) => a.zOrder - b.zOrder),
    [renderedBand],
  );

  // multi-column output carries x/y offsets inside the content area
  const positioned = renderedBand.x !== undefined && renderedBand.y !== undefined;
  const width = positioned && renderedBand.columnIndex !== undefined && columnWidth ? columnWidth : contentWidth;
  return (
    <div
      className="band-container"
      style={{
        height: renderedBand.height,
        // a band shrunk to 0 must not keep the designer's 20px minimum
        ...(renderedBand.height <= 0 ? { minHeight: 0, border: "none", overflow: "hidden" } : null),
        backgroundColor: renderedBand.backgroundColor,
        width,
        ...(positioned ? { position: "absolute", left: renderedBand.x, top: renderedBand.y } : null),
      }}
      data-band-id={renderedBand.bandId}
      data-band-type={renderedBand.bandType}
    >
      {visible.map((el) => (
        <ElementRenderer
          key={el.id}
          element={el}
          isSelected={false}
          zoom={1}
          previewMode={true}
          dataRow={renderedBand.dataRow}
          renderContext={renderedBand.renderContext}
          onDragStart={noop}
          onResizeStart={noop}
          onSelect={noop}
        />
      ))}
    </div>
  );
}
