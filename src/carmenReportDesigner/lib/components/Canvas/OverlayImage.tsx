/** Watermark / overlay image drawn over the content box of a design or preview page. */
import type { OverlaySettings, PageSettings } from "../../../types";
import { activeOverlaySrc, overlayOpacity } from "../../../engine/overlay";

export interface OverlayImageProps {
  overlay: OverlaySettings | undefined;
  pageSettings: PageSettings;
}

export function OverlayImage({ overlay, pageSettings: p }: OverlayImageProps) {
  if (!overlay || overlay.printOnly === true) return null;
  const src = activeOverlaySrc({ overlay } as Parameters<typeof activeOverlaySrc>[0]);
  if (!src) return null;
  return (
    <img
      className="overlay-image"
      src={src}
      alt=""
      draggable={false}
      style={{
        left: `${p.marginLeft}px`,
        top: `${p.marginTop}px`,
        width: `${p.width - p.marginLeft - p.marginRight}px`,
        height: `${p.height - p.marginTop - p.marginBottom}px`,
        opacity: overlayOpacity(overlay),
      }}
    />
  );
}
