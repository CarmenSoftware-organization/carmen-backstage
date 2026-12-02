---
title: "FastReport gap matrix ranks gaps by how many real FRX templates on DEV use each feature, not by FastReport's full feature list"
author: Thammanoon
date: 2026-12-02
branch: docs/report-designer-fastreport-gap-matrix
cost: { minutes: 20, tokens: 318292 }
id: l-625bf517
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-12-02-report-designer-fastreport-gap-matrix.md
  - docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md
  - src/utils/reportTemplateBulkConvert.ts
  - scripts/frx-usage-tally.ts
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/engine/reportRenderer.ts
---

## Decided
2026-12-02, user picked a hybrid: FastReport's feature categories form the skeleton, but each row carries the number of real FastReport templates on DEV that use it, and priority (P0/P1/P2/Won't do) follows that count. Purpose is roadmap planning, not a marketing comparison.
2026-12-02: for the FastReport comparison, commercial-vs-open-source feature facts are taken from the COMPARISON table on the GitHub-hosted FastReport docs, and Online Designer facts from the live demo's DOM.
2026-12-02, user picked: close the FastReport gap-matrix doc first (without DEV usage counts), then fix the 14 "settable in the designer but ignored by the PDF" bugs as their own spec/plan on a separate branch.

## Tried and ruled out
- Catalogue-only (every FastReport feature): hundreds of rows Carmen never uses (C# scripting, 30 chart kinds, 20 exports), impossible to rank.
- Usage-only: templates don't record designer UX (undo, multi-select, wizards), so those rows are judged from the online demo instead.
- fastreport.com manual and product pages: return a parked-domain "may be for sale" page (HTTP 200), no content.
- read_page / page text on the demo: empty, because the designer lives in a same-origin iframe.
- Fixing them on the docs branch: would mix a doc PR with engine + golden changes that also need a re-vendored report-render for micro-report.

## Watch out
- DEV access is GET-only; template content never goes into git or the doc, only counts.
- The online demo shows less than FastReport .NET desktop; rows must say "demo" vs ".NET only".

In the code: spec docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md, plan docs/superpowers/plans/2026-12-02-report-designer-fastreport-gap-matrix.md; fetch query mirrors src/utils/reportTemplateBulkConvert.ts:43 (template_format 'fastreport').
- The demo's Preview tab renders blank (no server render), so viewer features can't be checked there.
- GitHub docs describe FastReport Open Source; .NET-only items (PDF/XLSX/DOCX export, Dialogs, Chart, RichText) are only known from the COMPARISON table.

In the code: docs https://fastreports.github.io/FastReport.Documentation/COMPARISON.html ; demo DOM via document.querySelector('iframe').contentDocument on https://demo.fast-report.com/net-core/designer ; usage tally script scripts/frx-usage-tally.ts.
- The canvas preview looks right for these, so a visual check in the designer does not prove the PDF is right — check the PDF.
- The 14: conditional formats (applyConditionalFormatting has no caller), multi-column (engine never reads pageSettings.columns), overlay/watermark, font family (PDF embeds Sarabun only), text vertical align, underline, text borders, rotation, rounded-rect radius, dashed/dotted lines, image fit, QR error level (fixed "M"), table repeatHeader, subreport (always the built-in placeholder template).

In the code: list with file:line refs in docs/report-designer/fastreport-gap-matrix.md section 1 (B1–B14); placeholder subreport src/carmenReportDesigner/engine/reportRenderer.ts:1050; conditional format src/carmenReportDesigner/engine/reportRenderer.ts:622.
