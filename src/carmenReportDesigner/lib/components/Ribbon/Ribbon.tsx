/**
 * Ribbon: the tabbed command area at the top of the designer.
 *
 * A dark File button opens the document menu; the tabs (Home, Insert, View,
 * Preview) each show a row of captioned groups. The Preview tab mirrors the
 * store's `previewMode`: entering preview from anywhere selects it, leaving
 * it returns to the last edit tab. The ribbon can be collapsed to its tab
 * bar (persisted); while collapsed, clicking a tab floats the panel open.
 *
 * The language toggle shows only when a LocaleProvider `onLocaleChange` is set.
 * New / Open are hidden and nothing is persisted when embedded.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT, useLocale, useSetLocale } from "../../i18n";
import type { Locale } from "../../../i18n/locale";
import { useHost } from "../../host";
import { Icon, type IconName } from "../icons";
import { ELEMENT_TOOLS } from "../tools";
import { ConfirmDialog } from "../../../../components/ui/confirm-dialog";
import { useViewActions } from "../viewActions";
import { useFileActions } from "./useFileActions";
import { PageNavigator } from "../Canvas/PageNavigator";
import { ElementOptions } from "./ElementOptions";
import { RibbonGroup, RibbonBigButton, RibbonSmallButton, RibbonStack } from "./ribbonParts";
import "../Ribbon/Ribbon.css";

type EditTab = "home" | "insert" | "view";
type RibbonTab = EditTab | "preview";
type MenuEntry = { icon: IconName; label: string; run: () => void } | "sep";

const COLLAPSE_KEY = "report-designer-ribbon-collapsed";

/** "Copy (Ctrl+C)" becomes "Copy"; the full text stays in the tooltip. */
const stripShortcut = (label: string) => label.replace(/\s*\(.*\)$/, "");

/** Run `onOutside` for an outside mousedown or Escape while `active`. */
function useDismiss(active: boolean, rootRef: RefObject<HTMLElement | null>, onOutside: () => void) {
  const cb = useRef(onOutside);
  cb.current = onOutside;
  useEffect(() => {
    if (!active) return;
    const down = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) cb.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cb.current();
    };
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [active, rootRef]);
}

const LOCALES: { value: Locale; label: string }[] = [
  { value: "en", label: "EN" },
  { value: "th", label: "TH" },
];

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

