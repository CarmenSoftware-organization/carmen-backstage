/**
 * Report explorer tree: Report > Bands > Elements (top-most first
 * inside each band). Click to select, collapse bands, toggle visibility/lock,
 * and re-order the selected element in the stacking order.
 */
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { Icon, type IconName } from "../icons";
import { ELEMENT_TOOLS } from "../tools";
import type { BandType } from "../../../types";
import "../LayerPanel/LayerPanel.css";

/** Element type -> icon, taken from the shared tool list. */
const ICON_BY_TYPE = new Map<string, IconName>(ELEMENT_TOOLS.map((tool) => [tool.type, tool.icon]));

/** Band type -> colour family (mirrors .band-type-tag in Canvas.css). */
const FAMILY_BY_BAND: Record<BandType, "report" | "page" | "group" | "data"> = {
  title: "report", reportHeader: "report", reportFooter: "report",
  pageHeader: "page", pageFooter: "page",
  groupHeader: "group", groupFooter: "group",
  data: "data", detail: "data",
};

export function LayerPanel() {
  const api = useDesignerStoreApi();
  const t = useT();
  const report = useDesignerStore((s) => s.report);
  const selectedIds = useDesignerStore(useShallow((s) => s.selectedElementIds));
  /** Bands the user folded; everything starts expanded. */
  const [folded, setFolded] = useState<Set<string>>(() => new Set());

  const flipBand = (id: string) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const total = Object.keys(report.elements).length;
  const soleSelection = selectedIds.length === 1 ? selectedIds[0] : null;
  const isSelected = (id: string) => selectedIds.includes(id);

  /** Per-band view model: open state and members, top-most first. */
  const bands = report.bands.map((band) => {
    // A band that holds the selection stays open regardless of folding.
    const holdsSelection = band.elements.some((id) => selectedIds.includes(id));
    const open = holdsSelection || !folded.has(band.id);
    const members = band.elements
      .map((id) => report.elements[id])
      .filter(Boolean)
      .sort((a, b) => b.zOrder - a.zOrder);
    const label = t.bands[band.type] ?? band.type;
    return { band, open, members, label };
  });

  return (
    <div className="layer-panel">
      <div className="layer-header">
        <span className="layer-title">{t.layers.title}</span>
        <span className="layer-count">{total}</span>
      </div>
      <div className="layer-list" role="tree" aria-label={t.layers.title}>
        <div role="treeitem" aria-level={1} aria-expanded="true" aria-selected="false">
          <div className="layer-node layer-root">
            <Icon name="page" size={14} />
            <span className="layer-name">{report.name || t.layers.report}</span>
          </div>
          <div role="group">
            {bands.map(({ band, open, members, label }) => (
              <div key={band.id} role="treeitem" aria-level={2} aria-expanded={open} aria-selected="false">
                <div className="layer-node layer-band" data-band-family={FAMILY_BY_BAND[band.type] ?? "report"}>
                  <button
                    type="button"
                    className="layer-toggle"
                    aria-expanded={open}
                    title={open ? t.layers.collapse : t.layers.expand}
                    aria-label={`${open ? t.layers.collapse : t.layers.expand}: ${label}`}
                    onClick={() => flipBand(band.id)}
                  >
                    <Icon name={open ? "chevronDown" : "chevronRight"} size={12} />
                  </button>
                  <span className="layer-band-marker" aria-hidden="true" />
                  <span className="layer-name">{label}</span>
                  <span className="layer-band-count">{members.length}</span>
                </div>
                {open ? (
                  <div role="group">
                    {members.length === 0 ? <div className="layer-empty">{t.layers.emptyBand}</div> : null}
                    {members.map((el) => (
                      <div
                        key={el.id}
                        role="treeitem"
                        aria-level={3}
                        aria-selected={isSelected(el.id)}
                        className={`layer-node layer-item${isSelected(el.id) ? " selected" : ""}`}
                        onClick={() => api.getState().selectElement(el.id)}
                      >
                        <span className="layer-icon">
                          <Icon name={ICON_BY_TYPE.get(el.type) ?? "select"} size={14} />
                        </span>
                        <span className="layer-name">{el.name || el.type}</span>
                        <div className="layer-actions">
                          <button
                            type="button"
                            className="layer-action-btn"
                            title={el.visible ? t.layers.hide : t.layers.show}
                            aria-label={el.visible ? t.layers.hide : t.layers.show}
                            aria-pressed={!el.visible}
                            onClick={(e) => {
                              e.stopPropagation();
                              api.getState().updateElement(el.id, { visible: !el.visible });
                            }}
                          >
                            <Icon name={el.visible ? "preview" : "eyeOff"} size={13} />
                          </button>
                          <button
                            type="button"
                            className="layer-action-btn"
                            title={el.locked ? t.layers.unlock : t.layers.lock}
                            aria-label={el.locked ? t.layers.unlock : t.layers.lock}
                            aria-pressed={el.locked}
                            onClick={(e) => {
                              e.stopPropagation();
                              api.getState().updateElement(el.id, { locked: !el.locked });
                            }}
                          >
                            <Icon name={el.locked ? "lock" : "unlock"} size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Stacking controls only make sense for exactly one selected element. */}
      {soleSelection ? (
        <div className="layer-order-actions">
          <button className="layer-order-btn" title={t.layers.moveUp} aria-label={t.layers.moveUp} onClick={() => api.getState().moveLayerUp(soleSelection)}><Icon name="arrowUp" size={14} /></button>
          <button className="layer-order-btn" title={t.layers.moveDown} aria-label={t.layers.moveDown} onClick={() => api.getState().moveLayerDown(soleSelection)}><Icon name="arrowDown" size={14} /></button>
          <button className="layer-order-btn" title={t.layers.toFront} aria-label={t.layers.toFront} onClick={() => api.getState().bringToFront(soleSelection)}><Icon name="toFront" size={14} /></button>
          <button className="layer-order-btn" title={t.layers.toBack} aria-label={t.layers.toBack} onClick={() => api.getState().sendToBack(soleSelection)}><Icon name="toBack" size={14} /></button>
        </div>
      ) : null}
    </div>
  );
}
