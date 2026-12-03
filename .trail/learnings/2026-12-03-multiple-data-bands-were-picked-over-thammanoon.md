---
title: "Multiple data bands were picked over other report designer gaps, though no FastReport template needs them"
author: Thammanoon
date: 2026-12-03
branch: main
cost: { minutes: 1, tokens: 1712 }
id: l-0af51f1c
scope: repo
status: active
src: agent
touches:
  - src/carmenReportDesigner/engine/reportRenderer.ts
---

## Decided
2026-12-03, user decision: once the FastReport gap matrix P1 list held no item that real templates use, the user chose multiple data bands per report (gap matrix P1 #6) over the other open items. It serves new Carmen-format templates; every one of the 56 FRX templates on DEV has exactly one data band, so the converter gains nothing from it.

## Tried and ruled out
- Server-side Excel/CSV export (P1 #9 remainder): only worth it if a customer asks.
- Remaining PDF gaps (P1 #18: table cell align/borders, conditional-format borders, nested subreport): small, but Table is used by 0 templates.
- Pausing features to browser-verify the merged report PRs and push them to production.

## Watch out
The designer lets you add a second data band from the right-click menu, but the engine prints only the first and silently drops the rest — a bug even if the feature never ships. Group header/footer bands are matched to levels by groupExpression only, not to a data band, so with several data bands someone has to decide which band each group header/footer, detail band and Sort/Filter belongs to.

In the code: src/carmenReportDesigner/engine/reportRenderer.ts expandBands (`bands.find(b => b.type === "data")`), plus the same lookup for Excel/CSV columns, async pagination and subreport; lib/components/ContextMenu/ContextMenu.tsx ADDABLE_BAND_TYPES; convert/frx/bands.ts only warns on more than one DataBand. Engine changes need `bun run build:report-render` and a re-vendor into micro-report.
