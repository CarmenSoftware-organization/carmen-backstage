# Report Property Panel Schema — PR 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hand-written per-element property panels with a typed schema + one renderer, and close every FRX visibility gap (printOn, autoSize, border width, rectangle borders, lineWidth, barcode/QR dataField, QR size, barcode format passthrough).

**Architecture:** Each element type gets a `Coverage<T>` schema that must account for every key of its interface (compile-time). `SchemaSections` renders defs through the existing `PropRow` (keeps ƒ binding). Every edit is a path write (`{ path, value }`) applied by a new store action `updateElements`, so single- and (PR 2) multi-select share one write path. Bespoke editors (chart series, table/cell, conditional formats, subreport report/params) stay.

**Tech Stack:** React 19 + TypeScript (ES5 target, no `downlevelIteration`), Zustand 5 designer store, designer-local i18n (`carmenReportDesigner/i18n/en.ts`, `th.ts`), `.rd-root` CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-report-property-panel-schema-design.md`

## Global Constraints

- All code lives in the **plugin repo** `src/plugins/reporting` (repo `carmen-backstage-plugin-reporting`). Work on branch **`feature/property-panel-schema`** inside that repo — never commit to its `main`. The host repo only gets the submodule pointer at the end (branch `feature/report-property-panel-schema`, already exists).
- Paths below are relative to `src/plugins/reporting/carmenReportDesigner/`.
- **No new `*.test.ts(x)` files** (user rule). Verification = `bun run typecheck`, `bun run lint`, `bun run check:report-engine` (from host root), `bun -e` assertion one-liners, and a manual browser check.
- No change to `types/`, `engine/`, `convert/`, XML format. Panel, store action, i18n, CSS only.
- Untouched templates must save byte-identically: optional keys stay **absent** until the user changes them; writing a def's `default` value writes `undefined` for optional keys.
- Editing one field never rewrites another field (no whole-object writes built from stale state).
- ES5 target: no `for…of` over strings/Sets/Maps, no spread of Sets; use `Object.keys`/`forEach`/`Array.from`.
- One undo step per edit burst (keep `PropertyPanel.tsx`'s `snapshotTaken` behaviour).
- New strings in **both** `i18n/en.ts` and `i18n/th.ts`; every def has `label` and `help` keys.

## Review Focus

1. **Untouched optional key on save** — opening a converted FRX template and only *selecting* elements must not add `printOn: []`, `autoSize`, `borders.*`, `dataField: ""`. Verified in Task 5 (save → XML diff empty).
2. **ƒ bindings on schema rows** — a row with `bind` must still read/write `element.expressions[path]` with the same dotted path as before (`font.size`, `backgroundColor`, `fillColor`, `borderColor`, `borderWidth`, `color`, `value`, `src`, `visible`, `rotation`, x/y/width/height, `font.family`, `font.color`, `horizontalAlign`, `verticalAlign`). Task 4 lists them; Task 5 checks one.
3. **printOn cleared** — unticking the last band type must write `undefined`, not `[]` (engine treats both as "everywhere", but `[]` changes the XML). Task 2 `printOn` editor.
4. **Barcode `format` = `QR` or unknown** — select shows the stored value as an extra option instead of blank. Task 4.
5. **Border style change keeps width/colour** — changing `solid`→`dashed` on an edge with width 2 and red keeps 2/red; first pick on an absent edge writes `{style, width: 1, color: "#000000"}`. Task 3 assertions.

---

### Task 1: Path writes + `updateElements` store action

**Files:**
- Create: `utils/pathWrite.ts`
- Modify: `store/designerState.ts` (interface near `updateElement` :252, impl near :555)
- Modify: `lib/components/PropertyPanel/PropertyPanel.tsx:64-73` (add `writeElements` beside `editElement`)

**Interfaces:**
- Produces: `export interface PathWrite { path: string; value: unknown }`
- Produces: `export function setPath<T extends object>(obj: T, path: string, value: unknown): T` — immutable; creates missing intermediate objects; `value === undefined` deletes the leaf key, and deletes a parent object left empty **only if the parent did not exist before this call** (so `borders.top` removal leaves `borders: {}` intact when it already existed).
- Produces: `export function getPath(obj: unknown, path: string): unknown`
- Produces (store): `updateElements: (ids: string[], writes: PathWrite[]) => void` — one `set`, applies every write to each element via `setPath`, one `growBands(bands, elements, ids)`. Not undoable by itself (same contract as `updateElement`).
- Produces (panel): `writeElements(ids: string[], writes: PathWrite[])` — calls `pushHistory()` once per burst using the existing `snapshotTaken` ref, then `updateElements`.

- [ ] **Step 1:** Implement `setPath` / `getPath` / `PathWrite` in `utils/pathWrite.ts`.
- [ ] **Step 2:** Verify with a one-liner from host root:
  `bun -e 'import {setPath,getPath} from "./src/plugins/reporting/carmenReportDesigner/utils/pathWrite.ts"; const a={font:{size:9,bold:true}}; const b=setPath(a,"font.size",12); console.log(b.font.size===12&&b.font.bold===true&&a.font.size===9, getPath(b,"font.size")===12, !("x" in setPath({}, "x", undefined)), JSON.stringify(setPath({borders:{top:{style:"solid",width:1,color:"#000"}}},"borders.top",undefined))==="{\"borders\":{}}")'`
  Expected: `true true true true`
- [ ] **Step 3:** Add `updateElements` to the store interface and implementation.
- [ ] **Step 4:** Add `writeElements` to `PropertyPanel.tsx`, sharing `snapshotTaken` with `editElement`.
- [ ] **Step 5:** `bun run typecheck && bun run lint` from host root → no errors.
- [ ] **Step 6:** Commit in plugin repo: `feat(designer): path-based updateElements store action`.

### Task 2: Schema types, Coverage check, editors, renderer

**Files:**
- Create: `lib/components/PropertyPanel/schema/types.ts`
- Create: `lib/components/PropertyPanel/schema/editors.tsx`
- Create: `lib/components/PropertyPanel/schema/SchemaSections.tsx`
- Modify: `lib/components/PropertyPanel/PropertyPanel.css` (`.prop-unit-suffix`, `.prop-checklist`)
- Modify: `i18n/en.ts`, `i18n/th.ts` (section titles + `printOn` band-type labels if missing)

**Interfaces:**
- Consumes: `PathWrite`, `getPath` (Task 1).
- Produces (`schema/types.ts`):
  ```ts
  export type EditorKind = "text" | "textarea" | "number" | "length" | "color" | "switch" | "select"
    | "segmented" | "field" | "fontFamily" | "bandTypes" | "padding";
  export type Unit = "ruler" | "px" | "pt" | "deg" | "pct";
  export type SectionId = "basic" | "layout" | "text" | "font" | "appearance" | "border" | "padding" | "data" | "behavior";
  export interface PropDef<T> {
    key: string; label: PropsKey; help: PropsKey; section: SectionId; editor: EditorKind;
    unit?: Unit; options?: { value: string; label: PropsKey | string }[]; bind?: boolean;
    showIf?: (el: T) => boolean; default?: unknown; optional?: boolean; min?: number; max?: number; step?: number;
  }
  export interface NotInPanel { notInPanel: string }
  export type Coverage<T> = { [K in keyof Required<T>]: PropDef<T>[] | NotInPanel };
  export type PropsKey = keyof Dict["props"];   // Dict = `typeof en` from i18n/en.ts
  export function defsOf<T>(c: Coverage<T>): PropDef<T>[];   // flattens, keeps declaration order
  ```
  `optional: true` means "absent ⇔ default": the editor shows `default` when absent and writes `undefined` when the user picks the default.
- Produces (`editors.tsx`): `renderEditor(def, value, onWrite: (value: unknown) => void, ctx: { fields: string[] }) : ReactNode`. Reuse `LengthInput` (length), `PropSwitch` (switch), `Segmented` (segmented). `field` = text input + `<datalist>` of `ctx.fields`. `bandTypes` = checklist of the 9 `BandType`s; empty selection writes `undefined`. `fontFamily` = select of `FONT_FAMILIES` with `canonicalFamily`. `padding` = 4-up grid writing `padding.top` etc. as separate path writes. Units render as a suffix span (`ruler` → current `rulerUnit`).
- Produces (`SchemaSections.tsx`): `<SchemaSections element={el} defs={PropDef[]} onWrite={(writes: PathWrite[]) => void} />` — groups defs by `section` in the `SectionId` order above, renders each through `PropSection` + `PropRow` (`bind` → `PropRow bind={def.key}`), label `title` = help text. `fields` = all field names across `report.dataSources[*].fields` (from the store).

- [ ] **Step 1:** Write `schema/types.ts` incl. `defsOf`.
- [ ] **Step 2:** Write `editors.tsx` and `SchemaSections.tsx`; add CSS classes.
- [ ] **Step 3:** Compile-time check that Coverage works: add a temporary file with `const _x: Coverage<{a: number; b?: string}> = { a: [] };` → `bun run typecheck` must **fail** on missing `b`; delete the file.
- [ ] **Step 4:** `bun run typecheck && bun run lint` → clean.
- [ ] **Step 5:** Commit: `feat(designer): property schema types, editors and renderer`.

### Task 3: Borders editor that never resets width/colour

**Files:**
- Modify: `lib/components/PropertyPanel/BorderEdit.tsx` (add width input + `onWidth`)
- Create: `lib/components/PropertyPanel/schema/borders.ts` — `bordersWrites(current: Borders | undefined, side: keyof Borders, change: { style?: BorderStyle; width?: number; color?: string }): PathWrite[]`
- Modify: `schema/editors.tsx` (add `"borders"` to `EditorKind`, renders 4 `BorderEdit` rows)
- Modify: `CellProperties.tsx:47-51`, `ElementProperties.tsx:57-66` (conditional formats) to use `bordersWrites` logic instead of their own reset code.

**Interfaces:**
- Produces: `bordersWrites` rules — `style: "none"` → `[{path:"borders.<side>", value: undefined}]`; style on an absent edge → `[{path:"borders.<side>", value:{style, width:1, color:"#000000"}}]`; any other change on an existing edge → one write to `borders.<side>.<field>` only. Width/colour inputs are disabled when the edge is absent.

- [ ] **Step 1:** Implement `bordersWrites`.
- [ ] **Step 2:** Verify: `bun -e` printing the writes for (a) existing `{style:"solid",width:2,color:"#ff0000"}` + `{style:"dashed"}` → `[{"path":"borders.top.style","value":"dashed"}]`; (b) absent + `{style:"solid"}` → full edge with width 1 `#000000`; (c) `{style:"none"}` → value `undefined`.
- [ ] **Step 3:** Wire `BorderEdit` width; switch `CellProperties` (cells write through their existing `patchCell`, so apply the same three rules to `cell.borders` there) and conditional formats to the same rules.
- [ ] **Step 4:** typecheck + lint clean.
- [ ] **Step 5:** Commit: `fix(designer): border style change keeps width and colour; add border width`.

