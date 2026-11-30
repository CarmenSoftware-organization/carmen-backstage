# Report Template Edit — BU Scope + Report Group pickers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the free-text Allow/Deny BU chip inputs with a 3-mode BU scope + BU multiselect, and the free-text list-template Report Group input with a creatable combobox fed by existing groups.

**Architecture:** Frontend only. Pure helpers convert between the stored `allow_business_unit` / `deny_business_unit` pair and a `{ mode, codes }` model; the page holds the model in `formData` and serialises back to the unchanged CSV payload. Report groups are derived client-side by paging the existing list endpoint; a new `useTypeahead`-based combobox renders them with an "add new" row.

**Tech Stack:** React 19 + TypeScript, existing `BusinessUnitMultiSelect`, `useTypeahead`, i18n catalogs `src/i18n/{en,th}.ts`.

**Spec:** `docs/superpowers/specs/2026-11-30-report-template-bu-scope-design.md`

## Global Constraints

- **No new test files** (user rule): skip any "write the failing test" step. Existing suites must still pass — Task 5 updates `ReportTemplateEdit.test.tsx` where it drives the old UI.
- Every task ends with `bun run typecheck` and `bun run lint` clean.
- No backend/schema/API change. Payload keeps `allow_business_unit` / `deny_business_unit` as **CSV strings** (`''` = empty), as today.
- Form templates: BU scope locked to "All business units (form template)", payload sends `''` for both; Report Group keeps the `FORM_REPORT_GROUPS` `<select>` unchanged.
- Form↔list toggle must stay lossless: BU scope state survives a list→form→list round-trip (only the payload blanks it).
- BU identity name-first: chips show BU name, code secondary (already how `BusinessUnitMultiSelect` renders).
- Never `alert()`/`window.confirm()`; catch blocks use `devLog` / `getErrorDetail` from `utils/errorParser.ts`.
- New fetching hook follows `agent-os/standards/hooks/fetch-race-guards.md`.
- Both EN and TH catalogs get every new key.

## Review Focus

1. **Legacy record where allow − deny is empty** (e.g. allow `[A]`, deny `[A]` → today *no* BU sees it). Derive gives mode `only`, codes `[]`, `simplified: true`; the note must show and save is blocked by the empty-selection error, so the user consciously picks — never silently becomes "all". (Task 1 helper contract, Task 3 wiring.)
2. **Loading a legacy both-lists record must not mark the page dirty** — `savedFormData` is built from the same derived value. (Task 3.)
3. **Groups fetch fails** → combobox still accepts typed text, shows muted load-failed line + retry; save works. (Task 4.)
4. **Typed group differing only by case** (`inventory` vs existing `Inventory`) → stored as `Inventory`; no "add new" row offered. (Task 4.)
5. **Escape inside an open dropdown** (BU multiselect or group combobox) closes the dropdown, not the page's cancel shortcut. (Tasks 2, 4: pass `onOpenChange`; Task 3 gates `useGlobalShortcuts` `onCancel` while any dropdown is open.)

---

### Task 1: BU scope pure helpers

**Files:**
- Create: `src/pages/reportTemplates/buScope.ts`

**Interfaces:**
- Produces:
  - `export type BuScopeMode = 'all' | 'only' | 'except';`
  - `export interface BuScope { mode: BuScopeMode; codes: string[] }` — `codes` always trimmed, de-duped, sorted (`localeCompare`).
  - `export function parseBuList(v: unknown): string[]` — accepts CSV string, `string[]`, `null/undefined`; mirrors `micro-report/model/availability.go` `ParseBuList` (split on `,`, trim, drop empty; non-string array items ignored).
  - `export function deriveBuScope(allow: unknown, deny: unknown): BuScope & { simplified: boolean }`
    - allow non-empty → `{ mode: 'only', codes: allow − deny, simplified: deny.length > 0 }`
    - else deny non-empty → `{ mode: 'except', codes: deny, simplified: false }`
    - else `{ mode: 'all', codes: [], simplified: false }`
  - `export function buScopePayload(scope: BuScope): { allow_business_unit: string; deny_business_unit: string }` — `only` → allow = codes joined `,`, deny `''`; `except` → allow `''`, deny = codes; `all` → both `''`.
  - `export function normalizeCodes(codes: string[]): string[]` — the trim/dedupe/sort used above; Task 3 runs picker output through it so `hasChanges` is order-stable.

