/**
 * Canvas: the central editing surface.
 *
 * Edit mode shows the template as a paper page with margins, grid, rulers,
 * coloured band labels, selectable/draggable elements, marquee + creation
 * previews and snap guides. Preview mode shows the paginated output produced
 * by the report engine (src/carmenReportDesigner/engine; async when API/database/host sources
 * are involved).
 */
import { toast } from "sonner";
import { devLog } from "../../../utils/devLog";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT, useLocale } from "../../i18n";
import { useHost } from "../../host";
import { useDragEngine } from "../../hooks/useDragEngine";
import { createElement } from "../../../utils/elementFactory";
import { paginate, markLive, releaseSession } from "../../../core/reportCore";
import type { RenderedReport } from "../../../core/types";
import { BandRenderer } from "./BandRenderer";
import { Rulers } from "./Rulers";
import { OverlayImage } from "./OverlayImage";
import { MarginOverlays } from "./MarginOverlays";
import { PreviewPage } from "./PreviewPage";
import { ContextMenu } from "../ContextMenu/ContextMenu";
import { CanvasTextEditor } from "./CanvasTextEditor";
import type { ContextMenuState } from "../ContextMenu/types";
import "../Canvas/Canvas.css";

/** Sum of the heights of all bands that sit above `bandId`. */
function offsetAboveBand(bands: { id: string; height: number }[], bandId: string | null | undefined): number {
  let total = 0;
  for (const b of bands) {
    if (b.id === bandId) break;
    total += b.height;
  }
  return total;
}

const viewportStyle = { position: "relative", display: "inline-block" } as const;

