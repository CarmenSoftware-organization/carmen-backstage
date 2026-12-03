# QR link and revision stamp on Carmen-format prints — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Converted (v2) report templates print the record QR link and the `Rev. x.y (dd/MM/yyyy)` stamp that FastReport prints get from micro-report today.

**Architecture:** Two render-time params `Report.QrLink` / `Report.Revision` flow from micro-report through `report-render --params` like `BU.*`. The FRX converter bakes a `qrcode` element bound to `[Report.QrLink]` into free top-right header space and a gray `[Report.Revision]` text beside the "Print On" footer text. An empty QR value draws nothing.

**Tech Stack:** TypeScript (ES5 target, DOM-free engine), React designer, Go (micro-report).

**Spec:** `docs/superpowers/specs/2026-12-03-report-qr-revision-design.md`

Paths are relative to `src/carmenReportDesigner/` unless they start with `src/`, `docs/`, `scripts/` or `micro-report/` (sibling repo `../micro-report`).

## Global Constraints

- **No test steps** (user CLAUDE.md): do not write `*.test.ts` / `_test.go`; each task ends with typecheck + lint (+ engine check / `go build ./... && go vet ./...` where named), then commit. Existing suites must still pass: `bun run test` once at the end, `go test ./service/...` in micro-report once at the end.
- Engine and converter stay DOM-free and ES5-safe: no `for…of` over strings/Sets/Maps, no spread of iterables (see repo learning on ES5 iteration).
- Param keys, exactly: `Report.QrLink`, `Report.Revision`.
- Stamp text, exactly as Go builds it: `"Rev. " + tmpl.Revision()` plus `" (" + UpdatedAt.In(ictZone).Format("02/01/2006") + ")"` when `UpdatedAt` is set and non-zero; `""` when `tmpl.Revision()` is `""`.
- Stamp color `#808080`. QR size 44 px (FRX units = px in this converter), gap 3 px, error level `"L"`, element name `QrLink`.
- Converted "Print On" text content is exactly `=Concat('Print On ', Format(Today(), 'dd/MM/bbbb'))` (all 56 DEV templates).
- An absent `Report.*` param evaluates to `""`, never the literal `[Report.QrLink]`.
- QR only on single-record prints: list path only when `filters.PrintSingle`; document path when the caller's `link` is non-nil; email export (`ExportReportWithExternalData`) never.
- micro-report work happens on branch **`feature/report-qr-revision`** in `../micro-report` (create it from `main`; never commit to `main`).

## Review Focus

1. **Old micro-report + new template** is NOT safe: the old engine prints the literal `[Report.QrLink]` / `[Report.Revision]`. It is prevented by deploy order (micro-report first, then backstage) and by not converting FRX templates before micro-report is live. The new engine with absent `Report.*` params must draw no QR and print an empty stamp — not `[Report.Revision]`, not `https://example.com`. Verify in Task 1 step 4.
2. **Header with no free top-right corner** (filter block or wide title fills it): no QR element, one `info` issue, nothing overlaps. Verify in Task 3 step 4 (tally run).
3. **Footer with ink right of "Print On"** (page number at the right edge): revision element skipped with an `info` issue, never overlapping. Task 3 step 4.
4. **Existing `qrcode` elements with a static non-empty `value`** keep printing exactly as before; goldens unchanged. Task 1 step 4 (`check:report-engine`).
5. **Emailed PDF** (`ExportReportWithExternalData`) carries no QR even though the template has the element. Task 4 step 2 (code path passes `nil` link).

---

### Task 1: Engine — `Report.*` params and empty-QR rule

**Files:**
- Modify: `engine/params.ts`
- Modify: `engine/pdf/index.ts:193-196` (qrcode case)
- Modify: `lib/components/Elements/QRCodeContent.tsx`, `lib/components/Elements/ElementRenderer.tsx:108-110`

**Interfaces:**
- Produces: `export const REPORT_QR_LINK = "Report.QrLink"`, `export const REPORT_REVISION = "Report.Revision"`, `export const REPORT_PARAM_KEYS: readonly string[] = [REPORT_QR_LINK, REPORT_REVISION]` in `engine/params.ts`.

- [ ] **Step 1: Add the keys and the empty default.** In `engine/params.ts` add the three exports above. Make an absent `Report.*` key read as `""` wherever `currentRenderParams()` feeds `renderContext.parameters` (`engine/reportRenderer.ts:1604` and the top-level render context). Builder's call where (e.g. `withRenderParams` filling `REPORT_PARAM_KEYS` with `""` when missing) — but output for templates that don't reference `Report.*` must stay byte-identical (goldens).
- [ ] **Step 2: Empty QR draws nothing.** PDF: in the `qrcode` case, evaluate `el.value || el.dataField || ""`; if the source is non-empty and the evaluated value is `""`/null, draw nothing (no fallback). Keep the `https://example.com` fallback only when the element has no source at all (unchanged behavior for blank new elements). Preview: pass `renderContext` from `ElementRenderer` to `QRCodeContent` and evaluate with it (so params resolve); in `previewMode` an empty evaluated value renders an empty box (no image, no placeholder text). Edit mode (not preview) still shows the placeholder.
- [ ] **Step 3: Static checks.** Run: `bun run typecheck && bun run lint` → no errors.
- [ ] **Step 4: Engine check.** Run: `bun run check:report-engine` → all goldens pass unchanged. Then render a scratch report with a text `[Report.Revision]` and a qrcode `[Report.QrLink]` via the CLI **without** `--params` (`bun src/carmenReportDesigner/cli/report-render.ts …`, see its `--help`) and confirm by eye: empty text, no QR.
- [ ] **Step 5: Commit** `feat(report-engine): Report.QrLink/Report.Revision params; empty QR prints nothing`.

