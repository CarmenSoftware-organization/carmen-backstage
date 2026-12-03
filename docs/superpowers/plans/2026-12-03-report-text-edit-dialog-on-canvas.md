# Edit text dialog from the canvas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Double-clicking a text item, or choosing right-click → "Edit text…", opens the existing `TextEditorDialog`. The inline contentEditable editor is removed.

**Architecture:** A store field `textEditorElementId` replaces `editingElementId`. `Canvas` mounts one `TextEditorDialog` and drives it from that field. Double-click and the new context-menu item both call `openTextEditor(id)`.

**Tech Stack:** React + TypeScript, zustand-style designer store, in-tree `src/carmenReportDesigner`.

**Spec:** `docs/superpowers/specs/2026-12-03-report-text-edit-dialog-on-canvas-design.md`

## Global Constraints

- The user's standing preference is to skip test-writing steps. Gate each task on `bun run typecheck` and `bunx eslint <touched files>`, and keep the existing `bunx vitest run src/carmenReportDesigner` green.
- Don't change `TextEditorDialog.tsx` or table cells (`TableEditor.tsx`).
- The right-click menu keeps every existing item. "Edit text…" is added in front of them.
- i18n key: `contextMenu.editText`. en `"Edit text…"`, th `"แก้ไขข้อความ…"`.
- Locked text: double-click does nothing, and the menu item is rendered `disabled`.
- The engine (`src/carmenReportDesigner/engine/`) is untouched, so `check:report-engine` is not needed.

## Review Focus

1. Right-click a text item while several items are selected. Only the right-clicked item's content changes.
2. Undo after OK. One Ctrl+Z restores the previous content, and Cancel leaves no history entry.
3. Opening a second text item after the first. The dialog shows the second item's content, not the first item's draft (key by id).
4. The element is deleted, or the report reloads or enters preview, while the id is set. The dialog doesn't open on a missing element, and the id is reset.
5. Double-click on a non-text element (image, table, barcode) does nothing new.

---

### Task 1: Store field + remove inline editor

**Files:**
- Modify: `src/carmenReportDesigner/store/designerState.ts` (state ~L232, action type ~L309, init ~L345, resets ~L493/549/646/1000/1014, setter ~L1001)
- Modify: `src/carmenReportDesigner/lib/components/Elements/ElementRenderer.tsx:59-78` (and wherever `isEditing` is passed down)
- Modify: `src/carmenReportDesigner/lib/components/Elements/TextContent.tsx` (delete `TextEditor` L59-~110, the `isEditing` prop and branch L150-162)

**Interfaces:**
- Produces: state `textEditorElementId: string | null`; action `openTextEditor: (id: string | null) => void`.

- [ ] **Step 1:** In `designerState.ts`, rename `editingElementId` → `textEditorElementId` and `setEditingElementId` → `openTextEditor` everywhere. Every reset that set `editingElementId: null` now sets `textEditorElementId: null`.
- [ ] **Step 2:** In `ElementRenderer.tsx`, `onDoubleClick` → for `element.type === "text" && !element.locked`, call `storeApi.getState().openTextEditor(element.id)`. Don't call `pushHistory` here. Remove `isEditing` and its uses (`showHandles`, the `onMouseDown` guard, the prop to `TextContent`).
- [ ] **Step 3:** In `TextContent.tsx`, delete `function TextEditor`, the `isEditing` prop, its `useShrinkToFit` term and the `if (isEditing)` return. Drop imports that become unused.
- [ ] **Step 4:** Run `bun run typecheck` and expect no errors. `grep -rn "editingElementId\|isEditing" src/carmenReportDesigner` should find no match except unrelated `TableEditor` local state.
- [ ] **Step 5:** Commit: `refactor(report-designer): replace inline text edit state with textEditorElementId`

### Task 2: Dialog mount + context-menu item

**Files:**
- Modify: `src/carmenReportDesigner/lib/components/Canvas/Canvas.tsx` (~L440, beside `<ContextMenu>`)
- Modify: `src/carmenReportDesigner/lib/components/ContextMenu/ContextMenu.tsx` (element branch, ~L81)
- Modify: `src/carmenReportDesigner/i18n/en.ts` (~L135), `src/carmenReportDesigner/i18n/th.ts` (~L62)

**Interfaces:**
- Consumes: `textEditorElementId`, `openTextEditor` (Task 1); `TextEditorDialog({ open, onOpenChange, value, onSave })`; store `pushHistory()`, `updateElement(id, updates)`.

- [ ] **Step 1:** Add `editText` to `contextMenu` in en (`"Edit text…"`) and th (`"แก้ไขข้อความ…"`).
- [ ] **Step 2:** In `Canvas.tsx`, select `textEditorElementId` plus the matching element. Render `<TextEditorDialog key={id} open value={el.content} …>` only when the element exists, has `type === "text"`, and `!previewMode`. `onSave(v)` → `pushHistory()` then `updateElement(id, { content: v })`. `onOpenChange(false)` → `openTextEditor(null)`. If the id is set but the element is missing, reset the id to `null` (Review Focus 4).
- [ ] **Step 3:** In `ContextMenu.tsx`, look up the menu's element (`menu.elementId`). When it is text, render first `<button className="ctx-item" disabled={el.locked} onClick={withElement((id) => api.getState().openTextEditor(id))}><span className="ctx-icon">✎</span> {t.contextMenu.editText}</button>` followed by `<div className="ctx-sep" />`. If `.ctx-item:disabled` has no style yet, add `opacity: .45; cursor: default` in `ContextMenu.css`.
- [ ] **Step 4:** Run `bun run typecheck`, `bunx eslint src/carmenReportDesigner/lib/components/{Canvas,ContextMenu,Elements} src/carmenReportDesigner/i18n` and `bunx vitest run src/carmenReportDesigner`. Expect all clean or green.
- [ ] **Step 5:** Manual check on `bun run dev:dev`. Walk Review Focus 1–5 on a text item.
- [ ] **Step 6:** Commit: `feat(report-designer): double-click or right-click opens the Edit text dialog`
