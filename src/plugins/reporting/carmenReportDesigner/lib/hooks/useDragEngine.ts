/**
 * useDragEngine: pointer interaction state machine for the design canvas.
 *
 * Modes:
 *  - dragging      move the selected elements, also across bands
 *  - resizing      resize one element from one of its 8 handles
 *  - creating      draw a new element with the active insert tool
 *  - rubber-band   marquee selection inside a band
 *  - band-resizing change a band's height from its bottom edge
 *
 * Interaction state lives in a ref (no re-render per pixel).
 * `touch()` bumps a counter where a render is wanted; mouse moves are
 * coalesced to one store update per animation frame. Snapping uses sibling
 * edges / band bounds first and falls back to the grid.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDesignerStoreApi } from "../store";
import type { DesignerState } from "../../store/designerState";
import {
  snapToGrid,
  computeSnapGuides,
  createElement,
} from "../../utils/elementFactory";

export type DragMode =
  | "idle"
  | "dragging"
  | "resizing"
  | "creating"
  | "rubber-band"
  | "band-resizing";

/** What the handlers need from a press; satisfied by both React's synthetic and the native MouseEvent. */
export interface PressEvent {
  clientX: number;
  clientY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  target: EventTarget | null;
  stopPropagation(): void;
  preventDefault(): void;
}

interface Point {
  x: number;
  y: number;
}

interface Guide {
  type: "vertical" | "horizontal";
  position: number;
}

export interface DragState {
  mode: DragMode;
  startClientX: number;
  startClientY: number;
  // dragging
  dragElementIds: string[];
  elementStartPositions: Record<string, Point>;
  dragBandId: string;
  /** Band the dragged elements currently belong to. */
  currentBandId: string;
  // resizing (band-resizing reuses elementStartBounds.h for the start height)
  resizeElementId: string;
  resizeHandle: string;
  elementStartBounds: { x: number; y: number; w: number; h: number };
  resizeBandId: string;
  // creating
  createBandId: string;
  createStartX: number;
  createStartY: number;
  currentX: number;
  currentY: number;
  // rubber-band
  rubberBandStart: Point | null;
  rubberBandEnd: Point | null;
  rubberBandBandId: string;
  // flags
  moved: boolean;
  historyPushed: boolean;
}

const MIN_SIZE = 20;
const MIN_BAND_HEIGHT = 20;
/** Distance (px) at which edges snap to siblings / band bounds. */
const SNAP_THRESHOLD = 5;
/** Movement (px, unzoomed) before a press turns into a real drag. */
const DRAG_DEAD_ZONE = 2;

const initialState = (): DragState => ({
  mode: "idle",
  startClientX: 0,
  startClientY: 0,
  dragElementIds: [],
  elementStartPositions: {},
  dragBandId: "",
  currentBandId: "",
  resizeElementId: "",
  resizeHandle: "",
  elementStartBounds: { x: 0, y: 0, w: 0, h: 0 },
  resizeBandId: "",
  createBandId: "",
  createStartX: 0,
  createStartY: 0,
  currentX: 0,
  currentY: 0,
  rubberBandStart: null,
  rubberBandEnd: null,
  rubberBandBandId: "",
  moved: false,
  historyPushed: false,
});

type S = DesignerState;

/** Y of a band's top edge inside the content area. */
function bandTop(s: S, bandId: string): number {
  let y = 0;
  for (const b of s.report.bands) {
    if (b.id === bandId) break;
    y += b.height;
  }
  return y;
}

/** Id of the band that holds an element, or "". */
function bandOfElement(s: S, elementId: string): string {
  return s.report.bands.find((b) => b.elements.includes(elementId))?.id ?? "";
}

function contentWidthOf(s: S): number {
  const { width, marginLeft, marginRight } = s.report.pageSettings;
  return width - marginLeft - marginRight;
}

/** Bounds elements are snapped against: content width x band height. */
function snapBoundsFor(s: S, bandId: string) {
  const band = s.report.bands.find((b) => b.id === bandId);
  return band ? { width: contentWidthOf(s), height: band.height } : undefined;
}

