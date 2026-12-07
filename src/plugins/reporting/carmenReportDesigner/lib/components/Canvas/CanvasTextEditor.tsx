/**
 * @file CanvasTextEditor.tsx
 * @description The Edit text dialog opened from the canvas (double-click on a text item, or the
 * context menu's "Edit text…"). One instance, driven by the store's `textEditorElementId`.
 */
import { useEffect } from "react";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { TextEditorDialog } from "../PropertyPanel/TextEditorDialog";

export function CanvasTextEditor() {
  const api = useDesignerStoreApi();
  const id = useDesignerStore((s) => s.textEditorElementId);
  const element = useDesignerStore((s) => (s.textEditorElementId ? s.report.elements[s.textEditorElementId] : undefined));
  const previewMode = useDesignerStore((s) => s.previewMode);
  const usable = !!element && element.type === "text" && !previewMode;

  // An id left pointing at a deleted or non-text element must not reopen the dialog later.
  useEffect(() => {
    if (id && !usable) api.getState().openTextEditor(null);
  }, [api, id, usable]);

  if (!id || !usable || element.type !== "text") return null;

  return (
    <TextEditorDialog
      key={id}
      open
      value={element.content}
      onOpenChange={(open) => {
        if (!open) api.getState().openTextEditor(null);
      }}
      onSave={(content) => {
        const s = api.getState();
        s.pushHistory();
        s.updateElement(id, { content });
      }}
    />
  );
}