- [ ] **Step 1: Implement the five exports above in `buScope.ts`.**
- [ ] **Step 2: `bun run typecheck && bun run lint`** — Expected: no errors.
- [ ] **Step 3: Commit** `feat(report-templates): BU scope mode helpers`

---

### Task 2: `BuScopeField` component

**Files:**
- Create: `src/pages/reportTemplates/BuScopeField.tsx`
- Modify: `src/i18n/en.ts`, `src/i18n/th.ts` (under `pages.reportTemplates`, beside `buScope` ~L3513 / ~L4370)

**Interfaces:**
- Consumes: `BuScope`, `BuScopeMode` (Task 1); `BusinessUnitMultiSelect` (`keyBy="code"`, `onOpenChange`).
- Produces:
  ```ts
  interface BuScopeFieldProps {
    value: BuScope;
    onChange: (next: BuScope) => void;
    editing: boolean;
    isForm: boolean;
    simplified: boolean;        // show legacy note
    error?: string;             // empty-selection error from the page
    onOpenChange?: (open: boolean) => void;
  }
  export function BuScopeField(props: BuScopeFieldProps): JSX.Element
  ```

- [ ] **Step 1: Add i18n keys** (EN / TH):
  - `buScopeModeAll`: `All business units` / `ทุกหน่วยธุรกิจ`
  - `buScopeModeOnly`: `Only selected` / `เฉพาะที่เลือก`
  - `buScopeModeExcept`: `All except selected` / `ทุกหน่วยธุรกิจ ยกเว้นที่เลือก`
  - `buScopeSimplified`: `This template had both Allow and Deny lists. It is shown here as one list with the same effect and will be saved this way.` / `เทมเพลตนี้เคยตั้งทั้งอนุญาตและไม่อนุญาต ระบบแสดงเป็นรายการเดียวที่ให้ผลเท่าเดิม และจะบันทึกในรูปแบบนี้`
  - `buScopeCodesRequired`: `Select at least one business unit` / `เลือกหน่วยธุรกิจอย่างน้อย 1 รายการ`
  - Remove `allowPlaceholder`, `denyPlaceholder`, `allow`, `deny` **only after** Task 3/5 drop their last use (grep before deleting).
