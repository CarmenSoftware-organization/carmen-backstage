/**
 * @file PropertyPanel.tsx
 * @description Property grid of the designer. Shows the page, the band list or
 * the selected element (with type-specific editors, table cell editor,
 * conditional formats and per-property expression bindings). DataSourcePanel
 * (the "Data" dock tab) lives in DataSourcePanel.tsx.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { formatLength } from "../../../utils/units";
import { LengthInput } from "./LengthInput";
import type { ReportElement, BandType } from "../../../types";
import { useT, useLocale } from "../../i18n";
import { Icon } from "../icons";
import { applyPropGridFilter } from "../PropertyPanel/propGridFilter";
import { activePageNameOf } from "../../../utils/reportPages";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";
import { overlayOpacity } from "../../../engine/overlay";
import type { OverlaySettings } from "../../../types";
import { ExprProvider } from "./ExprProvider";
import { ElementProperties } from "./ElementProperties";
import { ForceOpenContext } from "./exprContext";
import { DetailBandBinding } from "./DetailBandBinding";
import { BandConditions } from "./BandConditions";
import "../PropertyPanel/PropertyPanel.css";

/** Band kinds offered in the "add band" dropdown, in display order. */
const BAND_TYPES: BandType[] = [
  "title", "pageHeader", "reportHeader", "groupHeader",
  "data", "detail", "groupFooter", "reportFooter", "pageFooter",
];

