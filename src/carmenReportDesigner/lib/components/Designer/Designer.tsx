/**
 * Root layout of the Carmen Report Designer: ribbon on top; below it the toolbox
 * rail, a resizable dock (Properties / Data / Layers, tabbed along its
 * bottom edge) and the page tabs + canvas; status bar at the bottom.
 * Also owns the global keyboard shortcuts.
 */
import { useContext, useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Ribbon } from "../Ribbon/Ribbon";
import { Toolbar } from "../Toolbar/Toolbar";
import { StatusBar } from "../StatusBar/StatusBar";
import { Icon, type IconName } from "../icons";
import { PageTabs } from "./PageTabs";
import { Canvas } from "../Canvas/Canvas";
import { CanvasTextEditor } from "../Canvas/CanvasTextEditor";
import { PropertyPanel } from "../PropertyPanel/PropertyPanel";
import { DataSourcePanel } from "../PropertyPanel/DataSourcePanel";
import { LayerPanel } from "../LayerPanel/LayerPanel";
import { ValidatePanel } from "../ValidatePanel/ValidatePanel";
import { useProblems } from "../ValidatePanel/useProblems";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { RootRefContext, ownsKeyEvent } from "../../root";
import { useT } from "../../i18n";
import "../Designer/Designer.css";

type DockTab = "property" | "data" | "layer" | "check";

/** Width of the toolbox rail; the dock begins right after it. */
const TOOLBOX_WIDTH = 40;
const DOCK_MIN = 220;
const DOCK_MAX = 600;

/** Digit keys that pick a tool. */
/** Arrow key -> [dx, dy] unit direction. */
const ARROW_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const TOOL_KEYS: Record<string, "select" | "text" | "rectangle" | "line" | "table"> = {
  "1": "select",
  "2": "text",
  "3": "rectangle",
  "4": "line",
  "5": "table",
};

export function Designer() {
  const t = useT();
  const api = useDesignerStoreApi();
  const panelId = useId();
  const rootRef = useContext(RootRefContext);

  const problems = useProblems();
  const noteCount = useDesignerStore((s) => s.report.reviewNotes?.length ?? 0);
  const checkCount = problems.length + noteCount;

  const [dockTab, setDockTab] = useState<DockTab>("property");
  const [dockWidth, setDockWidth] = useState(300);
  const [resizing, setResizing] = useState(false);

  /** Removes the active drag listeners (also on unmount mid-drag). */
  const stopResize = useRef<(() => void) | null>(null);

  /** Drag the dock's right edge to resize it (clamped to 220..600 px). */
  const beginDockResize = (e: ReactMouseEvent) => {
    e.preventDefault();
    setResizing(true);
    const onMove = (ev: MouseEvent) => {
      setDockWidth(Math.max(DOCK_MIN, Math.min(ev.clientX - TOOLBOX_WIDTH, DOCK_MAX)));
    };
    const onUp = () => {
      setResizing(false);
      stopResize.current?.();
    };
    stopResize.current = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      stopResize.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  /**
   * Global shortcuts: Ctrl/Cmd+Z undo, +Y redo, +C copy, +V paste,
   * +X cut, +A select all on the page, arrows nudge (Shift 10, else grid when
   * snapping), +=/+-/+0 zoom; Delete/Backspace delete selection; Escape clears the
   * selection and returns to the select tool; 1-5 switch tools.
   * Ignored while typing in a form field (inputs bubble keydown up to window).
   */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!ownsKeyEvent(rootRef?.current ?? null, target)) return;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      // open dialogs and menus (File menu, context menu) own their keys
      if (target?.closest('[role="dialog"],[role="menu"],[role="listbox"],[aria-haspopup][aria-expanded="true"]')) return;
      const s = api.getState();
      if (s.previewMode) return;
      const mod = e.ctrlKey || e.metaKey;
      const arrow = ARROW_KEYS[e.key];

      if (arrow && !mod && !e.altKey) {
        if (s.selectedElementIds.length === 0) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : s.snapEnabled ? s.gridSize : 1;
        s.nudgeSelected(arrow[0] * step, arrow[1] * step);
      } else if (mod && e.key === "x") {
        if (s.selectedElementIds.length === 0) return;
        e.preventDefault();
        s.cutSelected();
      } else if (mod && e.key === "a") {
        e.preventDefault();
        s.selectAllOnPage();
      } else if (mod && e.key === "z") {
        e.preventDefault();
        s.undo();
      } else if (mod && e.key === "y") {
        e.preventDefault();
        s.redo();
      } else if (mod && e.key === "c") {
        e.preventDefault();
        s.copySelected();
      } else if (mod && e.key === "v") {
        e.preventDefault();
        s.pasteElements();
      } else if (mod && e.key === "=") {
        e.preventDefault();
        s.setZoom(s.zoom + 0.1);
      } else if (mod && e.key === "-") {
        e.preventDefault();
        s.setZoom(s.zoom - 0.1);
      } else if (mod && e.key === "0") {
        e.preventDefault();
        s.setZoom(1);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        s.deleteSelected();
      } else if (e.key === "Escape") {
        s.clearSelection();
        s.setActiveTool("select");
      } else if (!mod && TOOL_KEYS[e.key]) {
        s.setActiveTool(TOOL_KEYS[e.key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [api, rootRef]);

  useEffect(() => () => stopResize.current?.(), []);

  const dockTabs: { id: DockTab; label: string; icon: IconName; badge?: number }[] = [
    { id: "property", label: t.designer.properties, icon: "properties" },
    { id: "data", label: t.props.tabData, icon: "database" },
    { id: "layer", label: t.designer.layers, icon: "layers" },
    { id: "check", label: t.check.tab, icon: "search", badge: checkCount },
  ];

  return (
    <div className="designer">
      <Ribbon />
      <div className="designer-body">
        <Toolbar />
        <aside className="dock" style={{ width: dockWidth }}>
          <div className="dock-tabs" role="tablist">
            {dockTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={dockTab === tab.id}
                aria-controls={panelId}
                aria-label={tab.label}
                title={tab.label}
                className={`dock-tab${dockTab === tab.id ? " active" : ""}`}
                onClick={() => setDockTab(tab.id)}
              >
                <Icon name={tab.icon} size={15} />
                <span className="dock-tab-label">{tab.label}</span>
                {tab.badge ? <span className="dock-badge">{tab.badge}</span> : null}
              </button>
            ))}
          </div>
          <div className="dock-content" role="tabpanel" id={panelId}>
            {dockTab === "property" ? <PropertyPanel /> : null}
            {dockTab === "data" ? (
              <div className="dock-scroll">
                <DataSourcePanel />
              </div>
            ) : null}
            {dockTab === "layer" ? <LayerPanel /> : null}
            {dockTab === "check" ? <ValidatePanel problems={problems} /> : null}
          </div>
          <div className={`sidebar-resizer dock-resizer${resizing ? " is-dragging" : ""}`} onMouseDown={beginDockResize} />
        </aside>
        <main className="canvas-area">
          <PageTabs />
          <Canvas />
        </main>
      </div>
      <StatusBar />
      {/* Outside the canvas: React events bubble through portals, so a right-click in the dialog
          would reach the canvas onContextMenu and open the designer menu behind it. */}
      <CanvasTextEditor />
    </div>
  );
}
