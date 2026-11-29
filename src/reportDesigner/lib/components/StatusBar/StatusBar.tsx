/**
 * Status bar: ruler unit picker, active page name and paper size, the
 * selected element's geometry, and the zoom controls.
 *
 * Geometry is stored as px at 96 DPI; this bar only converts for display,
 * using the same unit as the rulers.
 */
import { useShallow } from "zustand/react/shallow";
import { useT } from "../../i18n";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import type { RulerUnit } from "../../../store/designerState";
import { formatLength } from "../../../utils/units";
import { activePageNameOf } from "../../../utils/reportPages";
import { Icon } from "../icons";
import { useViewActions } from "../viewActions";
import "../StatusBar/StatusBar.css";

const UNITS: RulerUnit[] = ["cm", "mm", "px"];

export function StatusBar() {
  const t = useT();
  const api = useDesignerStoreApi();
  const { fitPageToWidth } = useViewActions();
  const report = useDesignerStore((s) => s.report);
  const selectedIds = useDesignerStore(useShallow((s) => s.selectedElementIds));
  const zoom = useDesignerStore((s) => s.zoom);
  const rulerUnit = useDesignerStore((s) => s.rulerUnit);

  const page = report.pageSettings;
  const pageName = activePageNameOf(report);
  const only = selectedIds.length === 1 ? report.elements[selectedIds[0]] : undefined;
  const percent = Math.round(zoom * 100);
  const fmt = (px: number) => formatLength(px, rulerUnit);
  const setZoom = (z: number) => api.getState().setZoom(z);

  return (
    <footer className="statusbar">
      <label className="statusbar-item statusbar-unit">
        <span className="visually-hidden">{t.status.unit}</span>
        <select
          value={rulerUnit}
          aria-label={t.status.unit}
          onChange={(e) => api.getState().setRulerUnit(e.target.value as RulerUnit)}
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>
      <span className="statusbar-sep" />
      <span className="statusbar-item">{pageName}</span>
      <span className="statusbar-item tabular statusbar-dim">
        {t.status.pageSize(fmt(page.width), fmt(page.height), rulerUnit)}
      </span>
      {selectedIds.length > 0 ? <span className="statusbar-sep" /> : null}
      {only ? (
        <span className="statusbar-item tabular statusbar-geom">
          <span>X {fmt(only.x)}</span>
          <span>Y {fmt(only.y)}</span>
          <span>W {fmt(only.width)}</span>
          <span>H {fmt(only.height)}</span>
        </span>
      ) : selectedIds.length > 1 ? (
        <span className="statusbar-item">{t.status.selected(selectedIds.length)}</span>
      ) : null}

      <span className="statusbar-spacer" />

      <button type="button" className="statusbar-btn" title={t.status.fitWidth} aria-label={t.status.fitWidth} onClick={fitPageToWidth}>
        <Icon name="fitWidth" size={15} />
      </button>
      <button type="button" className="statusbar-btn" title={t.status.actualSize} aria-label={t.status.actualSize} onClick={() => setZoom(1)}>
        <Icon name="actualSize" size={15} />
      </button>
      <span className="statusbar-sep" />
      <button type="button" className="statusbar-btn" title={t.options.zoomOut} aria-label={t.options.zoomOut} onClick={() => setZoom(zoom - 0.1)}>
        <Icon name="zoomOut" size={15} />
      </button>
      <input
        className="statusbar-zoom"
        type="range"
        min={10}
        max={300}
        step={5}
        value={percent}
        aria-label={t.status.zoomSlider}
        onChange={(e) => setZoom(Number(e.target.value) / 100)}
      />
      <button type="button" className="statusbar-btn" title={t.options.zoomIn} aria-label={t.options.zoomIn} onClick={() => setZoom(zoom + 0.1)}>
        <Icon name="zoomIn" size={15} />
      </button>
      <span className="statusbar-item tabular statusbar-pct">{percent}%</span>
    </footer>
  );
}
