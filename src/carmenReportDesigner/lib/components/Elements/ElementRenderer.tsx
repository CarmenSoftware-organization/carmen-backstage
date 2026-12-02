/**
 * ElementRenderer: draws any report element (text, rectangle, line, image,
 * barcode, QR code, chart, table, subreport, crosstab).
 *
 * The outer component owns positioning, selection chrome, resize handles,
 * the lock/visibility state and the double-click-to-edit gesture; the
 * type-specific drawing is delegated to one small component per element
 * type. The same component serves design mode (raw content, handles) and
 * preview mode (expressions evaluated against a data row).
 */
import type { MouseEvent } from "react";
import type { ReportElement, RenderContext } from "../../../types";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { Icon } from "../icons";
import { getBinding } from "../Elements/elementHelpers";
import { TextContent } from "./TextContent";
import { RectangleContent } from "./RectangleContent";
import { LineContent } from "./LineContent";
import { ImageContent } from "./ImageContent";
import { BarcodeContent } from "./BarcodeContent";
import { QRCodeContent } from "./QRCodeContent";
import { ChartContent } from "./ChartContent";
import { TableContent } from "./TableContent";
import { SubreportContent } from "./SubreportContent";
import { CrossTabContent } from "./CrossTabContent";
import "../Elements/ElementRenderer.css";

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

export interface ElementRendererProps {
  element: ReportElement;
  isSelected: boolean;
  zoom: number;
  /** True for the paginated output, false while designing. */
  previewMode: boolean;
  dataRow?: Record<string, any>;
  renderContext?: RenderContext;
  onDragStart?: (ev: MouseEvent) => void;
  onResizeStart?: (handle: string, ev: MouseEvent) => void;
  onSelect?: (ev: MouseEvent) => void;
}

export function ElementRenderer({
  element,
  isSelected,
  previewMode,
  dataRow: bandRow,
  renderContext: bandContext,
  onDragStart,
  onResizeStart,
  onSelect,
}: ElementRendererProps) {
  // a flattened subreport element previews against its own child row
  const dataRow = element.boundContext ? element.boundRow : bandRow;
  const renderContext = element.boundContext ?? bandContext;
  const t = useT();
  const storeApi = useDesignerStoreApi();
  const isEditing = useDesignerStore((s) => s.editingElementId === element.id) && element.type === "text";
  const binding = getBinding(element);
  const showHandles = isSelected && !previewMode && !element.locked && !isEditing;

  // Hidden elements vanish from the output but stay (dimmed) while designing.
  if (!element.visible && previewMode) return null;

  const onMouseDown = (e: MouseEvent) => {
    if (!element.locked && !isEditing) onDragStart?.(e);
    onSelect?.(e);
  };

  const onDoubleClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (element.type === "text" && !element.locked) {
      const s = storeApi.getState();
      s.pushHistory();
      s.setEditingElementId(element.id);
    }
  };

  const onHandleDown = (handle: string, e: MouseEvent) => {
    e.stopPropagation();
    onResizeStart?.(handle, e);
  };

  let content;
  switch (element.type) {
    case "text":
      content = (
        <TextContent
          element={element}
          previewMode={previewMode}
          isEditing={isEditing}
          dataRow={dataRow}
          renderContext={renderContext}
        />
      );
      break;
    case "rectangle":
      content = <RectangleContent element={element} />;
      break;
    case "line":
      content = <LineContent element={element} />;
      break;
    case "image":
      content = (
        <ImageContent element={element} dataRow={dataRow} renderContext={renderContext} previewMode={previewMode} />
      );
      break;
    case "barcode":
      content = <BarcodeContent element={element} dataRow={dataRow} previewMode={previewMode} />;
      break;
    case "qrcode":
      content = <QRCodeContent element={element} dataRow={dataRow} previewMode={previewMode} />;
      break;
    case "chart":
      content = <ChartContent element={element} />;
      break;
    case "table":
      content = (
        <TableContent element={element} previewMode={previewMode} dataRow={dataRow} renderContext={renderContext} />
      );
      break;
    case "subreport":
      content = <SubreportContent element={element} dataRow={dataRow} previewMode={previewMode} />;
      break;
    case "crosstab":
      content = <CrossTabContent element={element} dataRow={dataRow} previewMode={previewMode} />;
      break;
    default:
      content = <div className="element-content">{t.renderer.unknownElement}</div>;
  }

  return (
    <div
      className={["report-element", isSelected ? "selected" : "", element.locked ? "locked" : ""].filter(Boolean).join(" ")}
      data-element-id={element.id}
      style={{
        left: `${element.x}px`,
        top: `${element.y}px`,
        width: `${element.width}px`,
        height: `${element.height}px`,
        transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
        zIndex: String(element.zOrder),
        opacity: element.visible ? "1" : "0.4",
      }}
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
    >
      {/* Shown on hover through CSS */}
      <div className="element-hover-border" />
      {isSelected && <div className="element-selection-border" />}

      <div className="element-content">{content}</div>

      {!previewMode && binding && (
        <div className="element-bound-badge" title={t.renderer.boundTo(binding.source)}>
          <Icon name="database" size={10} />
        </div>
      )}

      {showHandles &&
        HANDLES.map((handle) => (
          <div
            key={handle}
            className={["element-resize-handle", handle].join(" ")}
            onMouseDown={(e) => onHandleDown(handle, e)}
          />
        ))}
    </div>
  );
}
