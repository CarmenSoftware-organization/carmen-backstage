/** One page of the paginated preview output. */
import type { PageSettings } from "../../../types";
import type { RenderedPage } from "../../../core/types";
import type { OverlaySettings } from "../../../types";
import { OverlayImage } from "./OverlayImage";
import { MarginOverlays } from "./MarginOverlays";
import { PreviewBand } from "./PreviewBand";

export interface PreviewPageProps {
  page: RenderedPage;
  /** Paper of the design page this output page came from. */
  pageSettings: PageSettings;
  zoom: number;
  overlay?: OverlaySettings;
}

export function PreviewPage({ page, pageSettings, zoom, overlay }: PreviewPageProps) {
  const p = pageSettings;
  const contentWidth = p.width - p.marginLeft - p.marginRight;
  const columns = p.columns > 1 ? p.columns : 1;
  const columnWidth = (contentWidth - (p.columnGap || 0) * (columns - 1)) / columns;
  // bands placed by x/y are absolute: keep the content box tall enough for the page
  const positioned = page.bands.some((b) => b.x !== undefined);

  return (
    <div
      className="canvas-page"
      style={{
        width: `${p.width}px`,
        minHeight: `${p.height}px`,
        transform: `scale(${zoom})`,
        transformOrigin: "top left",
      }}
    >
      <MarginOverlays
        marginTop={p.marginTop}
        marginBottom={p.marginBottom}
        marginLeft={p.marginLeft}
        marginRight={p.marginRight}
      />
      <div
        className="canvas-content"
        style={{
          marginLeft: `${p.marginLeft}px`,
          marginRight: `${p.marginRight}px`,
          marginTop: `${p.marginTop}px`,
          marginBottom: `${p.marginBottom}px`,
          width: `${contentWidth}px`,
          ...(positioned ? { height: `${page.totalContentHeight}px` } : null),
        }}
      >
        {page.bands.map((rb, idx) => (
          <PreviewBand key={`${rb.bandId}-${idx}`} renderedBand={rb} contentWidth={contentWidth} columnWidth={columnWidth} />
        ))}
      </div>
      <OverlayImage overlay={overlay} pageSettings={p} />
    </div>
  );
}
