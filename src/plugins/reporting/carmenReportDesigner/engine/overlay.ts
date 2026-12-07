/**
 * Overlay / watermark helpers. DOM-free and jsPDF-free: shared by the PDF writer (engine) and the
 * designer canvas so both agree on which image prints and how faint it is.
 */
import type { OverlaySettings, Report } from "../types";
import { normalizeImageSrc } from "./pdf/image";

/** The designer's default overlay opacity, used when the stored value is missing or not a number. */
export const DEFAULT_OVERLAY_OPACITY = 0.3;

/** A finite number clamped to 0..1; missing or NaN falls back to 0.3. */
export function overlayOpacity(o: OverlaySettings | undefined): number {
  const v = o?.opacity;
  if (typeof v !== "number" || !Number.isFinite(v)) return DEFAULT_OVERLAY_OPACITY;
  return Math.min(1, Math.max(0, v));
}

/** The normalised overlay src when the overlay is enabled and has a non-empty src, else null. */
export function activeOverlaySrc(report: Report): string | null {
  const o = report.overlay;
  if (o?.enabled !== true || typeof o.src !== "string" || o.src.trim() === "") return null;
  return normalizeImageSrc(o.src);
}
