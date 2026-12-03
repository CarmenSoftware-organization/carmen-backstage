# Report Designer: open the Edit text dialog from the canvas

Size: small change. Date: 2026-12-03.

## Intent
Users want to edit a text item's content from the canvas itself: double-click it,
or right-click → "Edit text…". Today the only way to reach the full editor
(`TextEditorDialog`: field tree, formula catalog, live check, Ctrl/⌘+Enter) is
the "…" button in the Properties panel. Double-click opens a plain inline
contentEditable without any of that. Opening the dialog on double-click matches
FastReport.

## Goals / non-goals
- Goal: double-click on a text item opens `TextEditorDialog` for it.
- Goal: the element context menu gets an "Edit text…" item for text items.
- Non-goal: table cells (`TableEditor` double-click) stay as they are.
- Non-goal: any change to the dialog itself.
- Anti-goal: losing Copy/Paste/Delete on right-click. The menu stays, with one item added.

## Approaches
- **A. One shared dialog driven by a store value (picked).** `textEditorElementId` lives in
  `designerState`. Double-click and the menu item set it, and one dialog mounted
  next to the canvas reads it. The inline editor is removed, because nothing could reach it any more.
- B. As A, but keep the inline editor code. Ruled out: unreachable code that still
  has to compile and follow store changes.
- C. Each element owns its own dialog state. Ruled out: the context menu is a separate
  component and can't open it.

## Design
- `store/designerState.ts`: replace `editingElementId` / `setEditingElementId` with
  `textEditorElementId` / `openTextEditor(id | null)`. Keep the same resets the old
  field had: `setActiveTool`, `setPreviewMode`, report load/new.
- `ElementRenderer.tsx` `onDoubleClick`: for an unlocked text element →
  `openTextEditor(element.id)`. Drop the `isEditing` branch, and `showHandles` no longer depends on it.
- `TextContent.tsx`: delete `TextEditor` and the `isEditing` path.
- `ContextMenu.tsx`: when the menu's element is a text item, the first item is
  "Edit text…" (i18n `t.contextMenu.editText`, en + th), followed by a separator. It is
  disabled when the element is locked. It edits the right-clicked element only, even with
  several selected.
- New mount (`Canvas.tsx`, beside `<ContextMenu>`): one `TextEditorDialog` that shows while
  `textEditorElementId` points at an existing text element. `value` = its `content`.
  OK → `pushHistory()` then `updateElement(id, { content })`, so one Ctrl+Z undoes it.
  Close → `openTextEditor(null)`. Key the dialog by element id so its draft resets per element.
- Locked text: double-click does nothing, and the menu item is greyed out.

## Left to the builder
- Exact menu icon and separator styling: follow the existing `ctx-*` classes.
- Whether to check `previewMode` again in the dialog mount. The menu already returns early in preview.
