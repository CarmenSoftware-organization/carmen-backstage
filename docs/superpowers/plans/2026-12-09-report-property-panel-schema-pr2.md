# Report Property Panel Schema — PR 2 (usability) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the schema-driven Property Panel usable at its real width: nothing clipped, multi-select editing, band rows that apply only to their band type, section state that survives selection changes, and search that also matches tooltips.

**Architecture:** Builds on PR 1 (`feature/property-panel-schema`, plugin PR #2). A def gains `wide` (editor spans the full row under its label). `SchemaSections` takes a list of elements instead of one and reports per-def mixed state; writes still go through `writeElements(ids, writes)`, except borders, which are computed per element. Band rows consult one `BAND_PROP_APPLIES` map.

**Tech Stack:** React 19 + TypeScript (ES5 target), Zustand 5 designer store, designer-local i18n, `.rd-root` CSS (supports `@container`).

**Spec:** `docs/superpowers/specs/2026-12-09-report-property-panel-schema-design.md` (sections Multi-select, Bands, Layout & CSS, Search / A-Z)

## Global Constraints

- Code lives in the plugin submodule `src/plugins/reporting`, branch **`feature/property-panel-schema-pr2`** created from `feature/property-panel-schema` (PR 1 head `77cca22`). Never commit to `main` or to the PR 1 branch. Paths below are relative to `carmenReportDesigner/lib/components/PropertyPanel/` unless they start with `carmenReportDesigner/`.
- No new `*.test.ts(x)` files (user rule). Verification = `bun run typecheck`, eslint on changed files, `bun run check:report-engine`, `bun -e` one-liners, browser checks.
- No change to `types/`, `engine/`, `convert/` or the XML format.
- Untouched templates must save byte-identically; focusing/blurring a control without typing writes nothing (PR 1 `NumberInput` `focusText` rule applies to every editor, including mixed values).
- Editing one field never rewrites another; in multi-select every element keeps its own value for every field the user did not edit.
- One undo step per edit burst: all writes of one user action, across all selected elements, land inside one `snapshotForElements` burst.
- ES5: no `for…of` over strings/Sets/Maps, no Set spread.
- New strings in both `carmenReportDesigner/i18n/en.ts` and `th.ts`.
- Spec values: label column `--prop-name-col` **38%** with `min-width: 96px`; labels wrap to two lines, no ellipsis; below **280px** panel width rows stack (label above editor); numeric editors fill the value column with the unit as a suffix; tooltips are `title` + `aria-describedby`; section open/closed state persisted per section id in the designer store.

## Review Focus

1. **Multi-select of different types (text + line)** — only rows both types have are shown (common + shared keys); editing X moves both; one Ctrl+Z undoes both. Task 2 browser step.
2. **Mixed value, focus and leave** — two texts with font size 9 and 12 show `—`; clicking into the field and out writes nothing (both keep 9 and 12). Task 2 browser step.
3. **Multi-select border where one element has the edge and the other does not** — picking `dashed` on Top: the element with an edge keeps its width/colour and changes style; the one without gets `{dashed, 1, #000000}`. Task 2 `bun -e` step.
4. **Narrow panel (<280px)** — rows stack, no control has `scrollWidth > clientWidth`. Task 1 browser step.
5. **Band type gating** — `groupExpression` absent on a data band, present on a group header; a data band still shows data source/filter/sort. Task 3 browser step.

---

### Task 1: Layout — wide rows, label column, nothing clipped

**Files:**
- Modify: `PropertyPanel.css` (label column, label wrap, `.prop-row.is-wide`, container query, segmented/padding/border sizing)
- Modify: `schema/types.ts` (`PropDef.wide?: boolean`)
- Modify: `schema/SchemaSections.tsx` (pass `wide` to `PropRow`), `PropRow.tsx` (`wide?: boolean` → class `is-wide`; `aria-describedby` to a visually hidden help span)
- Modify: `schema/text.ts` (`content` wide), `schema/common.ts` (`printOn` wide), every def with editor `borders` or `padding` (wide)
- Modify: `BorderEdit.tsx` (width input → the `NumberInput` from `schema/editors.tsx`, exported), `ElementProperties.tsx` (Type badge row moves inside the Basic section as its first row)

**Interfaces:**
- Produces: `PropDef<T>.wide?: boolean`; `PropRow` props `wide?: boolean`, `help?: string` (existing); `export function NumberInput(props: { value: number | undefined; onCommit(v: number | undefined): void; min?: number; max?: number; step?: number; optional?: boolean; disabled?: boolean; ariaLabel?: string })` from `schema/editors.tsx`.

Layout rules:
- `.property-panel` gets `container-type: inline-size; container-name: props`.
- `--prop-name-col: 38%`, label `min-width: 96px`, `white-space: normal`, `-webkit-line-clamp: 2` with `display: -webkit-box`, no `text-overflow: ellipsis`.
- `.prop-row.is-wide`: label on its own line, editor spans label + value columns (ƒ column stays).
- `@container props (max-width: 280px)`: every `.prop-row` stacks like `.is-wide`.
- Segmented: buttons `flex: 1 1 0; min-width: 0`, label text `overflow: hidden` but the button gets `title` = full label (so "Right"/"Bottom" are readable on hover and fit at ≥300px).
- Padding grid: 2 × 2 (Top/Right, Bottom/Left), each input with `px`/ruler suffix.
- Border row: per side one line `[side label] [style select ≥ 72px] [width NumberInput] [colour swatch 28px]`.

- [ ] **Step 1:** Implement the CSS and props above.
- [ ] **Step 2:** typecheck + eslint clean.
- [ ] **Step 3:** Commit: `feat(designer): property rows never clip — wide rows, 38% labels, stacked below 280px`.
- [ ] **Step 4 (controller, browser):** on DEV open an FRX template in the designer, select a text; run in the page
  `[...document.querySelectorAll('.property-panel .prop-value *')].filter(e=>e.scrollWidth>e.clientWidth+1).length` → `0` at the default panel width and after dragging the panel to ~260px.

### Task 2: Multi-select editing

**Files:**
- Modify: `schema/SchemaSections.tsx` → props `{ elements: object[]; defs: PropDef<object>[]; onWrite(ids: string[], writes: PathWrite[]): void; ids: string[] }`
- Modify: `schema/editors.tsx` — `renderEditor(def, value, onWrite, ctx, mixed: boolean)`; mixed display: text/number/length placeholder `—` and empty value; switch indeterminate (`aria-checked="mixed"`); select extra disabled option `—` selected; color shows an empty swatch with `title` "Mixed"; segmented no active button; bandTypes checkbox `indeterminate` for types set on some elements.
- Create: `schema/multi.ts` — `sharedDefs(types: ElementType[]): PropDef<object>[]` (defs whose `key` appears in `schemaFor(t)` for every `t`, order of the first type) and `valueOf(elements: object[], key: string): { value: unknown; mixed: boolean }` (`mixed` when `JSON.stringify(getPath(e, key))` differs between any two elements).
- Modify: `ElementProperties.tsx` — accepts `elements: ReportElement[]`; with one element renders as today; with more renders `SchemaSections` only (no bespoke sections, no conditional formats, no ƒ buttons — `bind` ignored when `elements.length > 1`).
- Modify: `PropertyPanel.tsx:102,228-240` — pass all selected elements; remove the empty-hint branch for `length > 1`.
- Modify: `schema/borders.ts` usage in editors — for borders in multi-select, call `onWrite([id], bordersWrites(el.borders, side, change))` once **per element** (same user action ⇒ same burst ⇒ one undo step).
- Modify: i18n: `props.mixed` ("Mixed" / "หลายค่า").

**Interfaces:**
- Consumes: `schemaFor(type)` (`schema/index.ts`), `getPath`, `writeElements(ids, writes)`, `bordersWrites`.
- Produces: `sharedDefs`, `valueOf` as above; `SchemaSections` new props.

- [ ] **Step 1:** Implement `schema/multi.ts`.
- [ ] **Step 2:** Verify from host root:
  `bun -e 'import {valueOf} from "./src/plugins/reporting/carmenReportDesigner/lib/components/PropertyPanel/schema/multi.ts"; console.log(JSON.stringify(valueOf([{font:{size:9}},{font:{size:12}}],"font.size")), JSON.stringify(valueOf([{x:1},{x:1}],"x")))'`
  → `{"mixed":true} {"value":1,"mixed":false}` (an absent `value` key is fine for mixed).
- [ ] **Step 3:** Verify `sharedDefs`: `bun -e` printing `sharedDefs(["text","line"]).map(d=>d.key).join(",")` → contains `x,y,width,height,rotation,visible` and no `content`/`lineWidth`.
- [ ] **Step 4:** Verify per-element borders: `bun -e` showing that `bordersWrites({top:{style:"solid",width:2,color:"#f00"}},"top",{style:"dashed"})` and `bordersWrites({},"top",{style:"dashed"})` differ as in Review Focus 3.
- [ ] **Step 5:** Implement mixed editors, `SchemaSections` multi, `ElementProperties`/`PropertyPanel` wiring.
- [ ] **Step 6:** typecheck + eslint + `check:report-engine`.
- [ ] **Step 7:** Commit: `feat(designer): edit shared properties of several selected elements`.
- [ ] **Step 8 (controller, browser):** Review Focus 1 and 2 on DEV (shift-click two texts with different sizes; then a text + a line).

### Task 3: Band rows only where they apply

**Files:**
- Create: `bandApplies.ts` — `export const BAND_PROP_APPLIES: Record<"groupExpression" | "dataSourceId" | "filterExpression" | "sortExpressions" | "printOnBottom" | "keepGroupTogether", BandType[]>` = `groupExpression: ["groupHeader"]`, `dataSourceId: ["data"]`, `filterExpression: ["data"]`, `sortExpressions: ["data"]`, `printOnBottom: ["reportFooter"]`, `keepGroupTogether: ["groupHeader"]`; `export function bandShows(key, type: BandType): boolean`.
- Modify: `PropertyPanel.tsx:298-322` (groupExpression, dataSource rows), `BandConditions.tsx:41,130-137` — replace the inline type checks with `bandShows`.
- Modify: band rows get `help` tooltips (EN+TH keys `helpBand*`) and units (`bandHeight` ruler unit already; add for any numeric).

**Interfaces:**
- Produces: `BAND_PROP_APPLIES`, `bandShows`.

- [ ] **Step 1:** Implement `bandApplies.ts` and replace the checks (behaviour for data/reportFooter/groupHeader rows must stay exactly as today; only `groupExpression` becomes hidden outside group headers).
- [ ] **Step 2:** typecheck + eslint.
- [ ] **Step 3:** Commit: `feat(designer): band rows show only for band types they apply to`.
- [ ] **Step 4 (controller, browser):** Review Focus 5.

### Task 4: Section state that survives selection, search that matches tooltips

**Files:**
- Modify: `carmenReportDesigner/store/designerState.ts` — UI state `propSectionOpen: Record<string, boolean>` (default `{}`), action `setPropSectionOpen(id: string, open: boolean)`; not part of history, not part of the report.
- Modify: `PropSection.tsx` — optional `id?: string`; with `id`, open state reads/writes the store (default open when absent); without `id`, local state as today.
- Modify: `schema/SchemaSections.tsx` — pass `id={"el:" + sectionId}`; `PropertyPanel.tsx` band/page sections pass `id="band:<key>"` / `id="page:<key>"`.
- Modify: `propGridFilter.ts` — a row also matches when its label's `title` (help text) contains the query (case-insensitive); A-Z still sorts by label text.

**Interfaces:**
- Consumes: PR 1 `PropRow` `help` → label `title`.

- [ ] **Step 1:** Implement store state/action and `PropSection` `id`.
- [ ] **Step 2:** Implement the `title` match in `propGridFilter.ts`.
- [ ] **Step 3:** typecheck + eslint.
- [ ] **Step 4:** Commit: `feat(designer): remember collapsed sections; search matches tooltips`.
- [ ] **Step 5 (controller, browser):** collapse "Border" on a text, select another text → still collapsed; search `thickness` (EN) / `ความหนา` (TH) finds Line Width and border width rows.

### Task 5: Verify, push, PR (controller)

- [ ] Re-run Review Focus 1–5 together on DEV with an FRX-converted template; open designer, select several elements without typing, Save & close → page bar "No changes".
- [ ] With the user's OK: push `feature/property-panel-schema-pr2`, open plugin PR **based on `feature/property-panel-schema`** (stacked on PR #2 — do not delete that base branch before this PR is retargeted, or GitHub closes it permanently).
