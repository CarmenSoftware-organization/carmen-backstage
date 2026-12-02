# Report Band Conditions UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the designer see and edit a band's `printIf`, `filterExpression`, `sortExpressions` and `keepTogether`, and pick a band with no elements.

**Architecture:** A new `BandConditions` component rendered inside the existing "current band" `PropSection` of `PropertyPanel.tsx`; expression fields reuse `TextEditorDialog` (#548); all writes go through the store's `updateBand`. The current band becomes panel-local state picked from the band list, falling back to the selected element's band.

**Tech Stack:** React 19 + TypeScript, designer in-tree at `src/carmenReportDesigner`.

**Spec:** `docs/superpowers/specs/2026-12-03-report-band-conditions-ui-design.md`

## Global Constraints
- Paths relative to `src/carmenReportDesigner/` unless they start with `docs/`.
- **No new `*.test.ts` files and no TDD steps** (user standing rule). Verify with `bun run typecheck`, `bun run lint`, `bun run test` (existing suites green), `bun run check:report-engine` (unchanged: 28 fixtures, 0 failed, catalog in sync).
- Engine (`engine/`) untouched — what prints for unchanged templates must not change.
- Sort strings exactly as the engine reads them: `field`, `-field`, `=formula`, `-=formula` (`engine/reportRenderer.ts:127-170`). Descending = leading `-`.
- Empty `printIf` / `filterExpression` → write `undefined`; sort list with no non-empty rows → `undefined`; empty rows are dropped on write.
- Filter/sort shown only for band types `data` and `detail`; print-if and keep-together on every band.
- TH and EN strings in `i18n/en.ts` and `i18n/th.ts` (th is typed `typeof en`). Thai copy in natural Thai.
- Every write via `storeApi.getState().updateBand(id, patch)` (undoable). Never alert/window.confirm. Do not modify `src/components/ui/`.
- Branch `feature/report-band-conditions-ui` (checked out at repo root). Commit per task, do not push.

## Review Focus
1. Round-trip of existing converter output: a band with `sortExpressions: ["-={Qty} * 2", "Name"]` shows row 1 descending with text `={Qty} * 2`, row 2 ascending `Name`; toggling row 2 writes `-Name`; nothing else changes.
2. Typing in a sort row must not drop the row while it is empty mid-edit (keep a local draft; drop empties only when writing to the store, and don't let a store write reshuffle the row the user is typing in).
3. Switching the current band (click another band in the list, or select an element in another band) refreshes every field — no stale text from the previous band.
4. The picked band is deleted (× in the list) or undo removes it → the section falls back gracefully (no crash, no section for a missing band).
5. Keyboard: the expression dialog's OK writes the field; Escape cancels without writing.

---

### Task 1: BandConditions component, band picking, i18n

**Files:**
- Create: `lib/components/PropertyPanel/BandConditions.tsx`
- Modify: `lib/components/PropertyPanel/PropertyPanel.tsx` (current-band selection; render `<BandConditions band={currentBand} />` at the end of the current-band `PropSection`, after the data-source row)
- Modify: `i18n/en.ts`, `i18n/th.ts` (`props` block)
- Modify (if needed for the clickable band row): `lib/components/PropertyPanel/PropertyPanel.css`

**Interfaces — Produces:**
```ts
export function BandConditions({ band }: { band: Band }): JSX.Element;
```
i18n `props` keys (EN / TH suggestion): `printIf` "Print if" / "พิมพ์เมื่อ", `printIfPlaceholder` "e.g. ={Amount} > 0" / "เช่น ={Amount} > 0", `filter` "Filter rows" / "กรองแถว", `filterPlaceholder` "e.g. ={Status} = 'A'" / "เช่น ={Status} = 'A'", `sort` "Sort" / "เรียงลำดับ", `addSort` "Add sort" / "เพิ่มการเรียง", `sortField` "Field or =formula" / "field หรือ =สูตร", `ascending` "Ascending" / "น้อยไปมาก", `descending` "Descending" / "มากไปน้อย", `moveUp` / `moveDown` / `removeSort`, `keepTogether` "Keep with next band" / "ให้อยู่หน้าเดียวกับ band ถัดไป", `editExpression` "Edit…" / "แก้ไข…".

- [ ] **Step 1: Current band.** In `PropertyPanel.tsx` add `const [pickedBandId, setPickedBandId] = useState<string | null>(null)`. `currentBand = report.bands.find(b => b.id === pickedBandId) ?? <existing selectedBand (band of selected element)>`. When `selectedElementIds` changes to a non-empty selection, clear `pickedBandId` (so selecting an element switches to its band). Make each `.band-item` row clickable (`onClick` on the info area, plus `role="button"`, `tabIndex={0}`, Enter/Space) to `setPickedBandId(b.id)`; mark the current one (`aria-current`/an `active` class). Replace `selectedBand` uses in the current-band section and `patchBand` with `currentBand`. If the picked id no longer exists, `find` returns undefined and the fallback applies (Review Focus 4).
- [ ] **Step 2: BandConditions.** Inside, using the panel's existing `PropRow`, `PropSwitch`, `prop-input` classes:
  - Print if row (all bands): text input bound to `band.printIf ?? ""`, writes on change (empty → `undefined`), plus a small button (`t.props.editExpression`) that opens `TextEditorDialog` with the value; `onSave` writes it.
  - Filter row (data/detail only): same pattern for `filterExpression`.
  - Sort (data/detail only): local `rows: {text: string; desc: boolean}[]` initialised from `band.sortExpressions` (parse: leading `-` → desc, rest = text) and re-initialised when `band.id` changes or when the store value differs from what this component last wrote (keep a ref of the last written array) — Review Focus 2/3. Each row: text input with `list` = a `datalist` of the band source's field names (source = `band.dataSourceId` → that source, else the `role: "main"` source; detail band → its `dataSourceId`), asc/desc toggle (two-state button showing ↑/↓ with `aria-label` asc/desc), move up, move down, remove. "Add sort" appends `{text:"", desc:false}` locally (not written until non-empty). On any change write `rows.filter(r => r.text.trim()).map(r => (r.desc ? "-" : "") + r.text.trim())`, `undefined` if empty.
  - Keep together (all bands): `PropSwitch` on `band.keepTogether || false`.
  - Inputs reset when `band.id` changes (use `key={band.id}` on the component from the parent, or equivalent).
- [ ] **Step 3: i18n** keys above in `en.ts` and `th.ts`.
- [ ] **Step 4: Verify** typecheck, lint, `bun run test`, `bun run check:report-engine` → all green.
- [ ] **Step 5: Commit** `feat(report-designer): band print-if, filter, sort and keep-together in the property panel`.

### Task 2: Docs

**Files:** Modify `docs/report-designer/fastreport-gap-matrix.md`

- [ ] **Step 1:** Update the rows these four properties appear in (§2.2 Keep together, Print-if / Visible expression; §2.3 Filter / sort ต่อ band) to say the designer now has UI (point at `R/lib/components/PropertyPanel/BandConditions.tsx`); adjust their status icons only if the row's remaining gap closes (e.g. Keep together still "คุมได้แค่ band ถัดไป 1 ตัว" → stays 🟡). Roadmap #5 → band UI **เสร็จ**, parameter editor ตัดออก (ผู้ใช้ตัดสิน 2026-12-03: parameter มาจาก Dialog XML ที่ backstage แก้ได้อยู่แล้ว); also the §2.6 "Parameter / variable / style editor" row note. Recompute the §1 summary counts with the doc's rule (status icon at the start of the Carmen column of every §2.1–2.8 row); update "ลำดับที่แนะนำตอนนี้" and the "สิ่งที่ยังขาดมากที่สุด" list.
- [ ] **Step 2: Commit** `docs: gap matrix — band conditions UI done`.
