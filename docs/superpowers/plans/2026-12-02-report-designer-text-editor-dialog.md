# Report Designer Text Editor Dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Text elements and table cells keep one `content` field, edited via a large popup with a click-to-insert list of fields/parameters.

**Architecture:** A pure `normalizeTextFields(report)` folds `expression`/`dataField` into `content` inside `loadReport`; writers (converter, canvas drop, factories, panels) stop producing the old fields; a new `TextEditorDialog` (host Radix `Dialog`) is opened from a `…` button beside the Text box. `engine/` is not touched — its `expression || content || dataField` fallback keeps unsaved old templates printing.

**Tech Stack:** React 19 + TypeScript, Zustand store, host shadcn `Dialog`, designer i18n (`useT`).

**Spec:** `docs/superpowers/specs/2026-12-02-report-designer-text-editor-dialog-design.md`

## Global Constraints

- All paths below are under `src/carmenReportDesigner/` unless they start with `src/components` or `docs/`.
- **No changes in `engine/`.** `bun run check:report-engine` must pass unchanged.
- No new libraries. No new `*.test.ts(x)` files (user preference — skip test steps; static checks still run).
- Backstage tsconfig targets ES5 without `downlevelIteration`: do not `for…of` over strings, Sets, Maps or typed arrays — use `Object.keys`, `.forEach`, index loops.
- `Image`/`Barcode`/`QR`/`Table` element-level `dataField` are out of scope — only `TextElement` and `TableCell` text fields change.
- Every user-facing string goes in both `i18n/en.ts` and `i18n/th.ts`.
- Work on branch `feature/report-designer-text-editor-dialog` off `main` (create it before Task 1; commit the spec + this plan as its first commit).
- Per-task gate: `bun run typecheck && bun run lint` from the repo root, both clean.

## Review Focus

1. **Bare `dataField` with empty `content`** (e.g. `Amount`) — must move verbatim, not become `{Amount}`, or the print changes. (Task 1 step 2 check.)
2. **Element with both `content` = label and `expression` = formula** (FastReport-converted) — after load, `content` is the formula; preview/print show the same value as before. (Task 1 step 2 check + Task 5 manual.)
3. **Opening a template does not raise the host unsaved-changes guard** — normalization happens in `loadReport`, before the designer's `onChange` subscription. (Task 5 manual.)
4. **Insert with a text selection / caret at end / empty box** — selection replaced, caret after the token, focus stays in the textarea. (Task 3 manual.)
5. **Report with no data sources and not embedded** — dialog still opens; tree shows an empty-state line, no crash. (Task 3 manual.)

---

### Task 1: `normalizeTextFields` + wire into `loadReport`, deprecate old fields

**Files:**
- Create: `utils/normalizeTextFields.ts`
- Modify: `store/designerState.ts:870-879` (`loadReport`)
- Modify: `types/index.ts:162-163` (`TextElement`), `types/index.ts:89-90` (`TableCell`)

**Interfaces:**
- Produces: `export function normalizeTextFields(report: Report): Report` — returns a new report object (do not mutate input); returns the **same** reference when nothing needed changing.
- Produces: `export function foldTextFields<T extends { content?: string; dataField?: string; expression?: string }>(item: T): T` — the per-item rule (exported so Step 2 can call it directly).

- [ ] **Step 1: Implement `foldTextFields` and `normalizeTextFields` in `utils/normalizeTextFields.ts`**

Per-item rule (spec §1), using trimmed emptiness checks but keeping the original untrimmed value:
1. `expression?.trim()` non-empty → `content = expression`
2. else `content?.trim()` non-empty → keep `content`
3. else `dataField?.trim()` non-empty → `content = dataField` **verbatim** (no `{}` wrapping)
4. else `content = content ?? ""`
Then delete `expression` and `dataField` keys. Idempotent.

