# Carmen Report Designer vs FastReport — Gap Matrix (design)

Date: 2026-12-02 · Size: small (a document, no product code)

## Intent
Find what Carmen Report Designer (`src/carmenReportDesigner`) still lacks compared to
FastReport .NET Online Designer (https://demo.fast-report.com/net-core/designer), so the
team can plan a roadmap of what to build next. The output is a ranked gap list, not a
marketing comparison.

## Goals / non-goals / anti-goals
- **Goal:** a feature matrix where every row says Carmen status *and* how much it matters,
  ending in a prioritised gap list ready to turn into roadmap items.
- **Non-goal:** implementing any gap; benchmarking performance; pricing/licensing comparison.
- **Anti-goal:** a long list of FastReport features nobody at Carmen uses, with no ranking
  (that fails the roadmap purpose even if it is "complete").

## Approaches considered
- **A. Catalogue-driven** — every FastReport feature vs Carmen. Complete, but hundreds of
  irrelevant rows (C# scripting, 30 chart kinds, 20 export formats); hard to rank.
- **B. Usage-driven** — run the FRX→Carmen converter over real FRX templates on DEV, count
  which features are used and which convert lossily. Evidence-based ranking, but blind to
  designer UX (undo, multi-select, wizards) because templates don't record it.
- **C. Hybrid (picked by user)** — A's categories as the skeleton, trimmed to business-report
  features; each row carries B's usage count and a priority. Designer-UX rows are judged from
  the demo since B can't see them.

## Method
1. **Carmen inventory** — from code: element types, band types, data/expression features,
   formula functions, layout (multi-column, keep-together, page breaks, subreport), export
   (PDF engine, Viewer CSV/Excel), designer UX (ribbon, layer panel, data preview, text editor
   dialog, undo, etc.). Cite `file:line` for each "has it" claim.
2. **FastReport inventory** — drive the demo in a browser and read official FastReport .NET
   docs. Mark each feature as *in Online Designer demo* vs *FastReport .NET only (desktop)*.
3. **Usage evidence (read-only on DEV)** — fetch FRX templates from DEV report templates,
   parse each with the existing converter (`convert/frx`), tally per-feature usage counts and
   lossy/unsupported conversions. No writes to DEV.
4. **Rank** — P0 (used by real templates and missing/lossy), P1 (common business-report need
   or major designer-UX gap), P2 (nice to have), Won't do (with reason, e.g. C# scripting).

## Output
`docs/report-designer/fastreport-gap-matrix.md`:
- Summary: counts by status/priority, top 10 gaps.
- Matrix by category (Elements, Bands & layout, Data & parameters, Expressions & formatting,
  Export & output, Designer UX, Preview/Viewer, Interop/FRX). Columns:
  `Feature | FastReport (demo / .NET only) | Carmen (✅/🟡/❌ + file ref) | FRX templates using it | Priority | Note`.
- Ranked gap list (P0→P2) with a one-line scope per item, ready to become roadmap tickets.
- Appendix: method, template sample size, what could not be verified.

## Constraints
- DEV access is read-only; template content stays out of the doc except feature counts.
- Thai-facing roadmap: write the doc in Thai, feature names in English.

## Left to the builder
How to authenticate and pull templates from DEV (API vs DB), category trimming details, and
exact priority calls — each marked as the builder's call in the doc.