/** Elements of a band other than `excludeIds` (snap candidates). */
function siblingsOf(s: S, bandId: string, excludeIds: string[]) {
  const band = s.report.bands.find((b) => b.id === bandId);
  if (!band) return [];
  return band.elements
    .filter((id) => !excludeIds.includes(id))
    .map((id) => s.report.elements[id])
    .filter(Boolean);
}

export function useDragEngine() {
  const api = useDesignerStoreApi();
  // Interaction state: a ref, never captured by the document listeners (they read stateRef.current).
  const stateRef = useRef<DragState>(initialState());
  const frameRef = useRef(0);
  const [tick, setTick] = useState(0);
  const touch = useCallback(() => setTick((n) => n + 1), []);
  /** The scroll container (set by Canvas); scopes DOM lookups so several designers can coexist. */
  const containerRef = useRef<HTMLDivElement | null>(null);

  const queryIn = useCallback((selector: string): HTMLElement | null => {
    const root: ParentNode = containerRef.current ?? document;
    return root.querySelector(selector) as HTMLElement | null;
  }, []);

  /**
   * Convert screen coordinates to unzoomed content coordinates; with a band
   * element the Y becomes relative to that band.
   */
  const clientToCanvas = useCallback(
    (s: S, clientX: number, clientY: number, bandEl?: HTMLElement | null): Point => {
      const content = queryIn(".canvas-content");
      if (!content) return { x: clientX, y: clientY };
      const rect = content.getBoundingClientRect();
      const x = (clientX - rect.left) / s.zoom;
      const y = (clientY - rect.top) / s.zoom;
      const id = bandEl?.getAttribute("data-band-id");
      return id ? { x, y: y - bandTop(s, id) } : { x, y };
    },
    [queryIn],
  );

  // ── Start handlers ────────────────────────────────────────────

  /** Press on an element: select it and prepare a move of the selection. */
  const handleElementDragStart = useCallback(
    (elementId: string, e: PressEvent) => {
      e.stopPropagation();
      const s = api.getState();
      if (s.previewMode) return;
      const el = s.report.elements[elementId];
      if (!el || el.locked) return;

      const additive = e.ctrlKey || e.metaKey;
      const wasSelected = s.selectedElementIds.includes(elementId);
      if (!wasSelected) s.selectElement(elementId, additive);

      // selectElement replaced the store state, so re-read the live selection (Vue read the live store).
      // `wasSelected` deliberately stays from the pre-click snapshot.
      const ids = additive || wasSelected ? api.getState().selectedElementIds : [elementId];

      const starts: Record<string, Point> = {};
      for (const id of ids) {
        const item = s.report.elements[id];
        if (item) starts[id] = { x: item.x, y: item.y };
      }

      const bandId = bandOfElement(s, elementId);
      if (bandId) s.setActiveBandId(bandId);

      stateRef.current = {
        ...stateRef.current,
        mode: "dragging",
        startClientX: e.clientX,
        startClientY: e.clientY,
        dragElementIds: ids,
        elementStartPositions: starts,
        dragBandId: bandId,
        currentBandId: bandId,
        moved: false,
        historyPushed: false,
      };
      s.setIsDragging(true);
      touch();
    },
    [api, touch],
  );

  /** Press on one of the 8 handles (n, ne, e, se, s, sw, w, nw). */
  const handleResizeStart = useCallback(
    (elementId: string, handle: string, e: PressEvent) => {
      e.stopPropagation();
      e.preventDefault();
      const s = api.getState();
      if (s.previewMode) return;
      const el = s.report.elements[elementId];
      if (!el) return;

      if (!stateRef.current.historyPushed) {
        s.pushHistory();
        stateRef.current.historyPushed = true;
      }

      const bandId = bandOfElement(s, elementId);
      if (bandId) s.setActiveBandId(bandId);

      stateRef.current = {
        ...stateRef.current,
        mode: "resizing",
        startClientX: e.clientX,
        startClientY: e.clientY,
        resizeElementId: elementId,
        resizeHandle: handle,
        elementStartBounds: { x: el.x, y: el.y, w: el.width, h: el.height },
        resizeBandId: bandId,
        moved: false,
        historyPushed: true,
      };
      s.setIsResizing(true);
      touch();
    },
    [api, touch],
  );

  /** Press on a band's bottom handle. */
  const handleBandResizeStart = useCallback(
    (bandId: string, e: PressEvent) => {
      const s = api.getState();
      const band = s.report.bands.find((b) => b.id === bandId);
      if (!band) return;

      s.pushHistory();
      stateRef.current = {
        ...stateRef.current,
        mode: "band-resizing",
        startClientX: e.clientX,
        startClientY: e.clientY,
        resizeBandId: bandId,
        elementStartBounds: { x: 0, y: 0, w: 0, h: band.height },
        moved: false,
        historyPushed: true,
      };
      s.setIsResizing(true);
      touch();
      e.stopPropagation();
      e.preventDefault();
    },
    [api, touch],
  );

  /**
   * Press on a band's surface: with an insert tool this starts drawing a new
   * element, with the select tool it starts a marquee.
   */
  const handleBandMouseDown = useCallback(
    (bandId: string, e: PressEvent) => {
      const s = api.getState();
      s.setActiveBandId(bandId);

      const tool = s.activeTool;
      if (tool === "pan") return;

      // closest() instead of currentTarget: the latter may be stale by now.
      const bandEl = (e.target as HTMLElement).closest("[data-band-id]") as HTMLElement | null;
      const pos = bandEl ? clientToCanvas(s, e.clientX, e.clientY, bandEl) : { x: 0, y: 0 };

      if (tool !== "select") {
        stateRef.current = {
          ...stateRef.current,
          mode: "creating",
          startClientX: e.clientX,
          startClientY: e.clientY,
          createBandId: bandId,
          createStartX: pos.x,
          createStartY: pos.y,
          currentX: pos.x,
          currentY: pos.y,
          moved: false,
          historyPushed: false,
        };
        touch();
        e.stopPropagation();
        return;
      }

      stateRef.current = {
        ...stateRef.current,
        mode: "rubber-band",
        startClientX: e.clientX,
        startClientY: e.clientY,
        rubberBandStart: pos,
        rubberBandEnd: pos,
        rubberBandBandId: bandId,
        moved: false,
        historyPushed: false,
      };
      touch();
    },
    [api, touch, clientToCanvas],
  );

  // ── Document-level move / up ──────────────────────────────────
  // Attached once; every read goes through api.getState() / stateRef.current at event time.

  useEffect(() => {
    /** Move selected elements; switch band when the pointer crosses one. */
    const applyDrag = (e: MouseEvent, st: DragState) => {
      const s = api.getState();
      const { zoom, snapEnabled, gridSize } = s;
      const dx = (e.clientX - st.startClientX) / zoom;
      const dy = (e.clientY - st.startClientY) / zoom;

      if (!st.moved && (Math.abs(dx) > DRAG_DEAD_ZONE || Math.abs(dy) > DRAG_DEAD_ZONE)) {
        st.moved = true;
        if (!st.historyPushed) {
          s.pushHistory();
          st.historyPushed = true;
        }
      }
      if (!st.moved) return;

      const refId = st.dragElementIds[0];
      const refStart = st.elementStartPositions[refId];
      const refEl = s.report.elements[refId];
      if (!refStart || !refEl) return;

      let refX = refStart.x + dx;
      let refY = refStart.y + dy;

      // Pointer over another band -> hand the elements over to it.
      const content = queryIn(".canvas-content");
      if (content) {
        const pointerY = (e.clientY - content.getBoundingClientRect().top) / zoom;
        let top = 0;
        for (const band of s.report.bands) {
          const bottom = top + band.height;
          if (pointerY >= top && pointerY < bottom) {
            if (band.id !== st.currentBandId) {
              s.moveElementsToBand(st.dragElementIds, band.id);
              st.currentBandId = band.id;
              s.setActiveBandId(band.id);
            }
            break;
          }
          top = bottom;
        }
      }

      // The band hand-over above changed the store; re-read it for the rest.
      const cur = api.getState();

      let guides: Guide[] = [];
      if (snapEnabled) {
        const result = computeSnapGuides(
          { x: refX, y: refY, width: refEl.width, height: refEl.height },
          siblingsOf(cur, st.currentBandId, st.dragElementIds),
          SNAP_THRESHOLD,
          snapBoundsFor(cur, st.currentBandId),
        );
        refX = result.x;
        refY = result.y;
        guides = result.guides;
        if (guides.length === 0) {
          refX = snapToGrid(refX, gridSize);
          refY = snapToGrid(refY, gridSize);
        }
      }

      // Everybody moves by the same (snapped) offset as the reference element.
      const offX = refX - refStart.x;
      const offY = refY - refStart.y;
      const band = cur.report.bands.find((b) => b.id === st.currentBandId);
      const maxRight = contentWidthOf(cur);

      for (const id of st.dragElementIds) {
        const start = st.elementStartPositions[id];
        if (!start) continue;
        // moveElement replaces the store state each call, so read through getState().
        const el = api.getState().report.elements[id];
        const nx = Math.max(0, Math.min(start.x + offX, maxRight - (el?.width || 100)));
        let ny = start.y + offY;
        if (band) ny = Math.max(0, Math.min(ny, band.height - (el?.height || 30)));
        api.getState().moveElement(id, nx, ny);
      }
      api.getState().setSnapGuides(guides);
    };

    /** Compute new bounds for the element being resized. */
    const applyResize = (e: MouseEvent, st: DragState) => {
      const s = api.getState();
      const { zoom, snapEnabled, gridSize } = s;
      const dx = (e.clientX - st.startClientX) / zoom;
      const dy = (e.clientY - st.startClientY) / zoom;
      const b = st.elementStartBounds;
      const handle = st.resizeHandle;
      const east = handle.includes("e");
      const west = handle.includes("w");
      const north = handle.includes("n");
      const south = handle.includes("s");

      let x = b.x;
      let y = b.y;
      let w = b.w;
      let h = b.h;

      if (east) w = Math.max(MIN_SIZE, b.w + dx);
      if (west) {
        w = Math.max(MIN_SIZE, b.w - dx);
        x = b.x + (b.w - w);
      }
      if (south) h = Math.max(MIN_SIZE, b.h + dy);
      if (north) {
        h = Math.max(MIN_SIZE, b.h - dy);
        y = b.y + (b.h - h);
      }

      let guides: Guide[] = [];
      if (snapEnabled) {
        const result = computeSnapGuides(
          { x, y, width: w, height: h },
          siblingsOf(s, st.resizeBandId, [st.resizeElementId]),
          SNAP_THRESHOLD,
          snapBoundsFor(s, st.resizeBandId),
        );
        // Only the dragged edges may move: west/north keep the far edge fixed.
        if (result.x !== x && west) {
          x = result.x;
          w = b.x + b.w - x;
        }
        if (result.y !== y && north) {
          y = result.y;
          h = b.y + b.h - y;
        }
        guides = result.guides;

        if (!guides.some((g) => g.type === "vertical")) w = snapToGrid(w, gridSize);
        if (!guides.some((g) => g.type === "horizontal")) h = snapToGrid(h, gridSize);
        if (w < MIN_SIZE) w = MIN_SIZE;
        if (h < MIN_SIZE) h = MIN_SIZE;
      }

      // Keep inside the content width and the band's height.
      const maxW = contentWidthOf(s);
      const band = s.report.bands.find((bd) => bd.id === st.resizeBandId);
      const maxH = band ? band.height : 1000;

      if (x < 0) {
        w = Math.max(MIN_SIZE, w + x);
        x = 0;
      }
      if (x + w > maxW) {
        if (east) {
          w = Math.max(MIN_SIZE, maxW - x);
        } else if (west) {
          x = maxW - w;
          if (x < 0) {
            x = 0;
            w = maxW;
          }
        }
      }

      if (y < 0) {
        h = Math.max(MIN_SIZE, h + y);
        y = 0;
      }
      if (y + h > maxH) {
        if (south) {
          h = Math.max(MIN_SIZE, maxH - y);
        } else if (north) {
          y = maxH - h;
          if (y < 0) {
            y = 0;
            h = maxH;
          }
        }
      }

      s.moveElement(st.resizeElementId, x, y);
      s.resizeElement(st.resizeElementId, w, h);
      s.setSnapGuides(guides);
    };

    const onFrame = (e: MouseEvent) => {
      frameRef.current = 0;
      const st = stateRef.current;
      if (st.mode === "idle") return; // released before the frame fired
      const s = api.getState();

      switch (st.mode) {
        case "dragging":
          applyDrag(e, st);
          break;
        case "resizing":
          applyResize(e, st);
          break;
        case "creating": {
          const bandEl = queryIn(`[data-band-id="${st.createBandId}"]`);
          if (bandEl) {
            const pos = clientToCanvas(s, e.clientX, e.clientY, bandEl);
            st.currentX = pos.x;
            st.currentY = pos.y;
            s.setDragOffset({ x: pos.x, y: pos.y });
          }
          break;
        }
        case "rubber-band": {
          const bandEl = queryIn(`[data-band-id="${st.rubberBandBandId}"]`);
          if (bandEl) {
            const pos = clientToCanvas(s, e.clientX, e.clientY, bandEl);
            st.rubberBandEnd = pos;
            st.moved = true;
            s.setDragOffset({ x: pos.x, y: pos.y });
          }
          break;
        }
        case "band-resizing": {
          let next = st.elementStartBounds.h + (e.clientY - st.startClientY) / s.zoom;
          if (s.snapEnabled) next = Math.round(next / s.gridSize) * s.gridSize;
          s.updateBand(st.resizeBandId, {
            height: Math.max(MIN_BAND_HEIGHT, next),
          });
          break;
        }
      }
      touch();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (stateRef.current.mode === "idle") return;
      if (frameRef.current) return; // one update per frame
      frameRef.current = requestAnimationFrame(() => onFrame(e));
    };

    const onMouseUp = () => {
      const s = stateRef.current;
      if (s.mode === "idle") return;
      // A frame still pending would run against the finished interaction.
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
      }
      const st = api.getState();

      if (s.mode === "dragging" && s.moved) {
        // Final clamp into the target band, then let bands re-fit their height.
        const band = st.report.bands.find((b) => b.id === s.currentBandId);
        if (band) {
          for (const id of s.dragElementIds) {
            const el = api.getState().report.elements[id];
            if (!el) continue;
            const maxY = band.height - el.height;
            if (el.y > maxY || el.y < 0) {
              api.getState().moveElement(id, el.x, Math.max(0, Math.min(el.y, maxY)));
            }
          }
        }
        api.getState().recalcBandHeights();
      }

      if (s.mode === "creating") {
        const tool = st.activeTool as any;
        if (s.moved) {
          let x = Math.min(s.createStartX, s.currentX);
          let y = Math.min(s.createStartY, s.currentY);
          let w = Math.abs(s.currentX - s.createStartX);
          let h = Math.abs(s.currentY - s.createStartY);
          if (st.snapEnabled) {
            x = snapToGrid(x, st.gridSize);
            y = snapToGrid(y, st.gridSize);
            w = snapToGrid(w, st.gridSize);
            h = snapToGrid(h, st.gridSize);
          }
          // A tiny drag falls back to the default size.
          if (w < 10) w = 150;
          if (h < 10) h = 30;
          const el = createElement(tool, x, y) as any;
          el.width = w;
          el.height = h;
          st.addElement(el, s.createBandId);
        } else {
          st.addElement(createElement(tool, s.createStartX, s.createStartY), s.createBandId);
        }
        st.setActiveTool("select");
      }

      if (s.mode === "rubber-band") {
        if (s.moved && s.rubberBandStart && s.rubberBandEnd) {
          st.selectElementsInRect(
            s.rubberBandStart.x,
            s.rubberBandStart.y,
            s.rubberBandEnd.x,
            s.rubberBandEnd.y,
            s.rubberBandBandId,
          );
        } else if (!s.moved) {
          st.clearSelection();
        }
      }

      const after = api.getState();
      after.setIsDragging(false);
      after.setIsResizing(false);
      after.setSnapGuides([]);

      stateRef.current = {
        ...stateRef.current,
        mode: "idle",
        moved: false,
        historyPushed: false,
        rubberBandStart: null,
        rubberBandEnd: null,
      };
      touch();
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
      }
    };
  }, [api, queryIn, clientToCanvas, touch]);

  // Canvas reads the interaction state through `dragState.current`; the getter is bound to `tick`
  // so a render triggered by touch() always sees the latest object.
  const dragState = useMemo(
    () => ({
      get current(): DragState {
        void tick;
        return stateRef.current;
      },
    }),
     
    [tick],
  );

  return {
    containerRef,
    handleElementDragStart,
    handleResizeStart,
    handleBandMouseDown,
    handleBandResizeStart,
    dragState,
  };
}