export function Canvas() {
  const t = useT();
  const locale = useLocale();
  const api = useDesignerStoreApi();

  // One selector per field: primitives, or references the store replaces immutably.
  const report = useDesignerStore((s) => s.report);
  const previewMode = useDesignerStore((s) => s.previewMode);
  const zoom = useDesignerStore((s) => s.zoom);
  const showGrid = useDesignerStore((s) => s.showGrid);
  const gridSize = useDesignerStore((s) => s.gridSize);
  const rulerUnit = useDesignerStore((s) => s.rulerUnit);
  const activeBandId = useDesignerStore((s) => s.activeBandId);
  const selectedElementIds = useDesignerStore((s) => s.selectedElementIds);
  const snapGuides = useDesignerStore(useShallow((s) => s.snapGuides));

  const bandLabels = t.bands as Record<string, string>;

  const {
    containerRef,
    handleElementDragStart,
    handleResizeStart,
    handleBandMouseDown,
    handleBandResizeStart,
    dragState,
  } = useDragEngine();

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [renderedReport, setRenderedReport] = useState<RenderedReport | null>(null);
  const [renderStage, setRenderStage] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const pageSettings = report.pageSettings;
  const contentWidth = pageSettings.width - pageSettings.marginLeft - pageSettings.marginRight;

  // ── Preview rendering ────────────────────────────────────────
  // The result of the current run is kept in a ref too, so cleanup can release it
  // without a stale closure. The locale is part of the input (labels the PDF stage draws).
  const liveRef = useRef<RenderedReport | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const { resolveHostData, previewParameters, loadSubreport } = useHost();
  const hostRef = useRef(resolveHostData);
  hostRef.current = resolveHostData;
  const subreportRef = useRef(loadSubreport);
  subreportRef.current = loadSubreport;
  // Read through a ref so a new parameters object alone does not re-run the preview effect.
  const paramsRef = useRef(previewParameters);
  paramsRef.current = previewParameters;

  useEffect(() => {
    const release = () => {
      if (liveRef.current) releaseSession(liveRef.current);
      liveRef.current = null;
    };
    if (!previewMode) {
      setRenderStage("");
      release();
      setRenderedReport(null);
      return;
    }

    let cancelled = false; // a newer run (edit while loading) or unmount supersedes this one
    // The engine paginates; API / database / host rows are fetched first.
    const needsAsync = report.dataSources.some(
      (ds) => ds.type === "api" || ds.type === "database" || ds.type === "host",
    );
    setRenderStage(needsAsync ? "resolving" : "rendering");
    paginate(report, { hostData: (k) => hostRef.current(k), locale, parameters: paramsRef.current, loadSubreport: subreportRef.current && ((id) => subreportRef.current!(id)) })
      .then((result) => {
        if (cancelled) {
          releaseSession(result);
          return;
        }
        release();
        liveRef.current = result;
        setRenderedReport(result);
        markLive(result);
        setRenderStage("");
      })
      .catch((err) => {
        if (cancelled) return;
        devLog("Preview render error:", err);
        release();
        setRenderedReport(null);
        setRenderStage("");
        toast.error(tRef.current.canvas.previewFailed, { description: err instanceof Error ? err.message : String(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [previewMode, report, locale]);

  // The page navigator reads the page count from the store.
  const pageCount = previewMode && renderedReport ? renderedReport.pages.length : 0;
  useEffect(() => {
    api.getState().setPreviewPageCount(pageCount);
    return () => api.getState().setPreviewPageCount(0);
  }, [api, pageCount]);

  // Release the last session when the canvas goes away.
  useEffect(
    () => () => {
      if (liveRef.current) releaseSession(liveRef.current);
      liveRef.current = null;
    },
    [],
  );

  // ── Ctrl / Cmd + wheel zoom ──────────────────────────────────
  // Native non-passive listener so preventDefault() can stop the browser zoom.
  useEffect(() => {
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const s = api.getState();
      s.setZoom(s.zoom + (e.deltaY > 0 ? -0.1 : 0.1));
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, [container, api]);

  /** The container div (either layout); shared with the drag engine. */
  const setContainerRef = useCallback(
    (node: HTMLDivElement | null) => {
      containerRef.current = node;
      setContainer(node);
    },
    [containerRef],
  );

  // ── Dropping a data field from the side panel onto a band ────
  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      const field = e.dataTransfer?.getData("text/plain");
      if (!field) return;

      // A drop on an image element binds it (`[BU.Logo]`) instead of creating a text element.
      const elNode = (e.target as HTMLElement).closest("[data-element-id]") as HTMLElement | null;
      const dropped = elNode ? api.getState().report.elements[elNode.getAttribute("data-element-id")!] : undefined;
      if (dropped?.type === "image") {
        api.getState().updateElement(dropped.id, { dataField: field } as any);
        return;
      }

      const bandNode = (e.target as HTMLElement).closest("[data-band-id]") as HTMLElement | null;
      if (!bandNode) return;
      const bandId = bandNode.getAttribute("data-band-id")!;
      const box = bandNode.getBoundingClientRect();
      const s = api.getState();

      const el = createElement("text", (e.clientX - box.left) / s.zoom, (e.clientY - box.top) / s.zoom) as any;
      el.content = field;
      s.addElement(el, bandId);
    },
    [api],
  );

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  }, []);

  // ── Right-click: element menu, band menu, or canvas menu ─────
  const handleContextMenu = useCallback(
    (e: MouseEvent) => {
      e.preventDefault();
      const s = api.getState();
      if (s.previewMode) return;

      const target = e.target as HTMLElement;
      const elNode = target.closest("[data-element-id]") as HTMLElement | null;
      if (elNode) {
        setContextMenu({
          x: e.clientX,
          y: e.clientY,
          type: "element",
          elementId: elNode.getAttribute("data-element-id")!,
        });
        return;
      }

      const bandNode = target.closest("[data-band-id]") as HTMLElement | null;
      if (bandNode) {
        const bandId = bandNode.getAttribute("data-band-id")!;
        setContextMenu({
          x: e.clientX,
          y: e.clientY,
          type: "band",
          bandId,
          bandType: s.report.bands.find((b) => b.id === bandId)?.type,
        });
        return;
      }

      setContextMenu({ x: e.clientX, y: e.clientY, type: "canvas" });
    },
    [api],
  );

  const onContainerMouseDown = useCallback(
    (e: MouseEvent) => {
      // A press on the bare desk (not on the page) drops the selection.
      if (e.target === e.currentTarget) api.getState().clearSelection();
    },
    [api],
  );

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const onSelectElement = useCallback(
    (id: string, e: MouseEvent) => api.getState().selectElement(id, e.ctrlKey || e.metaKey),
    [api],
  );

  // ── Interaction overlays (the drag state is read through dragState.current) ──
  const drag = dragState.current;
  const bands = report.bands;

  let rubberRect: Record<string, number> | null = null;
  if (drag.mode === "rubber-band" && drag.rubberBandStart && drag.rubberBandEnd) {
    const offset = offsetAboveBand(bands, drag.rubberBandBandId);
    rubberRect = {
      left: Math.min(drag.rubberBandStart.x, drag.rubberBandEnd.x),
      top: Math.min(drag.rubberBandStart.y, drag.rubberBandEnd.y) + offset,
      width: Math.abs(drag.rubberBandEnd.x - drag.rubberBandStart.x),
      height: Math.abs(drag.rubberBandEnd.y - drag.rubberBandStart.y),
    };
  }

  let createRect: Record<string, number> | null = null;
  if (drag.mode === "creating" && drag.moved) {
    const offset = offsetAboveBand(bands, drag.createBandId);
    createRect = {
      left: Math.min(drag.createStartX, drag.currentX),
      top: Math.min(drag.createStartY, drag.currentY) + offset,
      width: Math.abs(drag.currentX - drag.createStartX),
      height: Math.abs(drag.currentY - drag.createStartY),
    };
  }

  const guideOffset = snapGuides.length > 0 ? offsetAboveBand(bands, activeBandId) : 0;

  // Elements resolved per band; recomputed only when the report changes.
  const bandElementLists = useMemo(
    () => bands.map((band) => band.elements.map((id) => report.elements[id]).filter(Boolean)),
    [bands, report.elements],
  );

  // ── Preview layout ──
  if (previewMode && renderedReport) {
    return (
      <div ref={setContainerRef} className="canvas-container preview-mode">
        {renderStage && (
          <div className="render-progress-overlay">
            <span>{renderStage === "resolving" ? t.canvas.loadingData : t.canvas.rendering}</span>
          </div>
        )}
        <div className="canvas-viewport" style={viewportStyle}>
          {renderedReport.pages.map((page, i) => (
            <div key={i} data-page-index={i} style={{ marginBottom: 20 }}>
              <PreviewPage page={page} pageSettings={page.pageSettings ?? report.pageSettings} zoom={zoom} overlay={report.overlay} />
              {renderedReport.pages.length > 1 && (
                <div className="page-number-label">
                  {t.canvas.pageOf(page.pageNumber, renderedReport.totalPages)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Edit layout ──
  return (
    <div
      ref={setContainerRef}
      className={previewMode ? "canvas-container preview-mode" : "canvas-container"}
      onMouseDown={onContainerMouseDown}
      onContextMenu={handleContextMenu}
    >
      <div className="canvas-viewport" style={viewportStyle}>
        {!previewMode && (
          <Rulers
            width={pageSettings.width}
            height={pageSettings.height}
            marginLeft={pageSettings.marginLeft}
            marginRight={pageSettings.marginRight}
            marginTop={pageSettings.marginTop}
            marginBottom={pageSettings.marginBottom}
            zoom={zoom}
            unit={rulerUnit}
          />
        )}

        {/* Band side labels live outside the zoom transform so text stays crisp. */}
        {!previewMode && (
          <div className="band-labels-layer">
            {bands.map((band) => (
              <div
                key={band.id}
                className="band-label-fixed"
                style={{
                  top: `${(offsetAboveBand(bands, band.id) + pageSettings.marginTop) * zoom}px`,
                  height: `${band.height * zoom}px`,
                }}
              >
                <span className="band-type-tag" data-band-type={band.type}>
                  {bandLabels[band.type] || band.type}
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          className="canvas-page"
          style={{
            width: `${pageSettings.width}px`,
            minHeight: `${pageSettings.height}px`,
            transform: `scale(${zoom})`,
            transformOrigin: "top left",
          }}
        >
          <MarginOverlays
            marginTop={pageSettings.marginTop}
            marginBottom={pageSettings.marginBottom}
            marginLeft={pageSettings.marginLeft}
            marginRight={pageSettings.marginRight}
          />

          {showGrid && !previewMode && (
            <div
              className="canvas-grid"
              style={{
                left: `${pageSettings.marginLeft}px`,
                top: `${pageSettings.marginTop}px`,
                width: `${contentWidth}px`,
                height: `${pageSettings.height - pageSettings.marginTop - pageSettings.marginBottom}px`,
                backgroundSize: `${gridSize}px ${gridSize}px`,
              }}
            />
          )}

          <div
            className="canvas-content"
            style={{
              marginLeft: `${pageSettings.marginLeft}px`,
              marginRight: `${pageSettings.marginRight}px`,
              marginTop: `${pageSettings.marginTop}px`,
              marginBottom: `${pageSettings.marginBottom}px`,
              width: `${contentWidth}px`,
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
          >
            {bands.map((band, i) => (
              <BandRenderer
                key={band.id}
                band={band}
                elements={bandElementLists[i]}
                selectedIds={selectedElementIds}
                zoom={zoom}
                previewMode={previewMode}
                contentWidth={contentWidth}
                columns={pageSettings.columns}
                columnGap={pageSettings.columnGap}
                onBandMouseDown={handleBandMouseDown}
                onBandResizeStart={handleBandResizeStart}
                onElementDragStart={handleElementDragStart}
                onResizeStart={handleResizeStart}
                onSelectElement={onSelectElement}
              />
            ))}

            {/* Marquee selection rectangle */}
            {rubberRect && <div className="rubber-band-rect" style={rubberRect} />}

            {/* Outline of the element being drawn with a creation tool */}
            {createRect && <div className="create-preview" style={createRect} />}

            {/* Alignment guides (horizontal ones are band-relative) */}
            {snapGuides.map((guide, i) => (
              <div
                key={i}
                className={`snap-guide ${guide.type}`}
                style={guide.type === "vertical" ? { left: guide.position } : { top: guide.position + guideOffset }}
              />
            ))}
          </div>
          <OverlayImage overlay={report.overlay} pageSettings={pageSettings} />
        </div>
      </div>

      {contextMenu && <ContextMenu menu={contextMenu} onClose={closeContextMenu} />}
      <CanvasTextEditor />
    </div>
  );
}