export function Ribbon() {
  const t = useT();
  const api = useDesignerStoreApi();
  const { embedded, onSave, onCancel } = useHost();
  // A host that takes the report on save closes the designer with it (CarmenReportDesignerOverlay)
  const saveLabel = onSave ? t.menu.saveAndClose : t.menu.save;
  const locale = useLocale();
  const setLocale = useSetLocale();
  const actions = useFileActions();
  const { pickerRef } = actions;
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const { fitPageToWidth } = useViewActions();

  const selectedIds = useDesignerStore(useShallow((s) => s.selectedElementIds));
  const report = useDesignerStore((s) => s.report);
  const previewMode = useDesignerStore((s) => s.previewMode);
  const previewPageCount = useDesignerStore((s) => s.previewPageCount);
  const clipboardLength = useDesignerStore((s) => s.clipboard.length);
  const activeTool = useDesignerStore((s) => s.activeTool);
  const zoom = useDesignerStore((s) => s.zoom);
  const showGrid = useDesignerStore((s) => s.showGrid);
  const snapEnabled = useDesignerStore((s) => s.snapEnabled);

  // ─── File menu ────────────────────────────────────────────────────────

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRoot = useRef<HTMLDivElement>(null);
  useDismiss(menuOpen, menuRoot, () => setMenuOpen(false));

  const entries: MenuEntry[] = [
    ...(embedded
      ? []
      : [
          { icon: "new", label: t.menu.new, run: () => setConfirmNewOpen(true) } as MenuEntry,
          { icon: "open", label: t.menu.open, run: actions.handleLoad } as MenuEntry,
        ]),
    { icon: "save", label: saveLabel, run: actions.handleSave },
    ...(onCancel ? [{ icon: "close", label: t.menu.cancel, run: onCancel } as MenuEntry] : []),
    "sep",
    { icon: "export", label: `${t.menu.export} PDF`, run: actions.handleExportPDF },
    { icon: "export", label: t.menu.exportExcelLayout, run: actions.handleExportExcelLayout },
    { icon: "export", label: t.menu.exportExcelData, run: actions.handleExportExcelData },
    { icon: "export", label: t.menu.exportCsv, run: actions.handleExportCsv },
    { icon: "export", label: `${t.menu.export} ${t.menu.image}`, run: actions.handleExportImage },
    "sep",
    { icon: "print", label: t.menu.print, run: actions.handlePrint },
  ];

  const runEntry = (entry: Exclude<MenuEntry, "sep">) => {
    setMenuOpen(false);
    entry.run();
  };

  // ─── Home tab ─────────────────────────────────────────────────────────

  const count = selectedIds.length;
  const hasSelection = count > 0;
  const canAlign = count > 1;
  const single = count === 1 ? (report.elements[selectedIds[0]] ?? null) : null;
  /** Apply a store action to every selected element. */
  const eachSelected = (fn: (id: string) => void) => () => api.getState().selectedElementIds.forEach(fn);

  const formatLabel = single
    ? `${t.ribbon.format} · ${t.elementTypes[single.type as keyof typeof t.elementTypes] ?? single.type}`
    : t.ribbon.format;

  // ─── Insert tab ───────────────────────────────────────────────────────

  const insertTools = ELEMENT_TOOLS.filter((tool) => tool.type !== "select");

  // ─── Ribbon ───────────────────────────────────────────────────────────

  const [editTab, setEditTab] = useState<EditTab>("home");
  const [collapsed, setCollapsed] = useState(() => (embedded ? false : readCollapsed()));
  /** True while a collapsed ribbon's panel is floating open. */
  const [peeking, setPeeking] = useState(false);
  const rootEl = useRef<HTMLElement>(null);
  useDismiss(peeking, rootEl, () => setPeeking(false));

  const activeTab: RibbonTab = previewMode ? "preview" : editTab;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    setPeeking(false);
    // embedded: nothing is persisted, the state lives in the component only
    if (embedded) return;
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  };

  const selectTab = (tab: RibbonTab) => {
    if (collapsed) setPeeking(true);
    if (tab === "preview") {
      api.getState().setPreviewMode(true);
      return;
    }
    setEditTab(tab);
    if (api.getState().previewMode) api.getState().setPreviewMode(false);
  };

  const tabs: { id: RibbonTab; label: string }[] = [
    { id: "home", label: t.ribbon.home },
    { id: "insert", label: t.ribbon.insert },
    { id: "view", label: t.ribbon.view },
    { id: "preview", label: t.ribbon.preview },
  ];

  const setZoom = (z: number) => api.getState().setZoom(z);

  const zoomGroup = (
    <RibbonGroup label={t.ribbon.zoom}>
      <RibbonBigButton icon="actualSize" label="100%" title={t.status.actualSize} onClick={() => setZoom(1)} />
      <RibbonBigButton icon="fitWidth" label={t.status.fitWidth} onClick={fitPageToWidth} />
      <RibbonStack>
        <RibbonSmallButton icon="zoomIn" label={t.options.zoomIn} onClick={() => setZoom(zoom + 0.1)} />
        <RibbonSmallButton icon="zoomOut" label={t.options.zoomOut} onClick={() => setZoom(zoom - 0.1)} />
      </RibbonStack>
    </RibbonGroup>
  );

  return (
    <header className={`ribbon${collapsed ? " is-collapsed" : ""}`} ref={rootEl}>
      <div className="ribbon-tabbar">
        <div className="file-menu" ref={menuRoot}>
          <button
            type="button"
            className={`file-menu-btn${menuOpen ? " open" : ""}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {t.ribbon.file}
          </button>
          {menuOpen ? (
            <div className="file-menu-list" role="menu">
              {entries.map((entry, i) =>
                entry === "sep" ? (
                  <div key={i} className="file-menu-sep" role="separator" />
                ) : (
                  <button key={i} type="button" role="menuitem" className="file-menu-item" onClick={() => runEntry(entry)}>
                    <Icon name={entry.icon} size={16} />
                    <span>{entry.label}</span>
                  </button>
                ),
              )}
            </div>
          ) : null}
        </div>
        <div className="ribbon-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`ribbon-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls="ribbon-panel"
              className={`ribbon-tab${activeTab === tab.id ? " active" : ""}`}
              onClick={() => selectTab(tab.id)}
              onDoubleClick={toggleCollapsed}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="ribbon-spacer" />
        <span className="ribbon-report-name" title={report.name}>{report.name}</span>
        {setLocale ? (
          <div className="lang-toggle" role="group" aria-label={t.menu.language}>
            {LOCALES.map((l) => (
              <button
                key={l.value}
                type="button"
                className={`lang-btn${locale === l.value ? " active" : ""}`}
                aria-pressed={locale === l.value}
                onClick={() => setLocale(l.value)}
              >
                {l.label}
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="ribbon-collapse-btn"
          title={collapsed ? t.ribbon.expand : t.ribbon.collapse}
          aria-label={collapsed ? t.ribbon.expand : t.ribbon.collapse}
          aria-expanded={!collapsed}
          onClick={toggleCollapsed}
        >
          <Icon name={collapsed ? "chevronDown" : "chevronUp"} size={14} />
        </button>
      </div>
      {!collapsed || peeking ? (
        <div
          className={`ribbon-panel${collapsed ? " is-floating" : ""}`}
          id="ribbon-panel"
          role="tabpanel"
          aria-labelledby={`ribbon-tab-${activeTab}`}
        >
          {activeTab === "home" ? (
            <>
              <RibbonGroup label={t.ribbon.document}>
                <RibbonBigButton icon="save" label={saveLabel} onClick={actions.handleSave} />
                {onCancel && <RibbonBigButton icon="close" label={t.menu.cancel} onClick={onCancel} />}
              </RibbonGroup>
              <RibbonGroup label={t.ribbon.history}>
                <RibbonStack>
                  <RibbonSmallButton icon="undo" label={t.options.undo} iconOnly onClick={() => api.getState().undo()} />
                  <RibbonSmallButton icon="redo" label={t.options.redo} iconOnly onClick={() => api.getState().redo()} />
                </RibbonStack>
              </RibbonGroup>
              <RibbonGroup label={t.ribbon.clipboard}>
                <RibbonBigButton
                  icon="paste"
                  label={stripShortcut(t.options.paste)}
                  title={t.options.paste}
                  disabled={clipboardLength === 0}
                  onClick={() => api.getState().pasteElements()}
                />
                <RibbonStack>
                  <RibbonSmallButton icon="copy" label={stripShortcut(t.options.copy)} title={t.options.copy} disabled={!hasSelection} onClick={() => api.getState().copySelected()} />
                  <RibbonSmallButton icon="duplicate" label={t.options.duplicate} disabled={!hasSelection} onClick={eachSelected((id) => api.getState().duplicateElement(id))} />
                  <RibbonSmallButton icon="delete" label={stripShortcut(t.options.delete)} title={t.options.delete} disabled={!hasSelection} onClick={eachSelected((id) => api.getState().deleteElement(id))} />
                </RibbonStack>
              </RibbonGroup>
              <RibbonGroup label={t.options.align} className="ribbon-group-grid">
                <div className="ribbon-icon-grid">
                  <RibbonSmallButton icon="alignLeft" label={t.options.alignLeft} iconOnly disabled={!canAlign} onClick={() => api.getState().alignElements("left")} />
                  <RibbonSmallButton icon="alignCenterH" label={t.options.alignCenterH} iconOnly disabled={!canAlign} onClick={() => api.getState().alignElements("centerH")} />
                  <RibbonSmallButton icon="alignRight" label={t.options.alignRight} iconOnly disabled={!canAlign} onClick={() => api.getState().alignElements("right")} />
                  <RibbonSmallButton icon="distributeH" label={t.options.distributeH} iconOnly disabled={count < 3} onClick={() => api.getState().alignElements("distributeH")} />
                  <RibbonSmallButton icon="alignTop" label={t.options.alignTop} iconOnly disabled={!canAlign} onClick={() => api.getState().alignElements("top")} />
                  <RibbonSmallButton icon="alignBottom" label={t.options.alignBottom} iconOnly disabled={!canAlign} onClick={() => api.getState().alignElements("bottom")} />
                  <RibbonSmallButton icon="distributeV" label={t.options.distributeV} iconOnly disabled={count < 3} onClick={() => api.getState().alignElements("distributeV")} />
                </div>
              </RibbonGroup>
              <RibbonGroup label={t.options.order}>
                <RibbonStack>
                  <RibbonSmallButton icon="toFront" label={t.options.toFront} disabled={!hasSelection} onClick={eachSelected((id) => api.getState().bringToFront(id))} />
                  <RibbonSmallButton icon="toBack" label={t.options.toBack} disabled={!hasSelection} onClick={eachSelected((id) => api.getState().sendToBack(id))} />
                </RibbonStack>
              </RibbonGroup>
              <RibbonGroup label={formatLabel} className="ribbon-group-format">
                {single ? (
                  <div className="ribbon-format">
                    <ElementOptions element={single} />
                  </div>
                ) : (
                  <p className="ribbon-hint">{t.ribbon.selectToFormat}</p>
                )}
              </RibbonGroup>
            </>
          ) : null}

          {activeTab === "insert" ? (
            <RibbonGroup label={t.ribbon.elements}>
              {insertTools.map((tool) => (
                <RibbonBigButton
                  key={tool.type}
                  icon={tool.icon}
                  label={t.elementTypes[tool.type as keyof typeof t.elementTypes]}
                  active={activeTool === tool.type}
                  onClick={() => api.getState().setActiveTool(tool.type)}
                />
              ))}
            </RibbonGroup>
          ) : null}

          {activeTab === "view" ? (
            <>
              {zoomGroup}
              <RibbonGroup label={t.ribbon.show}>
                <RibbonStack>
                  <RibbonSmallButton icon="grid" label={t.options.grid} active={showGrid} onClick={() => api.getState().setShowGrid(!showGrid)} />
                  <RibbonSmallButton icon="snap" label={t.options.snap} active={snapEnabled} onClick={() => api.getState().setSnapEnabled(!snapEnabled)} />
                </RibbonStack>
              </RibbonGroup>
            </>
          ) : null}

          {activeTab === "preview" ? (
            <>
              <RibbonGroup label={t.ribbon.preview}>
                <RibbonBigButton icon="preview" label={t.ribbon.closePreview} active onClick={() => selectTab(editTab)} />
              </RibbonGroup>
              <RibbonGroup label={t.ribbon.exportGroup}>
                <RibbonBigButton icon="export" label="PDF" onClick={actions.handleExportPDF} />
                <RibbonBigButton icon="export" label={t.menu.excelButton} onClick={actions.handleExportExcelLayout} />
                <RibbonBigButton icon="export" label={t.menu.excelDataButton} onClick={actions.handleExportExcelData} />
                <RibbonBigButton icon="export" label="CSV" onClick={actions.handleExportCsv} />
                <RibbonBigButton icon="image" label={t.menu.image} onClick={actions.handleExportImage} />
                <RibbonBigButton icon="print" label={t.menu.print} onClick={actions.handlePrint} />
              </RibbonGroup>
              {previewPageCount > 1 ? (
                <RibbonGroup label={t.ribbon.pages}>
                  <PageNavigator />
                </RibbonGroup>
              ) : null}
              {zoomGroup}
            </>
          ) : null}
        </div>
      ) : null}
      {/* Hidden picker backing File > Open */}
      <input ref={pickerRef} type="file" accept=".json,.rpt.json" style={{ display: "none" }} onChange={actions.handleFileChange} />
      <ConfirmDialog
        open={confirmNewOpen}
        onOpenChange={setConfirmNewOpen}
        title={t.menu.new}
        description={t.menu.confirmNew}
        confirmVariant="destructive"
        onConfirm={() => {
          actions.handleNew();
          setConfirmNewOpen(false);
        }}
      />
    </header>
  );
}
