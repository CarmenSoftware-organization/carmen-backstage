---
title: "Double-click on a designer text item opens the Edit text dialog; inline editing was removed, and the dialog must not sit inside the canvas"
author: Thammanoon
date: 2026-12-03
branch: feature/report-text-edit-dialog-on-canvas
cost: { minutes: 1, tokens: 2194 }
id: l-b84f3644
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/lib/components/Canvas/CanvasTextEditor.tsx
---

## Decided
2026-12-03, user picked: double-click on a text item opens TextEditorDialog (FastReport-style), and right-click adds "Edit text…" at the top of the existing menu. Inline contentEditable editing was removed because nothing else could reach it. One dialog is driven by the store's `textEditorElementId` / `openTextEditor(id)`.

## Tried and ruled out
Keeping the inline editor code alongside the dialog: it would be unreachable but still have to compile and follow store changes.
Right-click opening the dialog directly: it would cost text items their Copy/Paste/Delete menu.

## Watch out
Don't mount the dialog inside `.canvas-container`. React synthetic events bubble through portals, so a right-click inside the portalled Radix dialog reached Canvas's onContextMenu. That called preventDefault, which killed the native paste menu, and opened the designer's canvas menu behind the dialog. The browser check found `.context-menu` present after right-clicking the textarea.

In the code: `src/carmenReportDesigner/lib/components/Canvas/CanvasTextEditor.tsx` is rendered from `Designer/Designer.tsx` (after `<StatusBar />`), not from `Canvas.tsx`. The same trap applies to any dialog rendered as a child of an element that has its own onContextMenu, onMouseDown or onKeyDown.