export function PropertyPanel() {
  const t = useT();
  const locale = useLocale();
  const storeApi = useDesignerStoreApi();
  const report = useDesignerStore((s) => s.report);
  const selectedElementIds = useDesignerStore(useShallow((s) => s.selectedElementIds));
  const rulerUnit = useDesignerStore((s) => s.rulerUnit);

  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<"category" | "alpha">("category");
  const contentRef = useRef<HTMLDivElement>(null);

  const activePageName = activePageNameOf(report);

  /** What the grid shows; with nothing selected the 'element' view falls back to the page. */
  /** Band chosen from the band list; wins over the selected element's band. */
  const [pickedBandId, setPickedBandId] = useState<string | null>(null);
  const [view, setView] = useState<"element" | "band" | "page">("element");
  // Selecting on the canvas returns the grid to that element.
  const selectionKey = selectedElementIds.join(",");
  useEffect(() => {
    if (selectionKey !== "") {
      setView("element");
      setPickedBandId(null);
    }
  }, [selectionKey]);
  const activeView = view === "element" && selectedElementIds.length === 0 ? "page" : view;

  /** One undo snapshot per edit sequence, not one per keystroke. */
  const snapshotTaken = useRef(false);
  const editElement = useCallback((id: string, updates: Partial<ReportElement>) => {
    const s = storeApi.getState();
    if (!snapshotTaken.current) {
      s.pushHistory();
      snapshotTaken.current = true;
    }
    s.updateElement(id, updates);
  }, [storeApi]);

  /** updateBand never records history; one undo step per burst of edits to the same fields. */
  const lastBandEdit = useRef({ key: "", at: 0 });
  const editBand = useCallback(
    (id: string, patch: Record<string, unknown>, discrete = false) => {
      const key = id + ":" + Object.keys(patch).sort().join(",");
      const now = Date.now();
      const s = storeApi.getState();
      if (discrete || key !== lastBandEdit.current.key || now - lastBandEdit.current.at >= 1000) s.pushHistory();
      lastBandEdit.current = { key, at: now };
      s.updateBand(id, patch as never);
    },
    [storeApi],
  );
  const updateBandExpr = useCallback(
    (id: string, u: { expressions?: Record<string, string> }) => editBand(id, u),
    [editBand],
  );

  const selectedElement = selectedElementIds.length === 1 ? report.elements[selectedElementIds[0]] : null;
  const currentBand =
    report.bands.find((b) => b.id === pickedBandId) ??
    report.bands.find((b) => b.elements.some((eid) => selectedElementIds.includes(eid)));
  const ps = report.pageSettings;
  const overlay: OverlaySettings = { enabled: false, src: "", opacity: 0.3, printOnly: false, ...report.overlay };
  const updateOverlay = (patch: Partial<OverlaySettings>) => storeApi.getState().updateOverlay(patch);
  const page = (settings: Parameters<ReturnType<typeof storeApi.getState>["updatePageSettings"]>[0]) =>
    storeApi.getState().updatePageSettings(settings);

  const typeLabel = (type: string) => (t.elementTypes as Record<string, string>)[type] || type;

  const PAPER_PRESETS = [
    { label: `A4 ${t.props.portrait}`, w: 794, h: 1123 },
    { label: `A4 ${t.props.landscape}`, w: 1123, h: 794 },
    { label: `A3 ${t.props.portrait}`, w: 1123, h: 1587 },
    { label: "Letter", w: 816, h: 1056 },
    { label: `${t.props.thermal} 80mm`, w: 302, h: 600 },
    { label: `${t.props.thermal} 58mm`, w: 220, h: 600 },
  ];

  const marginFields = [
    ["marginTop", t.props.marginTop],
    ["marginBottom", t.props.marginBottom],
    ["marginLeft", t.props.marginLeft],
    ["marginRight", t.props.marginRight],
  ] as const;

  // --- band view helpers ---
  const bandName = (type: string) => (t.bands as Record<string, string>)[type] || type;
  const patchBand = (patch: Record<string, unknown>, discrete = false) => {
    if (currentBand) editBand(currentBand.id, patch, discrete);
  };
  const bandFlag = (key: "newPageBefore" | "newPageAfter" | "repeatOnEveryPage", v: boolean) => patchBand({ [key]: v }, true);
  const onAddBand = (sel: HTMLSelectElement) => {
    if (sel.value) {
      storeApi.getState().addBand(sel.value as BandType);
      sel.value = "";
    }
  };
  const bandFlags = [
    ["newPageBefore", t.props.newPageBefore],
    ["newPageAfter", t.props.newPageAfter],
    ["repeatOnEveryPage", t.props.repeatOnEveryPage],
  ] as const;

  /** Object selector value: 'page', 'bands' or 'el:<id>'. */
  const objectValue =
    activeView === "page" ? "page"
    : activeView === "band" ? "bands"
    : selectedElement ? `el:${selectedElement.id}`
    : "multi";

  const onObjectChange = (value: string) => {
    const s = storeApi.getState();
    if (value === "page" || value === "bands") {
      s.clearSelection();
      setView(value === "page" ? "page" : "band");
    } else if (value.startsWith("el:")) {
      s.selectElement(value.slice(3));
      setView("element");
    }
  };

  /** Elements in band order so the selector reads top to bottom like the page. */
  const orderedElements = report.bands.flatMap((b) => b.elements.map((id) => report.elements[id]).filter(Boolean));

  // Search / A-Z pass over the rendered rows: after every render, and again
  // whenever a row subtree changes through its own state.
  useLayoutEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    const run = () => applyPropGridFilter(root, query, sortMode === "alpha", locale);
    run();
    const observer = new MutationObserver(run);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  });

  const searching = query.trim() !== "";
  const forceOpen = searching || sortMode === "alpha";

  return (
    <ForceOpenContext.Provider value={forceOpen}>
      <div className={`property-panel${sortMode === "alpha" ? " prop-alpha" : ""}`}>
        <div className="prop-header">
          <div className="prop-title">{t.designer.properties}</div>
          <select className="prop-object-select" value={objectValue} aria-label={t.designer.properties}
            onChange={(e) => onObjectChange(e.target.value)}>
            {objectValue === "multi" && (
              <option value="multi" disabled>{t.status.selected(selectedElementIds.length)}</option>
            )}
            <option value="page">{`${activePageName} : ${t.props.tabPage}`}</option>
            <option value="bands">{t.props.bandManagement}</option>
            {orderedElements.length > 0 && (
              <optgroup label={t.ribbon.elements}>
                {orderedElements.map((el) => (
                  <option key={el.id} value={`el:${el.id}`}>{`${el.name} : ${typeLabel(el.type)}`}</option>
                ))}
              </optgroup>
            )}
          </select>
          <div className="prop-toolbar">
            <div className="prop-search">
              <Icon name="search" size={14} />
              <input type="text" className="prop-search-input" value={query}
                placeholder={t.props.searchPlaceholder} aria-label={t.props.searchPlaceholder}
                onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="prop-sort-toggle">
              <button type="button" className={sortMode === "category" ? "active" : ""}
                aria-pressed={sortMode === "category"} title={t.props.sortCategory} aria-label={t.props.sortCategory}
                onClick={() => setSortMode("category")}>
                <Icon name="category" size={14} />
              </button>
              <button type="button" className={sortMode === "alpha" ? "active" : ""}
                aria-pressed={sortMode === "alpha"} title={t.props.sortAlpha} aria-label={t.props.sortAlpha}
                onClick={() => setSortMode("alpha")}>
                <Icon name="sortAlpha" size={14} />
              </button>
            </div>
          </div>
        </div>
        <div ref={contentRef} className="prop-content">
          {/* element view */}
          {activeView === "element" && (
            selectedElement ? (
              <ElementProperties element={selectedElement} onUpdate={editElement} />
            ) : (
              <div className="prop-empty">
                <div className="prop-empty-icon">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--c-text-dim)" strokeWidth="1.5">
                    <path d="M4 4h16v16H4z" /><path d="M4 4l16 16" />
                  </svg>
                </div>
                <div>{t.props.emptyHint}</div>
              </div>
            )
          )}

          {/* band view */}
          {activeView === "band" && (
            <div className="prop-sections">
              <PropSection title={t.props.bandManagement}>
                <div className="band-list">
                  {report.bands.map((b) => (
                    <div key={b.id} className={`band-item${b.id === currentBand?.id ? " active" : ""}`} style={b.type === "detail" ? { flexWrap: "wrap", rowGap: 6 } : undefined}>
                      <div className="band-item-info" role="button" tabIndex={0}
                        aria-current={b.id === currentBand?.id ? "true" : undefined}
                        onClick={() => setPickedBandId(b.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setPickedBandId(b.id);
                          }
                        }}>
                        <span className="band-item-type">{bandName(b.type)}</span>
                        <span className="band-item-height">{formatLength(b.height, rulerUnit)}{rulerUnit}</span>
                      </div>
                      <div className="band-item-actions">
                        <LengthInput value={b.height} onChange={(px) => storeApi.getState().updateBand(b.id, { height: px })} />
                        <label className="prop-switch-sm">
                          <input type="checkbox" checked={b.visible}
                            onChange={(e) => storeApi.getState().updateBand(b.id, { visible: e.target.checked })} />
                          <span className="switch-slider-sm" />
                        </label>
                        {b.type !== "data" && (
                          <button className="band-remove-btn" onClick={() => storeApi.getState().removeBand(b.id)}>×</button>
                        )}
                      </div>
                      {b.type === "detail" && <DetailBandBinding band={b} />}
                    </div>
                  ))}
                </div>
                <div className="band-add">
                  <select className="prop-select" onChange={(e) => onAddBand(e.target)}>
                    <option value="">{t.props.addBandPlaceholder}</option>
                    {BAND_TYPES.map((bt) => <option key={bt} value={bt}>{t.bands[bt]}</option>)}
                  </select>
                </div>
              </PropSection>

              {currentBand && (
                <PropSection title={t.props.currentBand}>
                  <ExprProvider target={currentBand} onUpdate={updateBandExpr}>
                    <PropRow label={t.props.bandHeight} bind="height">
                      <LengthInput value={currentBand.height} onChange={(px) => patchBand({ height: px })} />
                    </PropRow>
                    <PropRow label={t.props.bgColor} bind="backgroundColor">
                      <input type="color" className="prop-color" value={currentBand.backgroundColor}
                        onChange={(e) => patchBand({ backgroundColor: e.target.value })} />
                    </PropRow>
                    <PropRow label={t.props.visible} bind="visible">
                      <PropSwitch checked={currentBand.visible} onChange={(v) => patchBand({ visible: v }, true)} />
                    </PropRow>
                  </ExprProvider>
                  <PropRow label={t.props.groupExpression}>
                    <input type="text" className="prop-input" value={currentBand.groupExpression || ""}
                      placeholder={t.props.groupExpressionPlaceholder}
                      onChange={(e) => patchBand({ groupExpression: e.target.value })} />
                  </PropRow>
                  {bandFlags.map(([key, label]) => (
                    <PropRow key={key} label={label}>
                      <PropSwitch checked={currentBand[key] || false} onChange={(v) => bandFlag(key, v)} />
                    </PropRow>
                  ))}
                  {currentBand.type === "data" && (
                    <PropRow label={t.props.dataSource}>
                      <select className="prop-select" value={currentBand.dataSourceId || ""}
                        onChange={(e) => patchBand({ dataSourceId: e.target.value || undefined }, true)}>
                        <option value="">{t.props.unbound}</option>
                        {/* a second data band usually loops an extra query (dataset) source */}
                        {report.dataSources.map((ds) => (
                          <option key={ds.id} value={ds.id}>
                            {/* ds.data is design-time sample data; live sources load it only at preview, so 0 would mislead. */}
                            {ds.data?.length ? `${ds.name} (${t.props.rowsCount(ds.data.length)})` : ds.name}
                          </option>
                        ))}
                      </select>
                    </PropRow>
                  )}
                  <BandConditions key={currentBand.id} band={currentBand} onPatch={patchBand} />
                </PropSection>
              )}
            </div>
          )}

          {/* page view */}
          {activeView === "page" && (
            <div className="prop-sections">
              <PropSection title={t.props.pageSettings}>
                <PropRow label={t.props.orientation}>
                  <div className="prop-toggle-group">
                    <button className={`toggle-btn ${ps.width <= ps.height ? "active" : ""}`}
                      onClick={() => page({ orientation: "portrait" })}>{t.props.portrait}</button>
                    <button className={`toggle-btn ${ps.width > ps.height ? "active" : ""}`}
                      onClick={() => page({ orientation: "landscape" })}>{t.props.landscape}</button>
                  </div>
                </PropRow>
                <PropRow label={t.props.paperWidth}>
                  <LengthInput value={ps.width} onChange={(px) => page({ width: px })} />
                  <span className="prop-unit">{rulerUnit}</span>
                </PropRow>
                <PropRow label={t.props.paperHeight}>
                  <LengthInput value={ps.height} onChange={(px) => page({ height: px })} />
                  <span className="prop-unit">{rulerUnit}</span>
                </PropRow>
                <div className="prop-divider" />
                <div className="prop-grid-4">
                  {marginFields.map(([key, label]) => (
                    <div key={key} className="prop-field">
                      <label>{label}</label>
                      <LengthInput value={ps[key]} onChange={(px) => page({ [key]: px })} />
                    </div>
                  ))}
                </div>
                <PropRow label={t.props.columnCount}>
                  <input type="number" className="prop-input-sm" value={ps.columns} min={1}
                    onChange={(e) => page({ columns: Number(e.target.value) })} />
                </PropRow>
                <PropRow label={t.props.columnGap}>
                  <LengthInput value={ps.columnGap} onChange={(px) => page({ columnGap: px })} />
                  <span className="prop-unit">{rulerUnit}</span>
                </PropRow>
              </PropSection>
              <PropSection title={t.props.paperPresets}>
                <div className="preset-grid">
                  {PAPER_PRESETS.map((preset, i) => (
                    <button key={i} className="preset-btn"
                      onClick={() => page({ width: preset.w, height: preset.h, orientation: preset.w > preset.h ? "landscape" : "portrait" })}>
                      {preset.label}
                    </button>
                  ))}
                </div>
              </PropSection>
              <PropSection title={t.props.overlay}>
                <PropRow label={t.props.overlayEnabled}>
                  <PropSwitch checked={overlay.enabled} onChange={(v) => updateOverlay({ enabled: v })} />
                </PropRow>
                <PropRow label={t.props.overlayImage}>
                  <input type="text" className="prop-input" value={overlay.src} disabled={!overlay.enabled}
                    placeholder={t.props.imageUrlPlaceholder}
                    onChange={(e) => updateOverlay({ src: e.target.value })} />
                </PropRow>
                <PropRow label={t.props.overlayOpacity}>
                  <input type="range" min={0} max={1} step={0.05} value={overlayOpacity(overlay)}
                    disabled={!overlay.enabled} aria-label={t.props.overlayOpacity}
                    onChange={(e) => updateOverlay({ opacity: Number(e.target.value) })} />
                  <span className="prop-unit">{Math.round(overlayOpacity(overlay) * 100)}%</span>
                </PropRow>
                <PropRow label={t.props.overlayPrintOnly}>
                  <PropSwitch checked={overlay.printOnly} onChange={(v) => updateOverlay({ printOnly: v })} />
                </PropRow>
              </PropSection>
            </div>
          )}

          {searching && <div className="prop-nomatch">{t.props.noMatch}</div>}
        </div>
      </div>
    </ForceOpenContext.Provider>
  );
}
