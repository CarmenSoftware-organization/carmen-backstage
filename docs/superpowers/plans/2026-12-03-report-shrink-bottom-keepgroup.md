# Can shrink / Print on bottom / Keep group together Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Engine + FRX converter + designer support for `canShrink` (text, band), `printOnBottom` (report summary) and `keepGroupTogether` (group header).

**Architecture:** Three optional boolean keys on `Band`/`TextElement`, stored as `<Extra>` in the XML dialect (no attribute-table change → old parsers keep working). Layout applies shrink after growth; the paginator places a print-on-bottom summary at the page foot and breaks before a group that would split but fits a page.

**Tech Stack:** TypeScript engine (DOM-free, ES5-safe) in `src/carmenReportDesigner`, React designer, Bun scripts.

**Spec:** `docs/superpowers/specs/2026-12-03-report-shrink-bottom-keepgroup-design.md`

## Global Constraints
- Paths relative to `src/carmenReportDesigner/` unless they start with `docs/` or `scripts/`.
- `engine/`, `convert/`, `utils/` stay DOM-free and ES5-safe (match the file's existing style).
- **Do not add the new keys to `BAND_ATTRS`, `OPTIONAL_TYPED_KEYS` or `defaults.ts`** — they must serialize as `<Extra>`. `defaults.frozen.json` must not change.
- All three default off (absent = false). `bun run check:report-engine` must stay `28 fixtures, 0 failed` with **unchanged goldens** (never run `--update` / `--update-defaults`).
- **No new `*.test.ts` files and no TDD steps** (user rule). Verify with `bun run typecheck`, `bun run lint`, `bun run test`, `bun run check:report-engine`, plus scratchpad probes (scratchpad: `/private/tmp/claude-501/-Users-samutpra-GitHub-carmensoftware-organize-carmen-backstage/9f496fc5-94a9-43b2-a3cd-b48c7668817b/scratchpad/`).
- TH + EN strings in `i18n/en.ts` / `i18n/th.ts`. Band edits go through the panel's `editBand` (undoable).
- Branch `feature/report-shrink-bottom-keepgroup` (checked out at repo root). Commit per task, do not push. Do not touch `../micro-report`.

## Review Focus
1. Existing templates: any band/element without the new keys lays out exactly as before (goldens), including bands with `autoSize` text.
2. Print on bottom when the summary does not fit the room left: it moves to a new page and sits at that page's foot; page footer still prints; total page count stays consistent (TotalPages).
3. Keep group together with a group taller than one page: no infinite page-break loop; prints as today.
4. Can shrink on a band whose texts are all empty → height 0 and no blank gap, but `repeatOnEveryPage` / keep-with-next still behave (a 0-height band must not trigger an empty page).
5. XML round-trip: a report with the three keys survives `serializeReportXml` → `parseReportXml` unchanged, and the XML holds them as `<Extra>` (so an older parser accepts it).

---

### Task 1: Engine — types, layout shrink, print on bottom, keep group together

**Files:**
- Modify: `types/index.ts` (`Band`: `canShrink?: boolean; printOnBottom?: boolean; keepGroupTogether?: boolean`; `TextElement`: `canShrink?: boolean`, each with a one-line doc comment)
- Modify: `engine/reportRenderer.ts` (element layout ~1305-1360 for shrink; band height where the layout result is used; paginator ~758-940 for print-on-bottom and keep-group-together)
- Modify (only if a renderer outside `reportRenderer.ts` also lays out bands, e.g. the designer preview): follow the callers of the layout function (`trail callers` / grep) so preview and PDF agree.

- [ ] **Step 1:** Types.
- [ ] **Step 2: Can shrink.** In the per-element layout, after the `autoSize` growth step: a `text` with `canShrink` whose printed text (`t.content` after `displayText`) is empty after `trim()` gets `el.height = 0`. Where the band's laid-out height is decided: if `band.canShrink`, height = `min(designed height (or grown height), max over elements of (y + height))` with elements of height 0 ignored; 0 if none remain.
- [ ] **Step 3: Print on bottom.** In the paginator, for a `reportSummary` band with `printOnBottom`: if `h` fits in the room left on the current page, place it at `y = contentBottom - pageFooterHeight - h` (the same coordinate space the paginator uses for other bands); otherwise start a new page and place it at that page's foot. Keep all existing page-count/footer bookkeeping.
- [ ] **Step 4: Keep group together.** Before placing a `groupHeader` with `keepGroupTogether`, sum the heights of the bands from that header up to the end of its group (its matching `groupFooter`, or the next `groupHeader` at the same or an outer level, or the end of the body). If the sum > room left AND sum ≤ usable height of an empty page AND the current page already holds body content, break the page before the header. Otherwise place as today.
- [ ] **Step 5: Verify.** `bun run typecheck`, `bun run lint`, `bun run test`, `bun run check:report-engine` (28/0, goldens untouched — `git status` shows no fixture changes). Write a scratchpad probe (bun script importing the engine by absolute path) that builds minimal reports and prints page/band positions for: (a) summary with printOnBottom that fits; (b) one that does not fit; (c) a canShrink band with empty texts between two data rows; (d) keepGroupTogether with a group that fits a page but not the room left; (e) one taller than a page. Paste the probe output into the report.
- [ ] **Step 6: XML probe.** In the same probe, serialize a report with all three keys, assert the XML contains `<Extra name="printOnBottom">` etc., parse it back, and compare.
- [ ] **Step 7: Commit** `feat(report-engine): can shrink, print on bottom and keep group together`.

### Task 2: FRX converter + designer switches

**Files:**
- Modify: `convert/frx/bands.ts` (ReportSummaryBand `PrintOnBottom` → `printOnBottom`; any band `CanShrink` → `canShrink`; GroupHeaderBand `KeepTogether` → `keepGroupTogether`; other band types with `PrintOnBottom="true"` → info issue "PrintOnBottom is only converted on the report summary")
- Modify: `convert/frx/elements.ts` (TextObject `CanShrink="true"` → `canShrink`)
- Modify: `lib/components/PropertyPanel/BandConditions.tsx` (switches: Can shrink — every band; Print on bottom — `reportSummary` only; Keep group together — `groupHeader` only; all discrete edits via the existing `onPatch`)
- Modify: `lib/components/PropertyPanel/TextProperties.tsx` (Can shrink switch, written the way neighbouring text booleans such as `autoSize` are)
- Modify: `i18n/en.ts`, `i18n/th.ts`

i18n `props` keys (EN / TH): `canShrink` "Shrink when empty" / "หดเมื่อว่าง", `printOnBottom` "Print at page bottom" / "พิมพ์ชิดล่างหน้า", `keepGroupTogether` "Keep group on one page" / "ให้ทั้งกลุ่มอยู่หน้าเดียวกัน".

- [ ] **Step 1:** Converter mappings (read how `KeepWithData`/`StartNewPage` are handled at `bands.ts:164-167` and how the converter reads where each band's attrs live for ReportSummaryBand).
- [ ] **Step 2:** Designer switches + i18n.
- [ ] **Step 3: Verify.** typecheck, lint, test, check:report-engine. Converter probe in scratchpad: convert the four DEV FRX files from `/Users/samutpra/GitHub/carmensoftware-organize/reports-backup/report-templates/dev/` — `Purchase_Order_Document.content.xml`, `Purchase_Order_Document_Landscape.content.xml`, `Inventory_Balance_Report.content.xml`, `Price_List_Comparison_by_Product.content.xml` — with the converter's exported entry point (find it in `convert/frx/index.ts`), and print the bands/elements that received the new keys. Expected: PO summaries `printOnBottom: true`; Inventory_Balance GroupHeader2 band + G2CatLbl/G2CatVal `canShrink: true`; Price list GroupHeader1 `keepGroupTogether: true` (and still `keepTogether: true` from KeepWithData).
- [ ] **Step 4: Commit** `feat(report-designer): convert and edit can shrink, print on bottom, keep group together`.

### Task 3: Docs

**Files:** `docs/report-designer/fastreport-gap-matrix.md`

- [ ] **Step 1:** Rows Can shrink, Print on bottom (§2.2) → reflect what shipped (✅ only if the row's gap is closed; note "report summary only" for print on bottom → 🟡 if FastReport supports more band types); Keep together row: group keep-together now supported. §2.8 Band row / roadmap #11 (data-band StartNewPage: 0 of 56 templates → moved to P2) and #15 → done. Also move #19 (C# date methods: 0 of 56 templates, user agreed 2026-12-03) to P2. Recount §1 summary (status icon at the start of the Carmen column of every §2.1–2.8 row). Update "ลำดับที่แนะนำตอนนี้" and "สิ่งที่ยังขาดมากที่สุด". Thai.
- [ ] **Step 2: Commit** `docs: gap matrix — can shrink, print on bottom, keep group together`.
