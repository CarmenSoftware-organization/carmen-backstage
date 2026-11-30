# Combined Dialog XML + Preview Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Report Template Edit, the "Dialog XML" tab shows the XML editor and the Dialog Preview together, and the Preview tab goes away.

**Architecture:** `DialogPreview` learns to keep the last valid parse and render it read-only while the current XML fails to parse. `ReportTemplateEdit` puts the editor and the preview inside the `dialog` panel: side by side at `2xl` (1400px), stacked below that.

**Tech Stack:** React 19 + TypeScript, Tailwind v4, existing `XmlEditor` (CM6) and `DialogPreview`.

**Spec:** `docs/superpowers/specs/2026-11-30-dialog-xml-preview-combined-tab-design.md`

## Global Constraints

- Split breakpoint is `2xl` (1400px from `tailwind.config.js` `screens.2xl`), **not** `xl`.
- No new state in `ReportTemplateEdit` for the dialog: editor and preview both read/write `formData.dialog`.
- Never modify `src/components/ui/`. No new libraries.
- Every new user-facing string goes in **both** `src/i18n/en.ts` and `src/i18n/th.ts`.
- Per the user's standing preference: **no new test files and no test steps**. Run `bun run typecheck` and `bun run lint`. The existing suites (`bun run test`) must still pass before merge.

## Review Focus

1. **Switching templates or reloading while the XML is broken**: the stale render must not be a previous template's dialog. Empty XML clears the remembered parse (Task 1 Step 1).
2. **Dragging while the XML is stale**: drag/drop and the property panel must not be mounted, so nothing can write the old layout back over the XML being typed (Task 1 Step 1).
3. **`hidden` vs `display:grid`**: putting `grid` on the same element that carries `hidden` can override Tailwind's `[hidden]` rule and show the panel on other tabs. The grid goes on an inner div (Task 2 Step 2).
4. **Sticky card taller than the viewport at 1366×768**: the right card is `lg:sticky`. If the stacked editor plus preview are taller than the screen, the bottom of the preview is unreachable. The preview pane needs its own max height and scrolling (Task 2 Step 2, checked in Task 3).
5. **The read-only fallback below 768px** (`wide` false) still shows the stale notice and no editor (Task 1 Step 1, checked at 390px in Task 3).

---

### Task 1: DialogPreview keeps the last valid render

**Files:**
- Modify: `src/components/DialogPreview.tsx`
- Modify: `src/i18n/en.ts` (`components.dialogPreview` block, ~line 820)
- Modify: `src/i18n/th.ts` (`components.dialogPreview` block, ~line 598)

**Interfaces:**
- Produces: `DialogPreview` keeps its props unchanged (`xml`, `onChange?`, `onDragActiveChange?`). Its behaviour changes only when `parseDialogXml(xml).ok === false`.

- [ ] **Step 1: Remember the last successful parse and render it stale**

In `DialogPreview`:
- Use `const [lastValid, setLastValid] = useState<DialogParseResult | null>(null)`. Update it with React's adjust-state-during-render pattern: `if (parsed.ok && parsed !== lastValid) setLastValid(parsed)`. Do **not** write a ref during render, because eslint `react-hooks` flags it. Clear it (`setLastValid(null)`) when `!xml.trim()`. Import the type `DialogParseResult` from `../utils/dialogXml`.
- Branches, in order:
  1. Empty XML: the existing `EmptyState`, unchanged.
  2. `!parsed.ok` and `lastValid` is null: the existing red box, unchanged.
  3. `!parsed.ok` and `lastValid` is set: render the normal body from `lastValid`, **forced read-only**. That means the `CellBlock` grid branch, never `DialogLayoutEditor`, and none of the `narrowScreen` hints. Above the canvas, show a warning strip in the same markup as the existing notices list (`border-warning/40 bg-warning/10`, `AlertTriangle`). It reads `t('components.dialogPreview.staleNotice')` followed by the parse detail (`parsed.errorDetail`, or `requiresDialogRoot` when `parsed.error === 'noDialogRoot'`) in `text-muted-foreground`.
  4. `parsed.ok`: the existing render, unchanged.
- Factor the shared body (header badges + notices + canvas) into a local render helper that takes `(result, editable)`, so branches 3 and 4 do not duplicate the JSX.

- [ ] **Step 2: Add the i18n key in both catalogs**

