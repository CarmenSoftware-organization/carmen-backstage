/**
 * Framework-neutral state creator of the Carmen Report Designer: `createState(set, get)`
 * returns the initial state plus every action, with zustand-style `set` / `get`.
 * It is wrapped by Pinia in `designerStore.ts` and by zustand in `src/lib/store.tsx`.
 *
 * Holds the report document (bands, elements, pages, page settings, data
 * sources) plus UI state: selection, zoom, snapping, undo/redo history,
 * clipboard, drag/resize flags, preview mode. Every mutation goes through
 * here.
 *
 * State is replaced, never mutated, so wrappers can treat each field as an
 * immutable value. Consumers must change state only through actions and never
 * assign into `report.*` directly.
 */

import { getT } from "../i18n/locale";
import type {
  Report,
  Band,
  ReportElement,
  BandType,
  ElementType,
  PageSettings,
  DataSource,
  SnapGuide,
  ReportPage,
  OverlaySettings,
  ReviewNote,
  ReviewNotesSource,
} from "../types";
import { reviewNoteKey } from "../utils/reviewNotes";
import { activePageIdOf, listPages, syncPages } from "../utils/reportPages";
import { normalizeTextFields } from "../utils/normalizeTextFields";
import { canonicalizeFontsIn, migrateFontFamilies } from "../engine/fontFamilies";

/** Last overlay edit, for coalescing continuous edits (src typing, opacity drag) into one history entry. */
let lastOverlayEdit = { key: "", at: 0 };
/**
 * Last arrow-key nudge: a burst on the same selection is one undo step. `index` is the history
 * index right after that nudge, so any other history write in between (undo, a property edit)
 * starts a new step instead of merging into it.
 */
let lastNudge = { key: "", at: 0, index: -2 };

// ─── Defaults ─────────────────────────────────────────────────────────────
// A4 portrait at 96 DPI (794x1123 px, i.e. 21.01 x 29.71 cm) with 40 px (1.06 cm) margins.

const DEFAULT_PAGE_SETTINGS: PageSettings = {
  width: 794,
  height: 1123,
  orientation: "portrait",
  marginTop: 40,
  marginBottom: 40,
  marginLeft: 40,
  marginRight: 40,
  columns: 1,
  columnGap: 0,
};

/** Classic band order, top to bottom. Also used to place newly added bands. */
const BAND_ORDER: BandType[] = [
  "title",
  "pageHeader",
  "reportHeader",
  "groupHeader",
  "data",
  "detail",
  "groupFooter",
  "reportFooter",
  "pageFooter",
];

const makeBand = (type: BandType, height: number, extra: Partial<Band> = {}): Band => ({
  id: crypto.randomUUID(),
  type,
  height,
  backgroundColor: "#ffffff",
  visible: true,
  elements: [],
  ...extra,
});

const DEFAULT_BANDS: Band[] = [
  makeBand("title", 60),
  makeBand("pageHeader", 40, { repeatOnEveryPage: true }),
  makeBand("reportHeader", 50),
  makeBand("groupHeader", 40, { groupExpression: "" }),
  makeBand("data", 100),
  makeBand("groupFooter", 40),
  makeBand("reportFooter", 50),
  makeBand("pageFooter", 40),
];

