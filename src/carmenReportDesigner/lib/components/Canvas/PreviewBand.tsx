/** One rendered band of the paginated preview output. */
import { useMemo } from "react";
import type { BandType } from "../../../types";
import type { RenderedBand } from "../../../core/types";
import { ElementRenderer } from "../Elements/ElementRenderer";

export interface PreviewBandProps {
  renderedBand: RenderedBand;
  contentWidth: number;
}

const noop = () => {};

export function PreviewBand({ renderedBand, contentWidth }: PreviewBandProps) {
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

  return (
    <div
      className="band-container"
      style={{ height: renderedBand.height, backgroundColor: renderedBand.backgroundColor, width: contentWidth }}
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
