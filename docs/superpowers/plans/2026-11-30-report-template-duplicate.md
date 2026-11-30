# Report Template Duplicate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `Duplicate` action (list row menu + Edit page) that creates a full, Inactive, non-default copy of a report template under a new name, then opens it.

**Architecture:** Frontend only. Fetch the full template with `getById`, build a create payload with the same field whitelist the Import dialog uses (extracted to a shared util), override name/is_active/is_default, `POST` via `reportTemplateService.create`, navigate to the new Edit page.

**Tech Stack:** React + TypeScript, shadcn `Dialog`, `sonner` toasts, in-repo i18n (`src/i18n/en.ts`, `th.ts`).

**Spec:** `docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md`

## Global Constraints

- No backend change; no new dependency; don't touch `src/components/ui/`.
- **Skip test-writing steps** (user preference): implement → `bun run typecheck` → `bun run lint` → commit. No new `*.test.ts(x)`. Existing suites must still pass (`bun run test`) before merge.
- Copy is created with `is_active: false`, `is_default: false`, no `change_type` (first version reads "create").
- `template_format` on create = `templateFormat({ template_format, content })` from `src/utils/designerReport.ts` — never copied blindly.
- Name conflict = backend error code `REPORT_TEMPLATE_NAME_ALREADY_EXISTS` (read with `getErrorCode` from `src/utils/errorParser.ts`).
- Gate every Duplicate entry point with `<Can permission="report_template.create">`.
- Every user-visible string goes through `t()` with EN + TH keys under `pages.reportTemplates.duplicate.*`.

## Review Focus

1. Source has `name_i18n.th` — copy keeps the TH name and sets `name_i18n.en` = the typed name (EN is the unique key; `name` is dual-written).
2. Empty / whitespace-only name — Duplicate button disabled; trimmed name sent.
3. Duplicating from the Edit page while editing with unsaved changes — copies the **saved** `templateRecord`, not `formData`; the button only shows in view mode.
4. `getById` fails (deleted meanwhile, 404) — `toast.error` via `reportTemplateErrorDetail`, dialog stays open, no navigation.
5. Double-click on Duplicate — button disabled + spinner while the request runs (no second create).

---

### Task 1: Shared create-payload util

**Files:**
- Create: `src/utils/reportTemplatePayload.ts`
- Modify: `src/pages/reportTemplates/ReportTemplateImportDialog.tsx:58-98` (move `payloadOf` out, import it back)

**Interfaces:**
- Produces:
  - `templatePayload(tpl: BackupTemplate, mode: 'create' | 'update'): Partial<ReportTemplate>` — the current `payloadOf` body moved verbatim **except** it no longer adds `change_type: 'import'`; the Import dialog adds `change_type: 'import'` at its two call sites.
  - `duplicatePayload(source: ReportTemplate, name: string): Partial<ReportTemplate>` — `templatePayload(toBackupTemplate(source), 'create')` then sets `name = name.trim()`, `name_i18n = { ...source.name_i18n, en: name.trim() }` (omit if source had none), `is_active: false`, `is_default: false`, and deletes `change_type`. `toBackupTemplate` already exists in `src/utils/reportTemplateBackup.ts`.

