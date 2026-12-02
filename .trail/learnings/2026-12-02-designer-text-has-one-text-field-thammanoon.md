---
title: "Designer text has one Text field: old expression and data field are folded into it when a report opens"
author: Thammanoon
date: 2026-12-02
branch: feature/report-designer-text-editor-dialog
cost: { minutes: 3, tokens: 24428 }
id: l-a865d260
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/convert/frx/printHeader.ts
  - src/carmenReportDesigner/lib/components/Elements/elementHelpers.ts
---

## Decided
2026-12-02, user picked "one Text field" (FastReport-style) over editing whichever field rendered or showing all three. Text elements and table cells keep only `content`; `expression` and `dataField` are folded into it when the designer loads a report, and the text editor popup edits that one field. The engine is not changed: it still reads `expression || content || dataField`, so templates nobody re-saved print the same, and micro-report needs no re-vendor.
Since text expressions are folded into `content` on load (and the FastReport converter writes formulas straight into `content`), any code that asked "is this text a formula?" by testing `el.expression` now silently gets "no". The test is `expression || content.trim() starts with "="`.

## Tried and ruled out
- Wrapping a bare data field like `Amount` as `{Amount}` while folding: the formula engine prints a bare name as literal text, so wrapping would change the printout. It moves verbatim.
- A one-shot database rewrite of every template: same end state but needs a run per environment and is hard to undo. Templates migrate when someone next saves them.

## Watch out
- `content` beginning with `=` is a formula. The preview's number-format heuristic (price/amount/qty) skips those, or converted templates would preview differently.
- The canvas drop handler binds `dataField` on image elements on purpose. Images, barcodes and QR codes keep their own `dataField`; only text and table cells use the single field.
- The dialog portals outside `.rd-root`; it stops keydown propagation (except Escape) so designer shortcuts don't fire while typing.

In the code: utils/normalizeTextFields.ts (called from loadReport in store/designerState.ts); lib/components/PropertyPanel/TextEditorDialog.tsx; converter writes `content` in convert/frx/elements.ts.
The final review found two such checks after the fold shipped on the branch: the converter's print-header placement measured the formula's source text as if it were printed text, and the design-mode "expression" badge disappeared. Neither is caught by typecheck, tests or `check:report-engine` (its goldens cover pagination only). When adding code that reads text elements, grep for `.expression` readers and treat "="-content the same way.

In the code: convert/frx/printHeader.ts textSpan; lib/components/Elements/elementHelpers.ts getBinding; preview number heuristic in TextContent.tsx / TableContent.tsx skips "="-content.
