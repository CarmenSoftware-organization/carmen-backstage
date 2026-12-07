/**
 * View commands used by both the ribbon and the status bar.
 */
import { useCallback } from "react";
import { useDesignerStoreApi } from "../store";
import { useRootQuery } from "../root";

/** Horizontal space the canvas spends on padding, the ruler and band labels. */
const CANVAS_CHROME_X = 200;

/** `fitPageToWidth` sets the zoom so the page width exactly fills the visible canvas. */
export function useViewActions(): { fitPageToWidth: () => void } {
  const api = useDesignerStoreApi();
  const query = useRootQuery();
  const fitPageToWidth = useCallback(() => {
    const container = query<HTMLElement>(".canvas-container");
    const { report, setZoom } = api.getState();
    if (!container || report.pageSettings.width <= 0) return;
    const room = container.clientWidth - CANVAS_CHROME_X;
    setZoom(Math.round((room / report.pageSettings.width) * 100) / 100);
  }, [api, query]);
  return { fitPageToWidth };
}