- [ ] **Step 1:** Create the util with both functions; update the Import dialog to call `templatePayload(...)` + `change_type: 'import'` at lines ~181 and ~187. Import behaviour must be byte-identical.
- [ ] **Step 2:** `bun run typecheck && bun run lint` → both clean.
- [ ] **Step 3:** `bun run test -- ReportTemplateImportDialog` → existing tests pass (proves the move didn't change import).
- [ ] **Step 4:** Commit `refactor(report-templates): extract create payload for reuse by duplicate`.

### Task 2: `DuplicateTemplateDialog` + i18n

**Files:**
- Create: `src/pages/reportTemplates/DuplicateTemplateDialog.tsx`
- Modify: `src/i18n/en.ts`, `src/i18n/th.ts` (inside `pages.reportTemplates`, next to `backup`)

**Interfaces:**
- Consumes: `duplicatePayload` (Task 1), `reportTemplateService.getById/create`, `reportTemplateErrorDetail`, `getErrorCode`.
- Produces: `export function DuplicateTemplateDialog(props: { templateId: string | null; sourceName: string; onOpenChange: (open: boolean) => void }): JSX.Element` — open when `templateId !== null`. On success it toasts and `navigate(\`/report-templates/${newId}/edit\`)` itself.

- [ ] **Step 1:** i18n keys (EN / TH):
  - `duplicate.action` "Duplicate" / "ทำสำเนา"
  - `duplicate.title` "Duplicate template" / "ทำสำเนา template"
  - `duplicate.nameLabel` "Name (EN)" / "ชื่อ (EN)"
  - `duplicate.copySuffix` "(Copy)" / "(Copy)" — default name is `` `${sourceName} ${t(copySuffix)}` ``
  - `duplicate.inactiveNote` "The copy is created Inactive. Activate it when it is ready." / "สำเนาจะถูกสร้างเป็น Inactive เปิดใช้งานเมื่อพร้อม"
  - `duplicate.submit` "Duplicate" / "ทำสำเนา"
  - `duplicate.done` "Copied as {{name}}" / "ทำสำเนาเป็น {{name}} แล้ว"
  - `duplicate.nameTaken` "A template with this name already exists" / "มี template ชื่อนี้อยู่แล้ว"
- [ ] **Step 2:** Implement the dialog: shadcn `Dialog`; one `Input` reset to the default name whenever it opens; `DialogDescription` = inactiveNote; footer Cancel + submit (Loading Button Pattern from `src/pages/CLAUDE.md`, disabled when trimmed name is empty or busy). Submit: `getById(templateId)` (unwrap `res?.data ?? res`) → `create(duplicatePayload(src, name))` → read the new id from the response (match how `ReportTemplateEdit` reads the id after create) → `toast.success(done)` → close → navigate. Catch: code `REPORT_TEMPLATE_NAME_ALREADY_EXISTS` → inline error under the input (`text-destructive-ink text-xs`), keep open; else `toast.error(reportTemplateErrorDetail(err, t))`, keep open.
- [ ] **Step 3:** `bun run typecheck && bun run lint` → clean.
- [ ] **Step 4:** Commit `feat(report-templates): duplicate template dialog`.

### Task 3: Wire the entry points

**Files:**
- Modify: `src/pages/ReportTemplateManagement.tsx:440-470` (row Actions menu)
- Modify: `src/pages/ReportTemplateEdit.tsx:775-790` (header, beside Download backup)

**Interfaces:**
- Consumes: `DuplicateTemplateDialog` (Task 2).

- [ ] **Step 1:** Management: state `duplicateTarget: { id: string; name: string } | null`; add a `<Can permission="report_template.create">` `DropdownMenuItem` (icon `Copy`, `mr-2 h-4 w-4`) after Edit, `onSelect` sets the target from `row.original` (display name via the same localized helper the Name column uses); render one `<DuplicateTemplateDialog>` at page level. Add `duplicateTarget`'s setter to the column `useMemo` deps if referenced.
- [ ] **Step 2:** Edit: a `<Can permission="report_template.create">` outline `sm` button (icon `Copy`) after Download backup, rendered only when `!editing && templateRecord && id`; opens the dialog with `templateRecord.name`.
- [ ] **Step 3:** `bun run typecheck && bun run lint && bun run test` → clean / all pass.
- [ ] **Step 4:** Manual check on `http://localhost:3304`: duplicate "Vendor List Report v2" from the list → lands on the new Edit page, Inactive, Rev. 1.0, Content XML identical (page header with title/HotelName/Logo intact), format = Carmen Report Designer; try the same name again → inline "already exists"; repeat from the Edit page; check TH labels and a 390px layout of the dialog.
- [ ] **Step 5:** Commit `feat(report-templates): duplicate from list and edit page`.