/** A brand-new empty report. */
export function createDefaultReport(): Report {
  return {
    id: crypto.randomUUID(),
    name: getT().defaults.untitledReport,
    version: "1.0.0",
    pageSettings: { ...DEFAULT_PAGE_SETTINGS },
    bands: DEFAULT_BANDS.map((b) => ({ ...b })),
    elements: {},
    dataSources: [],
    parameters: [],
    styles: [],
    variables: {},
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────

/** structuredClone where available, JSON round-trip otherwise. */
const deepClone =
  typeof structuredClone !== "undefined"
    ? <T>(val: T): T => structuredClone(val)
    : <T>(val: T): T => JSON.parse(JSON.stringify(val));

/** Undo/redo snapshot of the editable parts of a report. */
interface HistoryEntry {
  elements: Record<string, ReportElement>;
  bands: Band[];
  // Paper and pages are included: page edits/switches change which bands are live.
  pageSettings: PageSettings;
  pages?: ReportPage[];
  activePageId?: string;
  // Overlay/watermark; undefined must restore as undefined.
  overlay?: Report["overlay"];
  // Converter notes and their reviewed keys (dismiss / attach are undoable).
  reviewNotes?: Report["reviewNotes"];
  reviewNotesSource?: Report["reviewNotesSource"];
}

const snapshot = (report: Report): HistoryEntry => ({
  elements: deepClone(report.elements),
  bands: deepClone(report.bands),
  pageSettings: deepClone(report.pageSettings),
  pages: report.pages && deepClone(report.pages),
  activePageId: report.activePageId,
  overlay: report.overlay && deepClone(report.overlay),
  reviewNotes: report.reviewNotes && deepClone(report.reviewNotes),
  reviewNotesSource: report.reviewNotesSource && deepClone(report.reviewNotesSource),
});

const applyHistory = (report: Report, entry: HistoryEntry): Report => ({
  ...report,
  elements: deepClone(entry.elements),
  bands: deepClone(entry.bands),
  pageSettings: deepClone(entry.pageSettings),
  pages: entry.pages && deepClone(entry.pages),
  activePageId: entry.activePageId,
  overlay: entry.overlay && deepClone(entry.overlay),
  reviewNotes: entry.reviewNotes && deepClone(entry.reviewNotes),
  reviewNotesSource: entry.reviewNotesSource && deepClone(entry.reviewNotesSource),
});

/**
 * Rescale elements horizontally when the printable width changes (paper
 * rotated/resized): x and width share one ratio, so a portrait layout
 * spreads over landscape and back. Vertical layout is band-relative.
 */
function reflowElements(
  elements: Record<string, ReportElement>,
  bands: Band[],
  oldContentW: number,
  newContentW: number,
): Record<string, ReportElement> {
  if (oldContentW <= 0 || newContentW <= 0 || oldContentW === newContentW) return elements;
  const k = newContentW / oldContentW;
  const next = { ...elements };
  for (const id of Array.from(new Set(bands.flatMap((b) => b.elements)))) {
    const el = next[id];
    if (!el) continue;
    const width = Math.max(1, Math.round(el.width * k));
    const x = Math.max(0, Math.min(Math.round(el.x * k), newContentW - width));
    next[id] = { ...el, x, width };
  }
  return next;
}

/** Smallest band height that still contains every element (never below 20 px). */
function calcMinBandHeight(band: Band, elements: Record<string, ReportElement>): number {
  let maxBottom = 0;
  for (const eid of band.elements) {
    const el = elements[eid];
    if (el) maxBottom = Math.max(maxBottom, el.y + el.height);
  }
  return Math.max(20, maxBottom);
}

/** Grow (never shrink) bands that own one of `ids` so they still contain their elements. */
function growBands(bands: Band[], elements: Record<string, ReportElement>, ids?: string[]): Band[] {
  return bands.map((b) => {
    if (ids && !b.elements.some((eid) => ids.includes(eid))) return b;
    const minH = calcMinBandHeight(b, elements);
    return minH > b.height ? { ...b, height: minH } : b;
  });
}

// ─── Public types ─────────────────────────────────────────────────────────

/** Display unit for rulers. Report geometry is stored in px at 96 DPI. */
export type RulerUnit = "cm" | "mm" | "px";

/** Pixels per one ruler unit at 96 DPI. */
export const PX_PER_UNIT: Record<RulerUnit, number> = {
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  px: 1,
};

export interface DesignerState {
  report: Report;
  selectedElementIds: string[];
  activeTool: ElementType | "select" | "pan";
  zoom: number;
  snapEnabled: boolean;
  gridSize: number;
  snapGuides: SnapGuide[];
  showGrid: boolean;
  /** Unit shown on the canvas rulers and in the status bar (display only; the model stays in px). */
  rulerUnit: RulerUnit;
  clipboard: ReportElement[];
  history: HistoryEntry[];
  historyIndex: number;
  isDragging: boolean;
  isResizing: boolean;
  dragOffset: { x: number; y: number };
  activeBandId: string | null;
  previewMode: boolean;
  /** Pages in the current preview run (0 when not previewing); read by the page navigator. */
  previewPageCount: number;
  textEditorElementId: string | null;
  previewData: Record<string, any[]>;
  selectedTableCell: { elementId: string; row: number; col: number } | null;

  setReport: (report: Report) => void;
  updatePageSettings: (settings: Partial<PageSettings>) => void;
  /** Merge a patch into the report's overlay/watermark settings (undoable). */
  updateOverlay: (patch: Partial<OverlaySettings>) => void;
  /** Tick a converter note as reviewed: drop it and remember its key so a re-attach does not bring it back (undoable). */
  dismissReviewNote: (noteId: string) => void;
  /** Replace the report's review notes and their source (undoable). */
  setReviewNotes: (notes: ReviewNote[], source: ReviewNotesSource) => void;
  /** Add a design page (default bands, same paper) and make it active. */
  addPage: () => void;
  /** Make another design page the one being edited. */
  switchPage: (id: string) => void;
  /** Delete a design page and its elements; the last page can't be removed. */
  removePage: (id: string) => void;
  renamePage: (id: string, name: string) => void;
  addElement: (element: ReportElement, bandId: string) => void;
  updateElement: (id: string, updates: Partial<ReportElement>) => void;
  deleteElement: (id: string) => void;
  /** Delete every selected element as ONE undo step. */
  deleteSelected: () => void;
  /** Copy the selection, then delete it as ONE undo step. */
  cutSelected: () => void;
  /** Arrow-key nudge; bursts (<1 s, same selection) share one undo step. */
  nudgeSelected: (dx: number, dy: number) => void;
  /** Select every element in the active design page's bands. */
  selectAllOnPage: () => void;
  selectElement: (id: string | string[], multi?: boolean) => void;
  clearSelection: () => void;
  setActiveTool: (tool: ElementType | "select" | "pan") => void;
  setZoom: (zoom: number) => void;
  setRulerUnit: (unit: RulerUnit) => void;
  moveElement: (id: string, x: number, y: number) => void;
  resizeElement: (id: string, width: number, height: number) => void;
  moveElements: (ids: string[], dx: number, dy: number) => void;
  moveElementsToBand: (ids: string[], targetBandId: string) => void;
  recalcBandHeights: () => void;
  addBand: (type: BandType) => void;
  updateBand: (id: string, updates: Partial<Band>) => void;
  removeBand: (id: string) => void;
  reorderBand: (id: string, direction: "up" | "down") => void;
  addDataSource: (ds: DataSource) => void;
  updateDataSource: (id: string, updates: Partial<DataSource>) => void;
  removeDataSource: (id: string) => void;
  copySelected: () => void;
  pasteElements: () => void;
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;
  moveLayerUp: (id: string) => void;
  moveLayerDown: (id: string) => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  alignElements: (
    alignment:
      | "left"
      | "right"
      | "top"
      | "bottom"
      | "centerH"
      | "centerV"
      | "distributeH"
      | "distributeV",
  ) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setShowGrid: (show: boolean) => void;
  setGridSize: (size: number) => void;
  setSnapGuides: (guides: SnapGuide[]) => void;
  setIsDragging: (dragging: boolean) => void;
  setIsResizing: (resizing: boolean) => void;
  setDragOffset: (offset: { x: number; y: number }) => void;
  setActiveBandId: (id: string | null) => void;
  setPreviewMode: (mode: boolean) => void;
  setPreviewPageCount: (n: number) => void;
  openTextEditor: (id: string | null) => void;
  selectTableCell: (
    cell: { elementId: string; row: number; col: number } | null,
  ) => void;
  setPreviewData: (data: Record<string, any[]>) => void;
  loadReport: (report: Report) => void;
  saveReport: () => string;
  duplicateElement: (id: string) => void;
  selectElementsInRect: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    bandId: string,
  ) => void;
  parameterAnswers: Record<string, any>;
  setParameterAnswers: (answers: Record<string, any>) => void;
}

/** Most undo entries kept. */
const MAX_HISTORY = 50;

type Partial_ = Partial<DesignerState>;
export type SetFn = (partial: Partial_ | ((state: DesignerState) => Partial_)) => void;
export type GetFn = () => DesignerState;

/** The original zustand creator: initial state + actions written against set/get. */
export const createState = (set: SetFn, get: GetFn): DesignerState => ({
  // Report model
  report: createDefaultReport(),
  previewData: {},
  parameterAnswers: {},

  // Selection & editing
  selectedElementIds: [],
  activeTool: "select",
  textEditorElementId: null,
  selectedTableCell: null,
  activeBandId: null,
  previewMode: false,
  previewPageCount: 0,

  // Canvas
  zoom: 1,
  snapEnabled: true,
  gridSize: 8,
  snapGuides: [],
  showGrid: true,
  rulerUnit: "cm",

  // Interaction
  isDragging: false,
  isResizing: false,
  dragOffset: { x: 0, y: 0 },

  // Clipboard & history
  clipboard: [],
  history: [],
  historyIndex: -1,

  // ─── Simple setters ────────────────────────────────────────────────

  setParameterAnswers: (answers) => set({ parameterAnswers: answers }),

  setReport: (report) => set({ report }),

  /** Merge page settings. Rotating or resizing the paper is undoable and reflows elements horizontally. */
  updatePageSettings: (settings) => {
    const prev = get().report.pageSettings;
    const shapeChanges =
      settings.width !== undefined ||
      settings.height !== undefined ||
      (settings.orientation !== undefined && settings.orientation !== prev.orientation);
    if (shapeChanges) get().pushHistory();
    set((state) => {
      const prevPs = state.report.pageSettings;
      const next = { ...prevPs, ...settings };
      const sizeGiven = settings.width !== undefined || settings.height !== undefined;
      if (settings.orientation && !sizeGiven) {
        // Orientation alone rotates the paper (swap sides) if the shape doesn't match yet.
        const isLandscape = next.width > next.height;
        if ((settings.orientation === "landscape") !== isLandscape) {
          [next.width, next.height] = [next.height, next.width];
        }
      } else if (sizeGiven) {
        // Keep the flag consistent with the real shape.
        next.orientation = next.width > next.height ? "landscape" : "portrait";
      }
      const contentW = (ps: PageSettings) => ps.width - ps.marginLeft - ps.marginRight;
      const elements =
        next.width !== prevPs.width
          ? reflowElements(state.report.elements, state.report.bands, contentW(prevPs), contentW(next))
          : state.report.elements;
      return { report: { ...state.report, pageSettings: next, elements } };
    });
  },

  updateOverlay: (patch) => {
    // Typing a URL or dragging the slider fires per tick: coalesce those into one undo step.
    const key = Object.keys(patch).sort().join(",");
    const now = Date.now();
    const continuous = key === "src" || key === "opacity";
    if (!(continuous && key === lastOverlayEdit.key && now - lastOverlayEdit.at < 1000)) get().pushHistory();
    lastOverlayEdit = { key, at: now };
    set((state) => ({
      report: {
        ...state.report,
        overlay: {
          enabled: false,
          src: "",
          opacity: 0.3,
          printOnly: false,
          ...state.report.overlay,
          ...patch,
        },
      },
    }));
  },

  dismissReviewNote: (noteId) => {
    const note = get().report.reviewNotes?.find((n) => n.id === noteId);
    if (!note) return;
    get().pushHistory();
    set((state) => {
      const source = state.report.reviewNotesSource ?? { templateName: "", attachedAt: "" };
      const key = reviewNoteKey(note);
      return {
        report: {
          ...state.report,
          reviewNotes: (state.report.reviewNotes ?? []).filter((n) => n.id !== noteId),
          reviewNotesSource: {
            ...source,
            reviewed: source.reviewed?.includes(key) ? source.reviewed : [...(source.reviewed ?? []), key],
          },
        },
      };
    });
  },

  setReviewNotes: (notes, source) => {
    get().pushHistory();
    set((state) => ({ report: { ...state.report, reviewNotes: notes, reviewNotesSource: source } }));
  },

  // ─── Design pages ──────────────────────────────────────────────────

  addPage: () => {
    get().pushHistory();
    set((state) => {
      const pages = listPages(state.report);
      const page: ReportPage = {
        id: crypto.randomUUID(),
        name: getT().defaults.pageName(pages.length + 1),
        bands: DEFAULT_BANDS.map((b) => ({ ...b, id: crypto.randomUUID(), elements: [] })),
        pageSettings: { ...state.report.pageSettings },
      };
      return {
        report: {
          ...state.report,
          pages: [...pages, page],
          activePageId: page.id,
          bands: page.bands,
          pageSettings: page.pageSettings,
        },
        selectedElementIds: [],
      };
    });
  },

  switchPage: (id) =>
    set((state) => {
      if (id === activePageIdOf(state.report)) return state;
      const pages = listPages(state.report);
      const target = pages.find((p) => p.id === id);
      if (!target) return state;
      return {
        report: {
          ...state.report,
          pages,
          activePageId: id,
          bands: target.bands,
          pageSettings: target.pageSettings,
        },
        selectedElementIds: [],
        textEditorElementId: null,
        selectedTableCell: null,
      };
    }),

  removePage: (id) => {
    const pages = listPages(get().report);
    if (pages.length < 2 || !pages.some((p) => p.id === id)) return;
    get().pushHistory();
    set((state) => {
      const idx = pages.findIndex((p) => p.id === id);
      const removed = pages[idx];
      const rest = pages.filter((p) => p.id !== id);
      const elements = { ...state.report.elements };
      removed.bands.forEach((b) => b.elements.forEach((eid) => delete elements[eid]));
      const currentId = activePageIdOf(state.report);
      const wasActive = id === currentId;
      const active = wasActive
        ? rest[Math.min(idx, rest.length - 1)]
        : rest.find((p) => p.id === currentId)!;
      return {
        report: {
          ...state.report,
          elements,
          pages: rest,
          activePageId: active.id,
          bands: active.bands,
          pageSettings: active.pageSettings,
        },
        selectedElementIds: wasActive ? [] : state.selectedElementIds,
      };
    });
  },

  renamePage: (id, name) =>
    set((state) => {
      const pages = listPages(state.report).map((p) => (p.id === id ? { ...p, name } : p));
      return { report: { ...state.report, pages, activePageId: activePageIdOf(state.report) } };
    }),

  // ─── Elements ──────────────────────────────────────────────────────

  /** Add an element to a band (undoable); grows the band and selects the element. */
  addElement: (rawElement, bandId) => {
    get().pushHistory();
    const element = canonicalizeFontsIn(rawElement);
    set((state) => {
      const elements = { ...state.report.elements, [element.id]: element };
      const bands = state.report.bands.map((b) => {
        if (b.id !== bandId) return b;
        const updated = { ...b, elements: [...b.elements, element.id] };
        return { ...updated, height: Math.max(b.height, calcMinBandHeight(updated, elements)) };
      });
      return {
        report: { ...state.report, elements, bands },
        selectedElementIds: [element.id],
        textEditorElementId: null,
      };
    });
  },

  /** Merge changes into an element. Not undoable by itself (callers push history); grows its band if needed. */
  updateElement: (id, updates) =>
    set((state) => {
      const existing = state.report.elements[id];
      if (!existing) return state;
      const elements = {
        ...state.report.elements,
        [id]: { ...existing, ...updates } as ReportElement,
      };
      return { report: { ...state.report, elements, bands: growBands(state.report.bands, elements, [id]) } };
    }),

  /** Delete an element (undoable) and shrink its band to fit what is left. */
  deleteElement: (id) => {
    get().pushHistory();
    set((state) => {
      const elements = { ...state.report.elements };
      delete elements[id];
      const bands = state.report.bands.map((b) => {
        if (!b.elements.includes(id)) return b;
        const updated = { ...b, elements: b.elements.filter((eid) => eid !== id) };
        return { ...updated, height: calcMinBandHeight(updated, elements) };
      });
      return {
        report: { ...state.report, elements, bands },
        selectedElementIds: state.selectedElementIds.filter((sid) => sid !== id),
      };
    });
  },

  deleteSelected: () => {
    const ids = get().selectedElementIds.filter((id) => get().report.elements[id]);
    if (ids.length === 0) return;
    get().pushHistory();
    set((state) => {
      const gone = new Set(ids);
      const elements = { ...state.report.elements };
      for (const id of ids) delete elements[id];
      const bands = state.report.bands.map((b) => {
        if (!b.elements.some((eid) => gone.has(eid))) return b;
        const updated = { ...b, elements: b.elements.filter((eid) => !gone.has(eid)) };
        return { ...updated, height: calcMinBandHeight(updated, elements) };
      });
      return {
        report: { ...state.report, elements, bands },
        selectedElementIds: state.selectedElementIds.filter((sid) => !gone.has(sid)),
      };
    });
  },

  cutSelected: () => {
    get().copySelected();
    get().deleteSelected();
  },

  nudgeSelected: (dx, dy) => {
    const state = get();
    const ids = state.selectedElementIds.filter((id) => {
      const el = state.report.elements[id];
      return el && !el.locked;
    });
    if (ids.length === 0) return;
    const key = [...ids].sort().join(",");
    const now = Date.now();
    const same = key === lastNudge.key && now - lastNudge.at < 1000 && get().historyIndex === lastNudge.index;
    if (!same) get().pushHistory();
    lastNudge = { key, at: now, index: get().historyIndex };
    get().moveElements(ids, dx, dy);
  },

  selectAllOnPage: () => {
    const ids = get().report.bands.flatMap((b) => b.elements);
    if (ids.length > 0) set({ selectedElementIds: ids });
  },

  /** Select element(s). With `multi`, a single id is toggled in/out of the selection. */
  selectElement: (idOrIds, multi = false) =>
    set((state) => {
      if (Array.isArray(idOrIds)) return { selectedElementIds: idOrIds };
      const id = idOrIds;
      if (multi) {
        return {
          selectedElementIds: state.selectedElementIds.includes(id)
            ? state.selectedElementIds.filter((sid) => sid !== id)
            : [...state.selectedElementIds, id],
        };
      }
      return { selectedElementIds: [id] };
    }),

  clearSelection: () => set({ selectedElementIds: [], selectedTableCell: null }),

  setActiveTool: (tool) => set({ activeTool: tool, textEditorElementId: null }),

  /** Zoom is clamped to 0.1x - 3x. */
  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(3, zoom)) }),

  setRulerUnit: (unit) => set({ rulerUnit: unit }),

  moveElement: (id, x, y) =>
    set((state) => {
      const el = state.report.elements[id];
      if (!el) return state;
      const elements = { ...state.report.elements, [id]: { ...el, x, y } };
      return { report: { ...state.report, elements, bands: growBands(state.report.bands, elements, [id]) } };
    }),

  resizeElement: (id, width, height) =>
    set((state) => {
      const el = state.report.elements[id];
      if (!el) return state;
      const elements = { ...state.report.elements, [id]: { ...el, width, height } };
      return { report: { ...state.report, elements, bands: growBands(state.report.bands, elements, [id]) } };
    }),

  /** Offset several elements by (dx, dy); locked elements stay put. */
  moveElements: (ids, dx, dy) =>
    set((state) => {
      const elements = { ...state.report.elements };
      for (const id of ids) {
        const el = elements[id];
        if (el && !el.locked) elements[id] = { ...el, x: el.x + dx, y: el.y + dy } as ReportElement;
      }
      return { report: { ...state.report, elements, bands: growBands(state.report.bands, elements, ids) } };
    }),

  /** Re-parent elements to another band, then refit every band's height. */
  moveElementsToBand: (ids, targetBandId) =>
    set((state) => {
      const bands = state.report.bands.map((b) => ({
        ...b,
        elements: b.elements.filter((eid) => !ids.includes(eid)),
      }));
      const target = bands.find((b) => b.id === targetBandId);
      if (target) target.elements = [...target.elements, ...ids];
      const fitted = bands.map((b) => ({ ...b, height: calcMinBandHeight(b, state.report.elements) }));
      return { report: { ...state.report, bands: fitted } };
    }),

  /** Refit every band's height to its elements. */
  recalcBandHeights: () =>
    set((state) => {
      const bands = state.report.bands.map((b) => {
        const minH = calcMinBandHeight(b, state.report.elements);
        return minH !== b.height ? { ...b, height: minH } : b;
      });
      return { report: { ...state.report, bands } };
    }),

  // ─── Bands ─────────────────────────────────────────────────────────

  /** Insert an empty band at the canonical position for its type. */
  addBand: (type) =>
    set((state) => {
      const bands = [...state.report.bands];
      // A detail band prints right after the data band (and any earlier detail bands), so the canvas matches print order.
      let at = Math.min(BAND_ORDER.indexOf(type), bands.length);
      if (type === "detail") {
        let last = -1;
        bands.forEach((b, i) => {
          if (b.type === "detail" || (b.type === "data" && last < 0)) last = i;
        });
        if (last >= 0) at = last + 1;
      } else if (type === "data" && bands.some((b) => b.type === "data")) {
        // Another data band prints after the existing ones: put it below the last band of their blocks.
        let last = -1;
        bands.forEach((b, i) => {
          if (b.type === "data" || b.type === "detail" || b.type === "groupFooter") last = i;
        });
        at = last + 1;
      }
      bands.splice(at, 0, makeBand(type, 40));
      return { report: { ...state.report, bands } };
    }),

  updateBand: (id, updates) =>
    set((state) => ({
      report: {
        ...state.report,
        bands: state.report.bands.map((b) => (b.id === id ? { ...b, ...updates } : b)),
      },
    })),

  /** Remove a band together with its elements. */
  removeBand: (id) =>
    set((state) => {
      const band = state.report.bands.find((b) => b.id === id);
      if (!band) return state;
      const elements = { ...state.report.elements };
      band.elements.forEach((eid) => delete elements[eid]);
      return {
        report: {
          ...state.report,
          bands: state.report.bands.filter((b) => b.id !== id),
          elements,
        },
      };
    }),

  reorderBand: (id, direction) =>
    set((state) => {
      const bands = [...state.report.bands];
      const idx = bands.findIndex((b) => b.id === id);
      if (idx === -1) return state;
      const to = direction === "up" ? idx - 1 : idx + 1;
      if (to < 0 || to >= bands.length) return state;
      [bands[idx], bands[to]] = [bands[to], bands[idx]];
      return { report: { ...state.report, bands } };
    }),

  // ─── Data sources ──────────────────────────────────────────────────

  addDataSource: (ds) =>
    set((state) => ({
      report: { ...state.report, dataSources: [...state.report.dataSources, ds] },
    })),

  updateDataSource: (id, updates) =>
    set((state) => ({
      report: {
        ...state.report,
        dataSources: state.report.dataSources.map((ds) => (ds.id === id ? { ...ds, ...updates } : ds)),
      },
    })),

  removeDataSource: (id) =>
    set((state) => ({
      report: {
        ...state.report,
        dataSources: state.report.dataSources.filter((ds) => ds.id !== id),
        // Detail bands that read the removed source no longer dangle.
        bands: state.report.bands.map((b) =>
          b.type === "detail" && b.dataSourceId === id
            ? { ...b, dataSourceId: undefined, masterField: undefined, childField: undefined }
            : b,
        ),
      },
    })),

  // ─── Clipboard ─────────────────────────────────────────────────────

  /** Copy independent clones of the selected elements to the clipboard. */
  copySelected: () =>
    set((state) => ({
      clipboard: state.selectedElementIds
        .map((id) => state.report.elements[id])
        .filter(Boolean)
        .map((el) => deepClone(el)),
    })),

  /** Paste the clipboard into the active band (first band if none), offset by 20 px, and select the copies. */
  pasteElements: () => {
    const state = get();
    const bandId = state.activeBandId || state.report.bands[0]?.id;
    if (!bandId) return;
    state.pushHistory();
    set((s) => {
      const elements = { ...s.report.elements };
      const newIds: string[] = [];
      s.clipboard.forEach((el) => {
        const newId = crypto.randomUUID();
        elements[newId] = { ...deepClone(el), id: newId, x: el.x + 20, y: el.y + 20 };
        newIds.push(newId);
      });
      const bands = s.report.bands.map((b) => {
        if (b.id !== bandId) return b;
        const updated = { ...b, elements: [...b.elements, ...newIds] };
        return { ...updated, height: Math.max(b.height, calcMinBandHeight(updated, elements)) };
      });
      return {
        report: { ...s.report, elements, bands },
        selectedElementIds: newIds,
      };
    });
  },

  // ─── Undo / redo ───────────────────────────────────────────────────

  /** Record the current state (call before a mutation). Drops any redo branch; keeps the last MAX_HISTORY entries. */
  pushHistory: () =>
    set((state) => {
      const history = state.history.slice(0, state.historyIndex + 1);
      history.push(snapshot(state.report));
      if (history.length > MAX_HISTORY) history.shift();
      return { history, historyIndex: history.length - 1 };
    }),

  /**
   * `history[historyIndex]` is the state from just before the latest change
   * (history is pushed before each mutation), so undo restores it. The first
   * undo after a change also stores the current state on top for redo.
   */
  undo: () =>
    set((state) => {
      if (state.historyIndex < 0) return state;
      const entry = state.history[state.historyIndex];
      if (!entry) return state;
      const history =
        state.historyIndex === state.history.length - 1
          ? [...state.history, snapshot(state.report)]
          : state.history;
      return {
        report: applyHistory(state.report, entry),
        history,
        historyIndex: state.historyIndex - 1,
        selectedElementIds: [],
      };
    }),

  /** Re-apply the undone change: its resulting state sits two entries above the index. */
  redo: () =>
    set((state) => {
      const entry = state.history[state.historyIndex + 2];
      if (!entry) return state;
      return {
        report: applyHistory(state.report, entry),
        historyIndex: state.historyIndex + 1,
        selectedElementIds: [],
      };
    }),

  // ─── Z-order ───────────────────────────────────────────────────────

  /** Swap zOrder with the next element above. */
  moveLayerUp: (id) =>
    set((state) => {
      const elements = { ...state.report.elements };
      const sorted = Object.values(elements).sort((a, b) => a.zOrder - b.zOrder);
      const idx = sorted.findIndex((el) => el.id === id);
      if (idx === -1 || idx >= sorted.length - 1) return state;
      const current = elements[id];
      const above = sorted[idx + 1];
      elements[id] = { ...current, zOrder: above.zOrder } as ReportElement;
      elements[above.id] = { ...above, zOrder: current.zOrder } as ReportElement;
      return { report: { ...state.report, elements } };
    }),

  /** Swap zOrder with the next element below. */
  moveLayerDown: (id) =>
    set((state) => {
      const elements = { ...state.report.elements };
      const sorted = Object.values(elements).sort((a, b) => a.zOrder - b.zOrder);
      const idx = sorted.findIndex((el) => el.id === id);
      if (idx <= 0) return state;
      const current = elements[id];
      const below = sorted[idx - 1];
      elements[id] = { ...current, zOrder: below.zOrder } as ReportElement;
      elements[below.id] = { ...below, zOrder: current.zOrder } as ReportElement;
      return { report: { ...state.report, elements } };
    }),

  bringToFront: (id) =>
    set((state) => {
      if (!state.report.elements[id]) return state;
      const elements = { ...state.report.elements };
      const maxZ = Math.max(...Object.values(elements).map((e) => e.zOrder));
      elements[id] = { ...elements[id], zOrder: maxZ + 1 } as ReportElement;
      return { report: { ...state.report, elements } };
    }),

  sendToBack: (id) =>
    set((state) => {
      if (!state.report.elements[id]) return state;
      const elements = { ...state.report.elements };
      const minZ = Math.min(...Object.values(elements).map((e) => e.zOrder));
      elements[id] = { ...elements[id], zOrder: minZ - 1 } as ReportElement;
      return { report: { ...state.report, elements } };
    }),

  // ─── Align & distribute ────────────────────────────────────────────

  /** Align (to the extreme edge / centre of the bounding box) or distribute the selection; needs 2+ elements. */
  alignElements: (alignment) =>
    set((state) => {
      const ids = state.selectedElementIds;
      if (ids.length < 2) return state;
      const els = ids.map((id) => state.report.elements[id]).filter(Boolean);
      if (els.length < 2) return state;
      const elements = { ...state.report.elements };

      const minX = Math.min(...els.map((e) => e.x));
      const maxR = Math.max(...els.map((e) => e.x + e.width));
      const minY = Math.min(...els.map((e) => e.y));
      const maxB = Math.max(...els.map((e) => e.y + e.height));
      const patch = (el: ReportElement, p: Partial<ReportElement>) => {
        elements[el.id] = { ...elements[el.id], ...p } as ReportElement;
      };

      switch (alignment) {
        case "left":
          els.forEach((el) => patch(el, { x: minX }));
          break;
        case "right":
          els.forEach((el) => patch(el, { x: maxR - el.width }));
          break;
        case "top":
          els.forEach((el) => patch(el, { y: minY }));
          break;
        case "bottom":
          els.forEach((el) => patch(el, { y: maxB - el.height }));
          break;
        case "centerH": {
          const c = (minX + maxR) / 2;
          els.forEach((el) => patch(el, { x: c - el.width / 2 }));
          break;
        }
        case "centerV": {
          const c = (minY + maxB) / 2;
          els.forEach((el) => patch(el, { y: c - el.height / 2 }));
          break;
        }
        case "distributeH": {
          // Equal gaps between neighbours across the bounding box.
          const sorted = [...els].sort((a, b) => a.x - b.x);
          const used = sorted.reduce((s, e) => s + e.width, 0);
          const gap = (maxR - minX - used) / (sorted.length - 1);
          let cx = minX;
          sorted.forEach((el) => {
            patch(el, { x: cx });
            cx += el.width + gap;
          });
          break;
        }
        case "distributeV": {
          const sorted = [...els].sort((a, b) => a.y - b.y);
          const used = sorted.reduce((s, e) => s + e.height, 0);
          const gap = (maxB - minY - used) / (sorted.length - 1);
          let cy = minY;
          sorted.forEach((el) => {
            patch(el, { y: cy });
            cy += el.height + gap;
          });
          break;
        }
      }
      return { report: { ...state.report, elements, bands: growBands(state.report.bands, elements) } };
    }),

  // ─── Canvas settings ───────────────────────────────────────────────

  setSnapEnabled: (enabled) => set({ snapEnabled: enabled }),
  setShowGrid: (show) => set({ showGrid: show }),
  setGridSize: (size) => set({ gridSize: size }),
  setSnapGuides: (guides) => set({ snapGuides: guides }),

  // ─── Interaction state ─────────────────────────────────────────────

  setIsDragging: (dragging) => set({ isDragging: dragging }),
  setIsResizing: (resizing) => set({ isResizing: resizing }),
  setDragOffset: (offset) => set({ dragOffset: offset }),
  setActiveBandId: (id) => set({ activeBandId: id }),
  /** Entering/leaving preview also ends any inline text editing. */
  setPreviewPageCount: (n) => set((s) => (s.previewPageCount === n ? s : { previewPageCount: n })),
  setPreviewMode: (mode) => set({ previewMode: mode, textEditorElementId: null }),
  openTextEditor: (id) => set({ textEditorElementId: id }),
  selectTableCell: (cell) => set({ selectedTableCell: cell }),
  setPreviewData: (data) => set({ previewData: data }),

  // ─── Report I/O ────────────────────────────────────────────────────

  /** Load a report and reset selection, editing, parameters and history. */
  loadReport: (report) =>
    set({
      report: migrateFontFamilies(normalizeTextFields(report)),
      selectedElementIds: [],
      history: [],
      historyIndex: -1,
      textEditorElementId: null,
      selectedTableCell: null,
      parameterAnswers: {},
    }),

  /** Pretty-printed JSON of the report, with the live page synced into `pages`. */
  saveReport: () => JSON.stringify(syncPages(get().report), null, 2),

  /** Clone an element into its own band, offset by 20 px, and select the clone. */
  duplicateElement: (id) => {
    if (!get().report.elements[id]) return;
    get().pushHistory();
    set((state) => {
      const el = state.report.elements[id];
      if (!el) return state;
      const newId = crypto.randomUUID();
      const copy = { ...deepClone(el), id: newId, x: el.x + 20, y: el.y + 20 };
      const bandId = state.report.bands.find((b) => b.elements.includes(id))?.id;
      const elements = { ...state.report.elements, [newId]: copy };
      const bands = state.report.bands.map((b) => {
        if (b.id !== bandId) return b;
        const updated = { ...b, elements: [...b.elements, newId] };
        return { ...updated, height: Math.max(b.height, calcMinBandHeight(updated, elements)) };
      });
      return { report: { ...state.report, elements, bands }, selectedElementIds: [newId] };
    });
  },

  // ─── Marquee selection ─────────────────────────────────────────────

  /** Select visible elements of a band that overlap the (band-relative) rectangle, whichever way it was dragged. */
  selectElementsInRect: (x1, y1, x2, y2, bandId) =>
    set((state) => {
      const band = state.report.bands.find((b) => b.id === bandId);
      if (!band) return { selectedElementIds: [] };
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      const top = Math.min(y1, y2);
      const bottom = Math.max(y1, y2);
      const hit = band.elements.filter((eid) => {
        const el = state.report.elements[eid];
        return !!el && el.visible && el.x < right && el.x + el.width > left && el.y < bottom && el.y + el.height > top;
      });
      return { selectedElementIds: hit };
    }),
});