`normalizeTextFields` walks `Object.keys(report.elements)`: `type === "text"` → fold the element; `type === "table"` → fold every `tableData.cells[r][c]` (leave the table's own `dataField`). Use `Object.keys` / `.map`, no `for…of`.

- [ ] **Step 2: Sanity-check the rule with a throwaway script (not committed)**

Run from repo root:
```bash
bun -e 'import {foldTextFields as f} from "./src/carmenReportDesigner/utils/normalizeTextFields.ts";
console.log(JSON.stringify([
 f({content:"", dataField:"Amount"}),
 f({content:"Label", expression:"=Concat(\"A\", {x})"}),
 f({content:"", dataField:"{qty}"}),
 f({content:"Hi [BU.Name]"}),
 f(f({content:"", expression:"=1+1"}))]))'
```
Expected: `[{"content":"Amount"},{"content":"=Concat(\"A\", {x})"},{"content":"{qty}"},{"content":"Hi [BU.Name]"},{"content":"=1+1"}]`

- [ ] **Step 3: Call it in `loadReport`** — `set({ report: normalizeTextFields(report), …rest unchanged })`. `lib/store.tsx:11` already routes the initial report through `loadReport`; confirm no other `set({ report: … })` path loads a *file* (`setReport` is for in-session edits — leave it).

- [ ] **Step 4: Mark the old fields deprecated** — on `TextElement.dataField`, `TextElement.expression`, `TableCell.dataField`, `TableCell.expression` add `/** @deprecated folded into `content` on load (normalizeTextFields); kept optional so old JSON and the engine fallback still type-check. */`. Keep them optional.

- [ ] **Step 5: Gate** — `bun run typecheck && bun run lint && bun run check:report-engine` → all clean / pass.

- [ ] **Step 6: Commit** — `git add src/carmenReportDesigner/utils/normalizeTextFields.ts src/carmenReportDesigner/store/designerState.ts src/carmenReportDesigner/types/index.ts && git commit -m "feat(report-designer): fold text expression/dataField into content on load"`

---

### Task 2: Stop writing the old fields

**Files:**
- Modify: `convert/frx/elements.ts:102-105` and `:305`
- Modify: `lib/components/Canvas/Canvas.tsx:188` (text drop only — **not** `:176`, that is the image drop)
- Modify: `utils/elementFactory.ts:76` (table cell seed)
- Modify: `lib/components/TableEditor/TableEditor.tsx:28` (`freshCellStyle` Omit type) and `:530` (display)
- Modify: `lib/components/Elements/TextContent.tsx:22-46`, `lib/components/Elements/TableContent.tsx:~128-140`

**Interfaces:**
- Consumes: nothing from Task 1 at the type level (fields stay optional).

- [ ] **Step 1: Converter** — in `elements.ts` `r.converted` branch: `el.content = r.expression !== undefined ? r.expression : (r.content ?? "")`; remove the `el.expression = …` line; warning text unchanged. At `:305` (`addPlainText`) assign `el.content = p.text` instead of `el.expression`.
- [ ] **Step 2: Canvas text drop** — `Canvas.tsx:188`: delete `el.dataField = field;` (`el.content = field` stays).
- [ ] **Step 3: Cell factory / TableEditor** — `elementFactory.ts:76`: drop the `dataField` seed. `TableEditor.tsx:28`: Omit only `'id' | 'content'`. `:530`: display `cell.content || (cell.diagonalLine ? "/" : "")`.
- [ ] **Step 4: Design-mode text + preview heuristic** — `TextContent.tsx` `designText`: show `content` only (keep the `FIELD_REF` → `[x]` display). `formatByFieldName` (`TextContent.tsx`) and the matching block in `TableContent.tsx`: read `ref = content`, and return the text unchanged when `content.trim().startsWith("=")`. Preview evaluation (`evaluateExpression(element.expression || element.content || …)`) may stay — after Task 1 only `content` exists.
- [ ] **Step 5: Check no other writer remains** — `grep -rn "dataField\s*[:=]\|\.expression\s*=\|expression:" src/carmenReportDesigner --include=*.ts --include=*.tsx | grep -v "^src/carmenReportDesigner/engine/"` — every remaining hit must be image/barcode/QR/table-element `dataField`, per-property `expressions`, converter `TotalDef`, or the frx `text.ts` result object. Note any other hit in the task report.
- [ ] **Step 6: Gate** — `bun run typecheck && bun run lint && bun run check:report-engine`.
- [ ] **Step 7: Commit** — `git commit -am "refactor(report-designer): write text into content only"`

---

### Task 3: `TextEditorDialog`

**Files:**
- Create: `lib/components/PropertyPanel/TextEditorDialog.tsx`
- Modify: `i18n/en.ts`, `i18n/th.ts` (props section, near `textContent` at en `:220`)

**Interfaces:**
- Produces:
  ```ts
  export interface TextEditorDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    value: string;
    onSave: (next: string) => void; // called once on OK
  }
  export function TextEditorDialog(props: TextEditorDialogProps): JSX.Element
  ```
- Consumes: `useDesignerStore((s) => s.report.dataSources)`, `useHost()` (`embedded`, `parameterNames`, `mainSourceName`), `BU_PARAM_KEYS`, `PARAM_PREFIX` from `engine/params`, `Dialog*` from `src/components/ui/dialog`, `useT`.

- [ ] **Step 1: i18n keys** (en / th):
  - `props.text`: "Text" / "ข้อความ"
  - `props.editText`: "Edit text" / "แก้ไขข้อความ"
  - `props.editTextHint`: "Click a name to insert it at the cursor. Start with = for a formula." / "คลิกชื่อเพื่อแทรกที่ตำแหน่งเคอร์เซอร์ ขึ้นต้นด้วย = เพื่อเขียนสูตร"
  - `props.filterNames`: "Filter names" / "ค้นหาชื่อ"
  - `props.noInsertables`: "No fields or parameters available" / "ไม่มี field หรือ parameter ให้เลือก"
  - reuse existing `t.props.parameters`, `t.props.businessUnit`, `t.props.mainData(name)`, and common OK/Cancel keys if present (else add `props.ok` "OK"/"ตกลง", `props.cancel` "Cancel"/"ยกเลิก").

- [ ] **Step 2: Implement the dialog**
  - Local `draft` state, reset from `value` each time `open` turns true.
  - `DialogContent` wide (`sm:max-w-4xl`), app Tailwind tokens only (portal is outside `.rd-root`). Body: `grid md:grid-cols-[1fr_240px] gap-3`, stacks below `md`.
  - Left: `<textarea>` `font-mono text-sm min-h-[320px]`, `autoFocus`, ref kept for insertion. Below it the hint line `text-xs text-muted-foreground`.
  - Right: filter `<input>` then a scrollable (`max-h-[360px] overflow-auto`) list of groups, same order and tokens as the Data tab:
    - Parameters → `[${PARAM_PREFIX}${n}]` (only `host.embedded`)
    - Business Unit → `[${k}]`, label `k.replace(/^BU\./, "")` (only `host.embedded`)
    - Main source (`role === "main"`), title `t.props.mainData(host.mainSourceName?.trim() || main.name)` → `{${f.name}}`
    - Each other source, title = source name → `{${f.name}}`
    - Filter: case-insensitive substring on the label; hide empty groups; if all empty show `noInsertables`.
    - Items are `<button type="button">` so they are keyboard-reachable.
  - Insert algorithm (caret semantics are a decision, not derivable):
    ```ts
    const ta = ref.current!; const s = ta.selectionStart, e = ta.selectionEnd;
    const next = draft.slice(0, s) + token + draft.slice(e);
    setDraft(next);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(s + token.length, s + token.length); });
    ```
    Use `onMouseDown={(ev) => ev.preventDefault()}` on items so the textarea keeps its selection.
  - Footer: Cancel (closes, discards) / OK (`onSave(draft)` then close). `Ctrl/⌘+Enter` in the textarea = OK. Esc is handled by Radix. Stop keydown propagation inside the dialog so designer shortcuts (Delete, arrows) don't fire on the canvas.

- [ ] **Step 3: Gate** — `bun run typecheck && bun run lint`.
- [ ] **Step 4: Commit** — `git add … && git commit -m "feat(report-designer): text editor dialog with insertable fields"`

---

### Task 4: Single Text row in Text and Cell property panels

**Files:**
- Modify: `lib/components/PropertyPanel/TextProperties.tsx:42-55`
- Modify: `lib/components/PropertyPanel/CellProperties.tsx:69-82`

**Interfaces:**
- Consumes: `TextEditorDialog` (Task 3), `t.props.text`, `t.props.editText`.

- [ ] **Step 1: TextProperties** — replace the three rows with one `PropRow label={t.props.text}`: the existing `prop-textarea` (`rows={3}`, `value={element.content}`) plus a small icon button (`Icon name="…"` or a `…` glyph, `title`/`aria-label` = `t.props.editText`) that sets `open`. Render `<TextEditorDialog value={element.content} onSave={(v) => set({ content: v })} …/>`. One `onUpdate` call on save = one undo step.
- [ ] **Step 2: CellProperties** — same, with `patchCell({ content: v })`; keep the cell's single-line `prop-input` beside the button.
- [ ] **Step 3: Remove now-unused i18n keys?** — keep `dataField`/`expression` keys if any other component still uses them (`grep -rn "t.props.dataField\|t.props.expression\b"`); delete `content` key only if unused.
- [ ] **Step 4: Gate** — `bun run typecheck && bun run lint`.
- [ ] **Step 5: Commit** — `git commit -am "feat(report-designer): one Text field with editor button for text and cells"`

---

### Task 5: Manual verification (browser) + final gates

No code unless a check fails.

- [ ] **Step 1:** `bun run test && bun run typecheck && bun run lint && bun run check:report-engine` — existing suites must stay green.
- [ ] **Step 2 (browser, `bun run dev:dev`, port 3304):** open a FastReport-converted template → open it (no unsaved-changes prompt on open — Review Focus 3) → select a converted text → Text box shows the `=Concat(…)` formula → Preview shows the same values as before the change (compare with `git stash` build or prod `carmen-backstage.vercel.app`).
- [ ] **Step 3:** `…` opens dialog; filter narrows list; click a field with a selection → selection replaced, caret after token; Ctrl/⌘+Enter saves; Cancel discards; undo reverts in one step.
- [ ] **Step 4:** table cell — same via CellProperties; drag a field from Data tab onto empty canvas → new text with `content` only (inspect via debug/save JSON).
- [ ] **Step 5:** Thai UI labels; 390px — dialog stacks vertically.
- [ ] **Step 6:** report the results, including anything skipped.
