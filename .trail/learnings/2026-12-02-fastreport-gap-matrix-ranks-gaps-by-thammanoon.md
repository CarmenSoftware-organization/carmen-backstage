---
title: "FastReport gap matrix ranks gaps by how many real FRX templates on DEV use each feature, not by FastReport's full feature list"
author: Thammanoon
date: 2026-12-02
branch: docs/report-designer-fastreport-gap-matrix
cost: { minutes: 3, tokens: 26203 }
id: l-625bf517
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-12-02-report-designer-fastreport-gap-matrix.md
  - docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md
  - src/utils/reportTemplateBulkConvert.ts
---

## Decided
2026-12-02, user picked a hybrid: FastReport's feature categories form the skeleton, but each row carries the number of real FastReport templates on DEV that use it, and priority (P0/P1/P2/Won't do) follows that count. Purpose is roadmap planning, not a marketing comparison.

## Tried and ruled out
- Catalogue-only (every FastReport feature): hundreds of rows Carmen never uses (C# scripting, 30 chart kinds, 20 exports), impossible to rank.
- Usage-only: templates don't record designer UX (undo, multi-select, wizards), so those rows are judged from the online demo instead.

## Watch out
- DEV access is GET-only; template content never goes into git or the doc, only counts.
- The online demo shows less than FastReport .NET desktop; rows must say "demo" vs ".NET only".

In the code: spec docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md, plan docs/superpowers/plans/2026-12-02-report-designer-fastreport-gap-matrix.md; fetch query mirrors src/utils/reportTemplateBulkConvert.ts:43 (template_format 'fastreport').