- [ ] **Step 2: Implement `BuScopeField`.**
  - `isForm` → render `ReadOnlyField`-style line `allowPlaceholderForm` (same as today), nothing else.
  - Edit mode: three native `<input type="radio" name="bu_scope_mode">` with labels (pattern: `dashboardTemplates/DeployPanel.tsx:225`), then, when `mode !== 'all'`, `<BusinessUnitMultiSelect keyBy="code" value={codes} onChange={(c) => onChange({ ...value, codes: c })} onOpenChange={onOpenChange} />` with `aria-label` = the mode label. Switching mode keeps `codes`. `error` renders below as `text-xs text-destructive-ink`.
  - Read mode: `mode === 'all'` → single `allBusinessUnits` line (today's behaviour); else the mode label + `BusinessUnitMultiSelect disabled`.
  - `simplified` → muted `text-xs text-muted-foreground` note above the picker (edit and read mode).
- [ ] **Step 3: `bun run typecheck && bun run lint`** — Expected: clean.
- [ ] **Step 4: Commit** `feat(report-templates): BuScopeField with mode + BU multiselect`

---

### Task 3: Wire BU scope into `ReportTemplateEdit`

**Files:**
- Modify: `src/pages/ReportTemplateEdit.tsx` — `ReportTemplateFormData` (~L110), initial data (~L135), load (~L296-319), `handleChipChange` (~L465), `handleSubmit` validation (~L475-490) + payload (~L539-540), BU section JSX (~L1074-1120), shortcuts wiring.

**Interfaces:**
- Consumes: `deriveBuScope`, `buScopePayload`, `normalizeCodes`, `BuScope` (Task 1); `BuScopeField` (Task 2).

- [ ] **Step 1: Replace `allow_business_unit` / `deny_business_unit` in `ReportTemplateFormData` with `bu_scope: BuScope`** (initial `{ mode: 'all', codes: [] }`). Hold `simplified` in its own `useState<boolean>` (not in `formData`, so it never affects `hasChanges`); set it on load, clear on successful save.
- [ ] **Step 2: Load** — `const { simplified, ...scope } = deriveBuScope(template.allow_business_unit, template.deny_business_unit)`; put `scope` into `loaded` (so `savedFormData` matches — Review Focus 2). Delete the local `toCsv`.
- [ ] **Step 3: Change handler** — replace `handleChipChange` with `handleBuScopeChange(next: BuScope)` that stores `{ ...next, codes: normalizeCodes(next.codes) }` and clears `fieldErrors.bu_scope`.
- [ ] **Step 4: Validation** — in `handleSubmit`, when `!isForm && formData.bu_scope.mode !== 'all' && formData.bu_scope.codes.length === 0` set `errs.bu_scope = t('pages.reportTemplates.buScopeCodesRequired')`.
- [ ] **Step 5: Payload** — `...(isForm ? { allow_business_unit: '', deny_business_unit: '' } : buScopePayload(formData.bu_scope))`.
- [ ] **Step 6: JSX** — replace the two `ChipInput`s and the read-mode "all BUs" branch with `<BuScopeField value={formData.bu_scope} onChange={handleBuScopeChange} editing={editing} isForm={isForm} simplified={simplified} error={fieldErrors.bu_scope} onOpenChange={setBuPickerOpen} />`. Keep the skeleton branch.
- [ ] **Step 7: Escape gating** — add `const [buPickerOpen, setBuPickerOpen] = useState(false)` (and Task 4's `groupPickerOpen`); pass `onCancel` to `useGlobalShortcuts` only when neither is open (follow how `NewsEdit`/`TemplateEditDialog` gate Escape for `BusinessUnitMultiSelect` if they do; otherwise a guard in the handler).
- [ ] **Step 8: Remove now-unused imports** (`ChipInput` if unused) and unused i18n keys (`allow`, `deny`, `allowPlaceholder`, `denyPlaceholder`) after grep shows no remaining reference in `src/`.
- [ ] **Step 9: `bun run typecheck && bun run lint`** — Expected: clean. (`ReportTemplateEdit.test.tsx` will fail until Task 5 — expected.)
- [ ] **Step 10: Commit** `feat(report-templates): BU scope as one mode + BU picker on Edit page`

---

### Task 4: Report groups hook + creatable combobox, wired for list templates

**Files:**
- Create: `src/pages/reportTemplates/useReportGroups.ts`
- Create: `src/pages/reportTemplates/ReportGroupCombobox.tsx`
- Modify: `src/pages/ReportTemplateEdit.tsx` — list-template branch of the Report Group field (~L958-974)
- Modify: `src/i18n/en.ts`, `src/i18n/th.ts`

**Interfaces:**
- Consumes: `reportTemplateService.getAll(paginate: PaginateParams)` → `ApiListResponse<ReportTemplate>` (`paginate?.pages`); `useTypeahead` (reference implementation: `src/components/ClusterPicker.tsx`).
- Produces:
  - `export interface ReportGroupOption { name: string; count: number }`
  - `export function useReportGroups(enabled: boolean): { groups: ReportGroupOption[]; loading: boolean; error: boolean; retry: () => void }`
  - `export function ReportGroupCombobox(props: { id: string; value: string; onChange: (v: string) => void; groups: ReportGroupOption[]; loading: boolean; error: boolean; onRetry: () => void; invalid?: boolean; placeholder?: string; onOpenChange?: (open: boolean) => void }): JSX.Element`

- [ ] **Step 1: i18n keys** (EN / TH): `reportGroupAddNew`: `Add new group “{{name}}”` / `เพิ่มกลุ่มใหม่ “{{name}}”`; `reportGroupTemplateCount`: `{{count}} templates` / `{{count}} เทมเพลต`; `reportGroupLoadFailed`: `Couldn't load existing groups — you can still type one.` / `โหลดรายชื่อกลุ่มไม่สำเร็จ — ยังพิมพ์ชื่อกลุ่มเองได้`; `reportGroupRetry`: `Retry` / `ลองใหม่`.
- [ ] **Step 2: Implement `useReportGroups`.** When `enabled`, loop `getAll({ page, perpage: 100, advance: JSON.stringify({ where: { template_type: 'list', deleted_at: null } }) })` from page 1 until `page >= paginate.pages` or **20 pages** (cap), trim each `report_group`, drop empty, group by exact string with counts, sort by `name.localeCompare`. Race guard per `fetch-race-guards.md` (ignore results after unmount / re-run). Errors → `error: true` + `devLog`. `retry` re-runs.
- [ ] **Step 3: Implement `ReportGroupCombobox`** on `useTypeahead`:
  - Input text **is** the value (`onChange` on every keystroke) — typed text is never discarded, so the load-failure path is just "no options". *(Changes the spec's "revert on blur" — see spec update in Step 6.)*
  - Options: groups whose name contains the trimmed text, case-insensitive; each row shows name + `reportGroupTemplateCount`.
  - "Add new" row last, only when trimmed text is non-empty **and** no group equals it case-insensitively; picking it sets `onChange(trimmed)`.
  - On blur (and on pick), if trimmed text equals a group case-insensitively, `onChange(group.name)` — the existing spelling wins (Review Focus 4).
  - `error` → muted `reportGroupLoadFailed` line + `reportGroupRetry` link button calling `onRetry`; `loading` → `TypeaheadStatus` as other pickers.
  - `onOpenChange` reports the real dropdown state (per the typeahead learning: from the dropdown, not key events).
- [ ] **Step 4: Wire** — in the list branch replace `<Input id="report_group" …>` with `<ReportGroupCombobox id="report_group" value={formData.report_group} onChange={(v) => { setFormData((p) => ({ ...p, report_group: v })); setFieldErrors((p) => ({ ...p, report_group: '' })); }} {...useReportGroups(editing && !isForm)} invalid={!!fieldErrors.report_group} placeholder={t('pages.reportTemplates.reportGroupPlaceholder')} onOpenChange={setGroupPickerOpen} />` (call the hook at top level, not inline). Keep the error `<p>` and the required check in `handleSubmit`. Form branch untouched.
- [ ] **Step 5: `bun run typecheck && bun run lint`** — Expected: clean.
- [ ] **Step 6: Update the spec** Part 2 "Value" bullet: typed text is the value; on blur a case-insensitive match snaps to the existing spelling (replaces "revert on blur").
- [ ] **Step 7: Commit** `feat(report-templates): creatable report group combobox for list templates`

---

### Task 5: Bring the existing page test suite back to green

**Files:**
- Modify: `src/pages/ReportTemplateEdit.test.tsx` (no new test files)

The suite drives the old UI: `getByLabelText('Allow')` + `'BU1{Enter}'` (~L402-450) and types into Report Group for list templates (~L266, L282, L320).

- [ ] **Step 1:** Add `vi.mock('../services/businessUnitService')` (shape: `getAll` resolving `{ data: [{ id: 'b1', code: 'BU1', name: 'Bangkok One' }], paginate: { page: 1, perpage: 20, total: 1, pages: 1 } }`) and give the existing `reportTemplateService` mock a `getAll` resolving `{ data: [], paginate: { pages: 1 } }`.
- [ ] **Step 2:** Rewrite the three BU tests to the new UI, keeping their intent: (a) form mode hides the BU controls and shows the form-template line; (b) choose "Only selected", pick `Bangkok One`, switch to form, save → `create` called with `allow_business_unit: '', deny_business_unit: ''`; (c) same pick survives list→form→list (chip `Bangkok One` still present).
- [ ] **Step 3:** Report Group list tests: typing `inventory` and submitting still yields `report_group: 'inventory'` (typed text is the value). Keep the `tagName === 'INPUT'` assertion if the combobox input carries the label; otherwise assert the `combobox` role.
- [ ] **Step 4: Run** `bunx vitest run src/pages/ReportTemplateEdit.test.tsx` — Expected: all pass. Then `bun run test` — Expected: all pass.
- [ ] **Step 5: Commit** `test(report-templates): update Edit page tests for BU scope + group pickers`

---

### Task 6: Manual verification (user-run or browser)

- [ ] `bun run dev:localhost`, open `/report-templates/<list template id>/edit` → Edit:
  - BU scope: switch modes, pick BUs by name, save; reload shows the same mode/chips; empty "Only selected" refuses to save.
  - A record with both lists shows the simplified note and is not dirty on load.
  - Report Group: existing groups list with counts; type an existing name in other case → snaps; new name → "Add new" row; save.
  - Escape with a dropdown open closes only the dropdown.
  - Form template: BU line locked, Report Group `<select>` unchanged.
  - Check TH locale and 390px width.
- [ ] Run `bun run test && bun run build` before opening the PR (no CI runs on its own).
