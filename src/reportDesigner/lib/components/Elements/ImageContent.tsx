import { useEffect, useState, type DragEvent } from "react";
import type { ImageElement } from "../../../types";
import { evaluateExpression } from "../../../utils/elementFactory";
import { useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { formatImageSrc } from "../Elements/elementHelpers";

export interface ImageContentProps {
  element: ImageElement;
  dataRow?: any;
  renderContext?: any;
  previewMode?: boolean;
}

export function ImageContent({ element, dataRow, renderContext, previewMode }: ImageContentProps) {
  const t = useT();
  const storeApi = useDesignerStoreApi();

  // Dropping an image file onto the element stores it as a data URI.
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer?.files[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const s = storeApi.getState();
      s.pushHistory();
      s.updateElement(element.id, { src: ev.target?.result as string } as any);
    };
    reader.readAsDataURL(file);
  };

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const bound = (element as any).expression || element.dataField;
  const src =
    previewMode && bound
      ? formatImageSrc(String(evaluateExpression(bound, dataRow, renderContext) || ""))
      : formatImageSrc(element.src || "");

  // A broken source hides the image; a new source shows it again.
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div className="image-element-content" onDrop={onDrop} onDragOver={onDragOver}>
      {src ? (
        <img
          src={src}
          alt=""
          style={{
            objectFit: element.objectFit,
            width: "100%",
            height: "100%",
            display: failed ? "none" : undefined,
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="image-placeholder">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          <div style={{ fontSize: 10, marginTop: 4 }}>{t.renderer.dropImage}</div>
        </div>
      )}
    </div>
  );
}
