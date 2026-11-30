---
title: "Designer text boxes are a column flex box: vertical alignment drives justify-content, horizontal alignment drives text-align"
author: Thammanoon
date: 2026-11-30
branch: feature/report-designer-preview-fixes
cost: { minutes: 4, tokens: 31964 }
id: l-386fddbb
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/i18n/en.ts
  - src/carmenReportDesigner/i18n/th.ts
  - src/carmenReportDesigner/lib/components/PropertyPanel/DataPreviewDialog.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/DataSourcePanel.tsx
  - src/carmenReportDesigner/lib/components/PropertyPanel/PropertyPanel.css
  - src/carmenReportDesigner/core/reportCore.ts
  - src/carmenReportDesigner/lib/components/Designer/Designer.css
  - src/carmenReportDesigner/lib/components/Designer/Designer.tsx
  - src/carmenReportDesigner/lib/components/Canvas/Canvas.css
---

## Decided
2026-11-30: a designer text element is `display:flex; flex-direction:column; align-items:stretch`. verticalAlign maps to justify-content (top/middle/bottom moves text up/down) and horizontalAlign maps to text-align on a line box that spans the full width.

## Tried and ruled out
- Only adding `flex-direction: column`: text-align still did nothing, because `align-items: flex-start` shrinks the anonymous text item to its content width, so every text sat at the left.

## Watch out
- As a row flex box (the old CSS), verticalAlign "middle" centred every text horizontally in preview and in design mode, and horizontalAlign was ignored. It looked like "preview alignment is wrong" while the element styles were correct; check computed flex-direction / align-items first.
- With middle vertical alignment, a long expression in design mode now overflows above and below its box instead of to the right. Print is unaffected (the PDF engine lays text out on its own and never reads this CSS).

In the code: `.text-element-content` in src/carmenReportDesigner/lib/components/Canvas/Canvas.css; `layoutStyle()` in lib/components/Elements/TextContent.tsx sets justifyContent/textAlign.
