/**
 * Right-click menu for the canvas. What it offers depends on the target:
 *  - element: clipboard, duplicate, z-order, alignment (multi-select), delete
 *  - band: select its elements, add sibling bands, delete the band
 *  - canvas: paste and add bands
 * Closes on an outside mousedown or Escape, and after any action.
 */
import { useEffect, useRef } from "react";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import type { BandType } from "../../../types";
import type { DesignerState } from "../../../store/designerState";
import type { ContextMenuState } from "../ContextMenu/types";
import "../ContextMenu/ContextMenu.css";

export interface ContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
}

/** Bands the user may add from the menu. */
const ADDABLE_BAND_TYPES: BandType[] = ["groupHeader", "data", "detail", "groupFooter", "reportHeader", "reportFooter"];

type AlignMode = Parameters<DesignerState["alignElements"]>[0];

export function ContextMenu({ menu, onClose }: ContextMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const api = useDesignerStoreApi();
  const multiSelected = useDesignerStore((s) => s.selectedElementIds.length > 1);
  const menuElement = useDesignerStore((s) => (menu.elementId ? s.report.elements[menu.elementId] : undefined));
  const t = useT();
  const bandNames = t.bands as Record<string, string>;

  // Keep the latest onClose without re-attaching the document listeners.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  /** Run an action, then dismiss the menu. */
  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  const withElement = (fn: (id: string) => void) =>
    run(() => {
      if (menu.elementId) fn(menu.elementId);
    });

  const alignItems: [string, AlignMode, string][] = [
    ["left", "left", t.contextMenu.alignLeft],
    ["centerH", "centerH", t.contextMenu.alignCenterH],
    ["right", "right", t.contextMenu.alignRight],
    ["top", "top", t.contextMenu.alignTop],
    ["bottom", "bottom", t.contextMenu.alignBottom],
  ];

  const canAddBands = ADDABLE_BAND_TYPES.includes(menu.bandType as BandType);

  const selectAllInBand = () => {
    const s = api.getState();
    const band = s.report.bands.find((b) => b.id === menu.bandId);
    if (band && band.elements.length > 0) s.selectElement(band.elements);
  };

  return (
    <div ref={rootRef} className="context-menu" style={{ left: menu.x, top: menu.y }}>
      {menu.type === "element" && (
        <>
          {menuElement?.type === "text" && (
            <>
              <button className="ctx-item" disabled={menuElement.locked}
                onClick={withElement((id) => api.getState().openTextEditor(id))}>
                <span className="ctx-icon">✎</span> {t.contextMenu.editText}
              </button>
              <div className="ctx-sep" />
            </>
          )}
          <button className="ctx-item" onClick={run(() => api.getState().copySelected())}>
            <span className="ctx-icon">📋</span> {t.contextMenu.copy}
            <span className="ctx-shortcut">Ctrl+C</span>
          </button>
          <button className="ctx-item" onClick={run(() => api.getState().pasteElements())}>
            <span className="ctx-icon">📄</span> {t.contextMenu.paste}
            <span className="ctx-shortcut">Ctrl+V</span>
          </button>
          <button className="ctx-item" onClick={withElement((id) => api.getState().duplicateElement(id))}>
            <span className="ctx-icon">📑</span> {t.contextMenu.duplicate}
          </button>
          <div className="ctx-sep" />
          <button className="ctx-item" onClick={withElement((id) => api.getState().bringToFront(id))}>
            <span className="ctx-icon">⬆</span> {t.contextMenu.bringToFront}
          </button>
          <button className="ctx-item" onClick={withElement((id) => api.getState().sendToBack(id))}>
            <span className="ctx-icon">⬇</span> {t.contextMenu.sendToBack}
          </button>
          {multiSelected && (
            <>
              <div className="ctx-sep" />
              <div className="ctx-group-label">{t.contextMenu.align}</div>
              {alignItems.map(([key, mode, label]) => (
                <button key={key} className="ctx-item" onClick={run(() => api.getState().alignElements(mode))}>
                  {label}
                </button>
              ))}
            </>
          )}
          <div className="ctx-sep" />
          <button className="ctx-item danger" onClick={withElement((id) => api.getState().deleteElement(id))}>
            <span className="ctx-icon">🗑</span> {t.contextMenu.delete}
            <span className="ctx-shortcut">Del</span>
          </button>
        </>
      )}

      {menu.type === "band" && (
        <>
          <div className="ctx-group-label">
            {t.contextMenu.bandSuffix(bandNames[menu.bandType || ""] || menu.bandType || "")}
          </div>
          <button className="ctx-item" onClick={run(selectAllInBand)}>
            <span className="ctx-icon">☐</span> {t.contextMenu.selectAllInBand}
          </button>
          {canAddBands && (
            <>
              <div className="ctx-sep" />
              <div className="ctx-group-label">{t.contextMenu.addBand}</div>
              {ADDABLE_BAND_TYPES.map((bt) => (
                <button key={bt} className="ctx-item" onClick={run(() => api.getState().addBand(bt))}>
                  {bandNames[bt]}
                </button>
              ))}
            </>
          )}
          <div className="ctx-sep" />
          <button
            className="ctx-item danger"
            onClick={run(() => menu.bandId && api.getState().removeBand(menu.bandId))}
          >
            <span className="ctx-icon">🗑</span> {t.contextMenu.deleteBand}
          </button>
        </>
      )}

      {menu.type === "canvas" && (
        <>
          <button className="ctx-item" onClick={run(() => api.getState().pasteElements())}>
            <span className="ctx-icon">📄</span> {t.contextMenu.paste}
            <span className="ctx-shortcut">Ctrl+V</span>
          </button>
          <div className="ctx-sep" />
          <div className="ctx-group-label">{t.contextMenu.addBand}</div>
          {ADDABLE_BAND_TYPES.map((bt) => (
            <button key={bt} className="ctx-item" onClick={run(() => api.getState().addBand(bt))}>
              {bandNames[bt]}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