### Task 4: Schemas for all 10 element types; replace hand panels

**Files:**
- Create: `lib/components/PropertyPanel/schema/{common,text,rectangle,line,image,barcode,qrcode,crosstab,chart,table,subreport}.ts` and `schema/index.ts` exporting `schemaFor(type: ElementType): PropDef<ReportElement>[]`
- Modify: `ElementProperties.tsx` — render `SchemaSections` (common + type defs), then the bespoke sections: `ChartProperties` (series only), `TableProperties` (TableEditor + cells only), `SubreportProperties` (report picker + params only), conditional formats.
- Delete: `TextProperties.tsx`, `RectangleProperties.tsx`, `LineProperties.tsx`, `ImageProperties.tsx`, `BarcodeProperties.tsx`, `QRCodeProperties.tsx`, `CrossTabProperties.tsx` (move `TextEditorDialog` launch into the `textarea` editor for `content`).
- Modify: `i18n/en.ts`, `i18n/th.ts` — a `help` string for every def; new labels `lineWidth`, `autoSize`, `printOn`, `qrSize`.

**Interfaces:**
- Consumes: Tasks 1–3.
- Each schema file exports `const xCoverage: Coverage<XElement>`; `common.ts` covers `BaseElement`.

Def lists (key → editor, unit, bind; ✱ = new in panel):
- **common:** name→text; x,y,width,height→length ruler bind; rotation→number deg bind; visible→switch bind; locked→switch; growToBottom→switch optional default false; shiftMode→select optional default `always`; ✱printOn→bandTypes optional. notInPanel: id, type, zOrder, expressions, conditionalFormats (bespoke), boundRow, boundContext.
- **text:** content→textarea; font.family→fontFamily bind; font.size→number pt bind; font.color→color bind; font.bold/italic/underline→switch (keep `StyleButtons` look via segmented-toggle is builder's call); backgroundColor→color bind; horizontalAlign, verticalAlign→segmented bind; wordWrap→switch; ✱autoSize→switch; autoShrink, canShrink, hideZeros→switch optional default false; autoShrinkMinSize→number pt optional default 6, showIf autoShrink; borders→borders (Task 3); padding→padding px. notInPanel: dataField, expression (deprecated, folded into content).
- **rectangle:** fillColor, borderColor→color bind; borderWidth→number px bind; borderRadius→number px; ✱borders→borders with help text "overrides Border colour/width".
- **line:** direction→segmented; color→color bind; ✱lineWidth→number px min 0.25 step 0.25; style→select solid/dashed/dotted.
- **image:** src→text bind; objectFit→select; dataField→field optional.
- **barcode:** value→text bind; format→select CODE128/EAN13/CODE39 **plus the stored value if not in the list**; showText→switch; ✱dataField→field optional.
- **qrcode:** value→text bind; errorLevel→select; ✱size→number px (help: "image resolution; printed size follows the element box"); ✱dataField→field optional.
- **crosstab:** rowField, columnField, valueField→field; valueFunction→select.
- **chart:** backgroundColor→color. notInPanel: chartData (bespoke).
- **table:** repeatHeader→switch; dataField→field optional. notInPanel: tableData (bespoke).
- **subreport:** masterField, childField→field optional. notInPanel: reportId, reportPath, parameters (bespoke), subParts (render-only).

- [ ] **Step 1:** Write the 11 schema files + `schema/index.ts`; `bun run typecheck` must pass (proves full coverage).
- [ ] **Step 2:** Rewire `ElementProperties.tsx`; strip the moved rows out of Chart/Table/Subreport panels; delete the 7 files.
- [ ] **Step 3:** Add EN + TH `help` strings for every def and the new labels.
- [ ] **Step 4:** `grep -rn "TextProperties\|LineProperties\|RectangleProperties\|ImageProperties\|BarcodeProperties\|QRCodeProperties\|CrossTabProperties" lib` → no hits.
- [ ] **Step 5:** typecheck + lint clean; `bun run check:report-engine` green (panel-only change).
- [ ] **Step 6:** Commit: `feat(designer): schema-driven property panel for all element types`.

### Task 5: Verify in the browser, push, host pointer

- [ ] **Step 1:** `bun run dev:dev` (host root), open a Report Template converted from FRX in the designer.
- [ ] **Step 2:** Without editing, click through 5+ elements of different types, save, reopen *History/Versions* diff (or compare template content before/after) → content unchanged (Review Focus 1).
- [ ] **Step 3:** On a line: set width 2 → canvas thicker. On a text: border top solid → width 2 → red → dashed → still width 2 red (RF 5). Toggle ƒ on font size, enter `{qty}` → bound highlight shows (RF 2). Tick/untick all printOn → saved XML has no printOn (RF 3). Barcode with `QR` format shows `QR` (RF 4, if a template has one).
- [ ] **Step 4:** Ctrl+Z after typing a number undoes the whole burst in one step.
- [ ] **Step 5:** Switch locale to TH: every row has a Thai label and tooltip.
- [ ] **Step 6:** Push plugin branch, open PR in `carmen-backstage-plugin-reporting`; after it merges, bump the submodule pointer in host branch `feature/report-property-panel-schema` and open the host PR (merge commit, not squash, only if the user asks to merge).
