import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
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

/** Design-mode text: the content, a lone "{x}" shown as "[x]". */
function designText(el: TextElement): string {
  const content = el.content?.trim();
  if (content) return FIELD_REF.test(content) ? `[${cleanFieldName(content)}]` : el.content;
  return "";
}

/** Preview-only: money-like fields get 2 decimals, quantity-like fields group digits. */
function formatByFieldName(text: string, element: TextElement): string {
  const num = Number(text);
  if (isNaN(num) || text.trim() === "" || text.startsWith("[") || text.trim() === "0") {
    return text;
  }
  const ref = element.content || "";
  if (ref.trim().startsWith("=")) return text;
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

/**
 * Preview shrink-to-fit (autoShrink): from the set size, lower the node's font size by 0.5 while the text
 * overflows the box, never below min(autoShrinkMinSize, size). Writes the style directly (no state), so
 * there is no re-render loop and no flash. Mirrors fitFontSize in engine/pdf/text.ts.
 */
function useShrinkToFit(
  ref: RefObject<HTMLDivElement | null>,
  active: boolean,
  text: string,
  element: TextElement,
): void {
  const size = element.font?.size || 12;
  const min = element.autoShrinkMinSize ?? 6;
  const wrap = element.wordWrap !== false;
  // the exact value React's style prop writes (fontToCSS), so a reset leaves no trace
  const cssSize = `${element.font?.size}px`;
  const touched = useRef(false);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!active) {
      // never touch an element that does not shrink; undo our own write once when shrink is turned off
      if (touched.current) node.style.fontSize = cssSize;
      touched.current = false;
      return;
    }
    touched.current = true;
    node.style.fontSize = cssSize;
    const lo = Math.min(min > 0 ? min : size, size);
    const overflows = () =>
      node.scrollWidth > node.clientWidth || (wrap && node.scrollHeight > node.clientHeight);
    let z = size;
    while (z > lo && overflows()) {
      z = Math.max(lo, z - 0.5);
      node.style.fontSize = `${z}px`;
    }
  }, [ref, active, text, size, cssSize, min, wrap, element.width, element.height]);
}

export function TextContent({ element, previewMode, isEditing, dataRow, renderContext }: TextContentProps) {
  const t = useT();
  const boxRef = useRef<HTMLDivElement>(null);

  const resolved = previewMode
    ? evaluateExpression(element.expression || element.content || element.dataField || "", dataRow, renderContext, element.hideZeros === true ? { hideZeros: true } : undefined)
    : designText(element) || t.renderer.textPlaceholder;
  const text = String(resolved !== undefined && resolved !== null ? resolved : "");
  const displayText = previewMode ? formatByFieldName(text, element) : text;
  const filled = element.backgroundColor !== "transparent";
  useShrinkToFit(boxRef, previewMode && !isEditing && element.autoShrink === true, displayText, element);
  if (isEditing) return <TextEditor element={element} />;

  return (
    <div
      ref={boxRef}
      className="text-element-content"
      style={{ ...layoutStyle(element), backgroundColor: filled ? element.backgroundColor : undefined }}
    >
      {displayText}
    </div>
  );
}