### Task 2: Designer — insert, validate, preview samples

**Files:**
- Modify: `lib/components/PropertyPanel/TextEditorDialog.tsx:140-150` (insert tree), `utils/validateReport.ts:62, 136-140, 166`
- Modify: `src/utils/designerReport.ts:89-102` (`previewParams`)
- Modify: `i18n/en.ts`, `i18n/th.ts` (group title + per-key help)
- Modify: QR property panel value field if it offers the insert list (check `lib/components/PropertyPanel/` for the qrcode editor; add the two tokens to its suggestions if it has any)

**Interfaces:**
- Consumes: `REPORT_PARAM_KEYS`, `REPORT_QR_LINK`, `REPORT_REVISION` (Task 1).

- [ ] **Step 1: Insert tree.** Add a "Report" group next to the Business unit group: leaves `QrLink` → `[Report.QrLink]`, `Revision` → `[Report.Revision]`. Help text TH/EN: QrLink = "ลิงก์เปิดรายการนี้ (มีเฉพาะการพิมพ์ใบเดียว ว่างเมื่อไม่มี)" / "Link that opens this record (single-record prints only; empty otherwise)"; Revision = "รุ่นของ template เช่น Rev. 1.2 (23/11/2026)" / "Template revision, e.g. Rev. 1.2 (23/11/2026)".
- [ ] **Step 2: Validate.** `Report.*` names in `REPORT_PARAM_KEYS` are known (no `unknownParam`); any other `Report.X` emits `unknownParam`.
- [ ] **Step 3: Preview samples.** `previewParams` adds `Report.QrLink` = `"https://example.com/qr/sample"` (preview only; never reaches a print) and `Report.Revision` = `"Rev. 1.0 (" + today + ")"` (`today` is already the function's argument, same format used for dates).
- [ ] **Step 4: Static checks.** `bun run typecheck && bun run lint` → clean. Manual: open a template in the designer (`bun run dev:dev`), insert both tokens from the dialog, Check tab shows no warning for them, Preview shows a QR and the Rev text.
- [ ] **Step 5: Commit** `feat(report-designer): insert and preview Report.QrLink / Report.Revision`.

### Task 3: Converter — bake QR and revision stamp

**Files:**
- Create: `convert/frx/qrRevision.ts` (one responsibility: the two baked items)
- Modify: `convert/frx/convertFrx.ts:220-222` (call after `bakePrintHeader`, drop the old info note)
- Modify: `convert/frx/elements.ts` only if an `addQrCode` helper belongs beside `addPlainText:556` (builder's call; otherwise build the element in `qrRevision.ts` with the same `make`/`store` helpers)
- Modify: `docs/report-designer/fastreport-gap-matrix.md` (row "Revision, QR" / notes; mark QR + revision done for converted templates, list what is not done)

**Interfaces:**
- Consumes: `REPORT_QR_LINK`, `REPORT_REVISION` (Task 1); `addPlainText(ctx, PlainText)`; `ConvCtx`, `issue(ctx, level, msg, band?, name?)`.
- Produces: `export function bakeQrAndRevision(ctx: ConvCtx, report: Report): void`.

- [ ] **Step 1: QR placement.** In `bakeQrAndRevision`, runs **after** `bakePrintHeader` (so the baked filter block counts as ink). Candidate bands: the first `reportHeader` then `pageHeader` in `report.bands` order (24 DEV templates have both, 32 only pageHeader). Port Go's `freeQrSpot` / `bandInk` (`micro-report/service/template_qr_link.go`): ink = each text's estimated character span (reuse `textSpan`/`estimateWidth` from `printHeader.ts` — export them), a data-field or formula text counts as its whole box, rectangles count as their four lines with a light/unfilled interior usable, images/lines/dark fills as whole boxes; search from the top-right corner (x = content width − 44 − 3) downward, then inside light frames against their right side; the 44×44 box plus 3 px gap must not touch ink or the band edge; never grow the band. Content width = `pageSettings.width − marginLeft − marginRight`. If an FRX `BarcodeObject Name="QrLink"` existed, the element converter already produced something at its spot — convert that one into the QR element instead (0 DEV templates have it; keep it simple). Element: `type:"qrcode"`, name `QrLink`, `value:"[Report.QrLink]"`, `errorLevel:"L"`, `size:44`, 44×44. No spot in any candidate band → `issue(ctx, "info", "No free space at the top right of the header: the record QR code was not added")`.
- [ ] **Step 2: Revision stamp.** For every text element whose `content` is exactly the Print-On formula (Global Constraints), add a text element in the same band: `x` = the Print-On element's estimated text end + 12 px, `y`/`height` = the Print-On element's, `width` = up to the next ink to its right or the content edge, minimum 110 px, font size = Print-On's, color `#808080`, align left, content `[Report.Revision]`, name `TxtRevision`. Not enough room (< 110 px) → skip with `issue(ctx, "info", "No room beside 'Print On' for the revision stamp")`.
- [ ] **Step 3: Wire it.** In `convertFrx.ts` call `bakeQrAndRevision(ctx, report)` right after `bakePrintHeader(...)` and delete the `"Revision, QR and file name are not printed…"` issue line.
- [ ] **Step 4: Static checks + real templates.** `bun run typecheck && bun run lint && bun run check:report-engine` → clean. Then copy the DEV FRX snapshot to a scratch dir **outside the repo** (`for f in $(grep -l TableDataSource ../reports-backup/report-templates/dev/*.content.xml); do cp "$f" "$S/$(basename "$f" .content.xml).frx"; done`) and run `bun scripts/frx-usage-tally.ts --tally $S`. Expected: the old 56× note is gone; count the two new info notes (QR not placed / revision skipped) and write the counts into the PR. Spot-check 3 templates in the designer preview (one document with reportHeader e.g. a PO/GRN, one list, one landscape): QR sits in empty space top-right, Rev text sits right of "Print On", nothing overlaps.
- [ ] **Step 5: Commit** `feat(report-converter): bake record QR and revision stamp into converted templates` (include the gap-matrix update).

### Task 4: micro-report — send the params, thread the link, vendor report-render

Repo `../micro-report`, branch `feature/report-qr-revision` (Global Constraints).

**Files:**
- Modify: `micro-report/service/template_report_revision.go` (extract the stamp builder)
- Modify: `micro-report/service/designer_params.go` (add `reportParams`)
- Modify: `micro-report/service/designer_render.go:158-182` (`viewDesignerList`), `:326-361` (`designerDocumentPDF`, `viewDesignerDocument`)
- Modify: `micro-report/service/report_service.go:194, 442, 517` (call sites)
- Modify: `micro-report/report-render`, `micro-report/report-render.version` (vendored build)

**Interfaces:**
- Produces (Go): `func revisionStamp(revision string, updatedAt *time.Time) string` (returns `""` or `"Rev. 1.2 (23/11/2026)"`; `injectReportRevision` now uses it); `func reportParams(tmpl *model.ReportTemplate, qrLink string) map[string]string` returning both `Report.QrLink` and `Report.Revision` keys always (empty strings allowed).
- Changes: `designerDocumentPDF(ctx, tmpl, buCode, sets, link *model.RecordLink)`; `viewDesignerDocument(ctx, tmpl, buCode, sets, link *model.RecordLink, start)`.

- [ ] **Step 1: Stamp + params.** Extract `revisionStamp` from `injectReportRevision` (FRX output must stay identical) and add `reportParams`.
- [ ] **Step 2: Wire paths.** List: merge `reportParams(tmpl, qr)` into `params` where `qr = s.qrLink(buCode, filters.RecordLink())` only if `filters.PrintSingle`, else `""`. Document: `designerDocumentPDF` merges `reportParams(tmpl, s.qrLink(buCode, link))` into `s.buParams(...)`; `ViewReportWithExternalData` (`:442`) passes its `link`; `ExportReportWithExternalData` (`:517`) passes `nil` (email: no QR — keep the existing comment).
- [ ] **Step 3: Go checks.** In `../micro-report`: `go build ./... && go vet ./...` → clean; `go test ./service/...` → existing tests pass (revision FRX tests prove the extraction kept output identical).
- [ ] **Step 4: Vendor report-render.** In backstage (after Tasks 1–3 are committed): `bun run build:report-render -- --out ../micro-report/report-render`, then update `micro-report/report-render.version` the way the last vendor commit did (`git -C ../micro-report log -1 -- report-render.version -p` shows the format; it names the backstage commit).
- [ ] **Step 5: Commit** in micro-report `feat(report): QR link and revision stamp for designer templates` (Go + vendored build together).

### Task 5: Ship

- [ ] **Step 1:** backstage `bun run test` (existing suite) → pass; `trail check` → no conflict.
- [ ] **Step 2:** Push both branches, open both PRs. Each PR body: deploy order (micro-report first with the new `report-render`, then backstage — a template converted before micro-report ships would print the literal `[Report.QrLink]` / `[Report.Revision]` on the old engine), the tally counts from Task 3, and that already-converted v2 templates on DEV need re-conversion (list them: templates with `template_format = carmen_report_designer` converted from FRX — the PR says "re-convert from the FRX original" rather than naming each).
- [ ] **Step 3:** Merge only after the user says so; then `deploy-dev.yml` for backstage and micro-report's DEV deploy, and a real document print on DEV (scan the QR with a phone).