`components.dialogPreview.staleNotice`:
- en: `'XML is invalid — showing the last valid preview. Fix the XML to edit the layout again.'`
- th: `'XML ไม่ถูกต้อง — กำลังแสดงตัวอย่างล่าสุดที่ถูกต้อง แก้ XML ให้ถูกก่อนจึงจะจัดวางได้อีก'`

- [ ] **Step 3: Static checks**

Run: `bun run typecheck && bun run lint`
Expected: exit 0, no new warnings in `DialogPreview.tsx`.

- [ ] **Step 4: Commit**

```bash
git add src/components/DialogPreview.tsx src/i18n/en.ts src/i18n/th.ts
git commit -m "feat(dialog-preview): keep the last valid render while the XML is broken"
```

### Task 2: Merge the Preview tab into the Dialog XML tab

**Files:**
- Modify: `src/pages/ReportTemplateEdit.tsx` (`activeTab` union `:187`, `XML_TABS` `:694-700`, panels `:1522-1582`)
- Modify: `src/i18n/en.ts:3577`, `src/i18n/th.ts:4431` (remove `previewTab`)

**Interfaces:**
- Consumes: `DialogPreview` from Task 1 (same props).

- [ ] **Step 1: Drop the `preview` tab**

- Remove `'preview'` from the `activeTab` union and the `{ id: 'preview', … }` entry in `XML_TABS`.
- Delete the `<div hidden={activeTab !== 'preview'}>` panel.
- Delete `pages.reportTemplates.previewTab` from both catalogs. `grep -rn previewTab src` must return nothing afterwards.

- [ ] **Step 2: Lay out editor + preview in the `dialog` panel**

- Keep `<div hidden={activeTab !== 'dialog'}>` as the outer element with **no** display classes. Inside it, add `<div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">`.
- First child: the existing `XmlEditor` for `dialog`, unchanged except `minHeight`. Use `const splitView = useMediaQuery('(min-width: 1400px)')` (from `../hooks/useMediaQuery`). Set `minHeight={splitView ? 360 : 240}`, and keep `maxHeight={splitView ? EDITOR_MAX_HEIGHT : 320}`.
- Second child: `<div className="min-w-0 lg:overflow-y-auto lg:max-h-[calc(100vh-30rem)] 2xl:max-h-[calc(100vh-21rem)]">` wrapping the existing `<DialogPreview xml={formData.dialog} onChange={editing ? handleXmlChange('dialog') : undefined} onDragActiveChange={handleDialogDragActive} />`. The `30rem` is a starting value, to be tuned in Task 3. Below `lg`, the page scrolls normally, so the pane has no cap there.
- Update the comment above the `TabStrip` (`:1505`) so it no longer implies a separate Preview tab.

- [ ] **Step 3: Static checks + existing suite**

Run: `bun run typecheck && bun run lint && bun run test src/pages/ReportTemplateEdit.test.tsx`
Expected: all exit 0. That test file mocks `DialogPreview` as `data-testid="dialog-preview"`. If a test clicked the Preview tab, update it to find the preview inside the Dialog XML tab. Do not add new tests.

- [ ] **Step 4: Commit**

```bash
git add src/pages/ReportTemplateEdit.tsx src/pages/ReportTemplateEdit.test.tsx src/i18n/en.ts src/i18n/th.ts
git commit -m "feat(report-template): show Dialog XML and its preview in one tab"
```

### Task 3: Browser verification (manual, by the main session)

Not a subagent task. Use the `carmen-blue-backstage-ui-design` skill's five sizes on `http://localhost:3304/report-templates/0ee32b54-f632-4910-8d1a-4dfae2679e11/edit`, in edit mode:

- [ ] **1920 and 4K:** editor and preview sit side by side. Typing `<Look` mid-line shows the stale notice and keeps the old fields, and drag handles disappear. Finishing the tag brings drag back and updates the preview.
- [ ] **1366×768:** stacked. The whole preview is reachable by scrolling inside its pane while the card is sticky. Tune the `30rem` from Task 2 if it is not.
- [ ] **Tablet (768–1023) and 390px:** stacked, and the page scrolls. At 390, the read-only preview plus the stale notice render. Use the iframe probe from the memory note `reference_iframe_viewport_probe`.
- [ ] **TH and EN:** the stale notice text appears in both languages, and the Preview tab is gone from the strip.
- [ ] **Drag a field in the preview:** the XML editor updates, the cursor does not throw an error, and Save becomes dirty.
- [ ] Commit any value tuned here: `fix(report-template): tune stacked preview height`.
