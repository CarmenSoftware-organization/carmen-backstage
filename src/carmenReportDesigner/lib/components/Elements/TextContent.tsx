import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { TextElement, RenderContext } from "../../../types";
import { fontToCSS, bordersToCSS, evaluateExpression } from "../../../utils/elementFactory";
import { useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { FIELD_REF, cleanFieldName } from "../Elements/elementHelpers";

export interface TextContentProps {
  element: TextElement;
  previewMode: boolean;
  isEditing: boolean;
  dataRow?: Record<string, any>;
  renderContext?: RenderContext;
}

/** Padding shorthand; a zero side falls back to the default (2px / 4px). */
function textPadding(p: TextElement["padding"]): string {
  return `${p?.top || 2}px ${p?.right || 4}px ${p?.bottom || 2}px ${p?.left || 4}px`;
}

/** Design-mode text: expression, then content ("{x}" shown as "[x]"), then field. */
function designText(el: TextElement): string {
  const expression = el.expression?.trim();
  if (expression) return expression;
  const content = el.content?.trim();
  if (content) return FIELD_REF.test(content) ? `[${cleanFieldName(content)}]` : el.content;
  const field = el.dataField?.trim();
  if (field) return `[${cleanFieldName(field)}]`;
  return "";
}

/** Preview-only: money-like fields get 2 decimals, quantity-like fields group digits. */
function formatByFieldName(text: string, element: TextElement): string {
  const num = Number(text);
  if (isNaN(num) || text.trim() === "" || text.startsWith("[") || text.trim() === "0") {
    return text;
  }
  const ref = element.content || element.dataField || "";
  if (/price|amount|Price|Amount|金额|单价/.test(ref)) {
    return num.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (/qty|Qty|数量/.test(ref)) {
    return num.toLocaleString("zh-CN");
  }
  return text;
}

function layoutStyle(el: TextElement): CSSProperties {
  return {
    ...fontToCSS(el.font),
    ...bordersToCSS(el.borders),
    justifyContent:
      el.verticalAlign === "middle" ? "center" : el.verticalAlign === "bottom" ? "flex-end" : "flex-start",
    textAlign: el.horizontalAlign,
    padding: textPadding(el.padding),
    wordBreak: el.wordWrap ? "break-word" : "normal",
    whiteSpace: el.wordWrap ? "pre-wrap" : "nowrap",
  };
}

/** Mounted only while editing, so the contenteditable's children are rendered once. */
function TextEditor({ element }: { element: TextElement }) {
  const storeApi = useDesignerStoreApi();
  const editRef = useRef<HTMLDivElement>(null);
  const committed = useRef(false); // guards the blur that follows a keyboard-driven commit
  const [initialContent] = useState(element.content);
  const filled = element.backgroundColor !== "transparent";

  // On entering edit mode: focus and select the whole text.
  useEffect(() => {
    const node = editRef.current;
    if (!node) return;
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);

  const commitEdit = () => {
    if (committed.current) return;
    committed.current = true;
    const s = storeApi.getState();
    if (editRef.current) {
      s.updateElement(element.id, { content: editRef.current.innerText } as any);
    }
    s.setEditingElementId(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Enter or Escape commits; Shift+Enter inserts a line break.
    if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
      e.preventDefault();
      commitEdit();
    }
    e.stopPropagation();
  };

  return (
    <div
      ref={editRef}
      contentEditable
      suppressContentEditableWarning
      className="text-element-content editing"
      style={{ ...layoutStyle(element), backgroundColor: filled ? element.backgroundColor : "#fff" }}
      onBlur={commitEdit}
      onKeyDown={onKeyDown}
    >
      {initialContent}
    </div>
  );
}

export function TextContent({ element, previewMode, isEditing, dataRow, renderContext }: TextContentProps) {
  const t = useT();
  if (isEditing) return <TextEditor element={element} />;

  const resolved = previewMode
    ? evaluateExpression(element.expression || element.content || element.dataField || "", dataRow, renderContext)
    : designText(element) || t.renderer.textPlaceholder;
  const text = String(resolved !== undefined && resolved !== null ? resolved : "");
  const displayText = previewMode ? formatByFieldName(text, element) : text;
  const filled = element.backgroundColor !== "transparent";

  return (
    <div
      className="text-element-content"
      style={{ ...layoutStyle(element), backgroundColor: filled ? element.backgroundColor : undefined }}
    >
      {displayText}
    </div>
  );
}
