# Report Designer vs FastReport Gap Matrix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce `docs/report-designer/fastreport-gap-matrix.md`, a prioritised feature-gap matrix between Carmen Report Designer and FastReport .NET Online Designer, grounded in real FRX template usage on DEV.

**Architecture:** One small Bun script tallies FRX feature usage + converter issues over templates pulled read-only from DEV. Two inventories (Carmen from code, FastReport from the demo + docs) are written as scratch notes, then merged with the tally into the final Thai-language matrix doc.

**Tech Stack:** Bun + TypeScript scripts (`scripts/`), existing converter `src/carmenReportDesigner/convert/frx`, Chrome browser tools for the demo.

**Spec:** `docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md`

## Global Constraints

- DEV is **read-only**: GET requests only, no PUT/POST/DELETE.
- Template content (FRX XML, SQL, customer names) never enters git or the doc — only counts. Raw FRX files live in the session scratchpad, not the repo.
- Doc written in Thai; feature names stay English.
- Matrix columns exactly: `Feature | FastReport (demo / .NET only) | Carmen (✅/🟡/❌ + file ref) | FRX templates using it | Priority | Note`.
- Categories exactly: Elements, Bands & layout, Data & parameters, Expressions & formatting, Export & output, Designer UX, Preview/Viewer, Interop/FRX.
- Priority: **P0** used by real templates and missing/lossy · **P1** common business-report need or major designer-UX gap · **P2** nice to have · **Won't do** (with reason).
- Per user preference: no `*.test.ts` files; run `bun run typecheck` and `bun run lint` instead.

## Review Focus

- FRX templates that fail to parse (`FrxConvertError`) must be counted as "unparseable", not silently dropped — the sample size in the appendix must add up.
- Templates with `template_format` missing (older rows) — use `templateFormat()` from `src/utils/designerReport.ts` to sniff, don't trust the filter alone.
- Soft-deleted templates (`deleted_at` set) excluded; duplicates of the same name across BUs counted once per template id, and the doc says so.
- A "✅" claim for Carmen with no `file:line` is not allowed — reviewer rejects rows without a ref.
- FastReport features seen only in .NET docs but not in the online demo must be marked ".NET only", never silently counted as demo features.

---

### Task 1: FRX usage tally script

**Files:**
- Create: `scripts/frx-usage-tally.ts`

**Interfaces:**
- Produces: CLI `bun scripts/frx-usage-tally.ts --fetch <outDir>` and `bun scripts/frx-usage-tally.ts --tally <outDir>`; tally writes `<outDir>/tally.json` with shape
  `{ sample: { total: number; parsed: number; unparseable: number }; objects: Record<string, number>; bands: Record<string, number>; attributes: Record<string, number>; issues: Record<string, number> }`
  where each count is **number of templates** containing that feature (not occurrences).

- [ ] **Step 1: `--fetch` mode** — read `REACT_APP_API_BASE_URL`, `REACT_APP_API_APP_ID` from `.env.dev` and a bearer token from env `CARMEN_TOKEN`; page through `GET /api-system/report-templates` with `advance` `{ where: { template_format: 'fastreport', deleted_at: null } }` (same query as `src/utils/reportTemplateBulkConvert.ts:43`), then `GET /api-system/report-templates/:id` for each, and write `<outDir>/<id>.frx`. Also fetch rows with no `template_format` and keep those where `templateFormat()` (`src/utils/designerReport.ts:20`) returns `'fastreport'`. GET only.
- [ ] **Step 2: `--tally` mode** — for each `.frx`: collect the set of XML element names under bands (objects: `TextObject`, `PictureObject`, `TableObject`, `MatrixObject`, `BarcodeObject`, `MSChartObject`, `SubreportObject`, `CheckBoxObject`, …), band element names (`DataBand`, `GroupHeaderBand`, `ChildBand`, `ColumnHeaderBand`, `OverlayBand`, …), and notable attributes (`CanGrow`, `CanShrink`, `Columns.Count`, `KeepTogether`, `StartNewPage`, `PrintOnBottom`, `Highlight` children, `Format`, `Duplicates`, `HideIfZero`, `Hyperlink`, script/`ScriptText`). Run `convertFrxCore(xml, { name: id })` and bucket each issue by its `message` with digits/quoted names stripped. Count `FrxConvertError` as `unparseable`.
- [ ] **Step 3: Verify** — `bun run typecheck && bun run lint` pass (scripts may sit outside the src lint glob; if so, `bunx tsc --noEmit scripts/frx-usage-tally.ts` with the repo tsconfig settings is enough).
- [ ] **Step 4: Commit** — `git add scripts/frx-usage-tally.ts && git commit -m "chore(scripts): FRX feature usage tally for gap matrix"`

### Task 2: Run the tally against DEV

- [ ] **Step 1:** User supplies `CARMEN_TOKEN` (login to DEV backstage, copy access token) — ask; do not reuse a token from logs.
- [ ] **Step 2:** `bun scripts/frx-usage-tally.ts --fetch <scratchpad>/frx && bun scripts/frx-usage-tally.ts --tally <scratchpad>/frx`
- [ ] **Step 3:** Check `sample.parsed + sample.unparseable === sample.total` and total > 0. Nothing is committed from this task.

### Task 3: Carmen inventory

**Files:** Create scratch `<scratchpad>/carmen-inventory.md` (not committed).

- [ ] **Step 1:** For each category, list features with ✅/🟡/❌ and `file:line`. Sources: `types/index.ts` (ElementType/BandType/props), `engine/` (paginate, pdf/*, params), `utils/formulaEngine.ts` (function list), `lib/components/**` (Ribbon, PropertyPanel, LayerPanel, Canvas, TableEditor), `lib/CarmenReportViewer.tsx` + `useFileActions.ts` (export), `convert/frx/*` (FRX interop), `engine/fixtures` (what's proven by goldens). Mark 🟡 when present but limited, with the limit in one line.

### Task 4: FastReport inventory

**Files:** Create scratch `<scratchpad>/fastreport-inventory.md` (not committed).

- [ ] **Step 1:** Open https://demo.fast-report.com/net-core/designer in Chrome (new tab); walk toolbar, object palette, band menu, data window, property grid, preview, export menu; screenshot nothing into the repo. Avoid any button that raises a browser dialog.
- [ ] **Step 2:** Read FastReport .NET official docs for objects, bands, data, expressions, export list; tag each feature `demo` or `.NET only`.
- [ ] **Step 3:** Trim to business-report features per spec anti-goal; list dropped families in one line (e.g. "30 MSChart series types → one row 'Chart types'").

### Task 5: Write the matrix doc

**Files:** Create `docs/report-designer/fastreport-gap-matrix.md`

- [ ] **Step 1:** Merge Tasks 2–4 into the structure in the spec's Output section: summary (counts by status × priority, top 10 gaps), 8 category tables with the exact columns, ranked P0→P2 gap list (one-line scope each), Won't-do list with reasons, appendix (method, sample size from `tally.json`, unverifiable items, builder's calls marked "(ผู้จัดทำตัดสินเอง)").
- [ ] **Step 2:** Self-check: every ✅ has a ref; every P0 has a non-zero template count; sample numbers match `tally.json`; no template content quoted.
- [ ] **Step 3:** Commit — `git add docs/report-designer/fastreport-gap-matrix.md && git commit -m "docs(report-designer): FastReport gap matrix for roadmap"`
