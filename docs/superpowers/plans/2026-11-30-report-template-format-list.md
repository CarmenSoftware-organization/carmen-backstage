# Report Templates list — format column + filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show and filter `template_format` (FastReport / Carmen Report Designer) on `/report-templates`.

**Architecture:** FE-only edit of `src/pages/ReportTemplateManagement.tsx`, cloning the existing Template Type column/filter/chip pattern. Server-side filter through `buildAdvance()` → `advance.where.template_format`.

**Tech Stack:** React + TS, shadcn `Badge`/`Button`, existing i18n catalogs.

**Spec:** `docs/superpowers/specs/2026-11-30-report-template-format-list-design.md`

## Global Constraints

- No backend change; no new library.
- Labels from `TEMPLATE_FORMAT_LABEL_KEYS` (`src/pages/reportTemplates/templateFormat.ts`); header/filter heading = `pages.reportTemplates.templateFormatLabel` (exists in `en.ts` + `th.ts`).
- localStorage key: `filters_report_templates_template_format`.
- Tests are skipped per user preference (no new `*.test.tsx`); the existing `ReportTemplateManagement.test.tsx` must still pass.

## Review Focus

1. A template row with no `template_format` (older backend) — cell must show the sniffed format via `templateFormat()` from `src/utils/designerReport.ts`, not crash/blank.
2. Stored filter value that is not a known format (stale localStorage) — keep only `fastreport` / `carmen_report_designer` when reading.
3. Clear-all must reset the format filter and its localStorage key.
4. Every existing filter handler's `buildAdvance(...)` call must pass the format filter too — forgetting one drops the format filter whenever another filter toggles.
5. Thai locale: header and chip text render from catalog keys, no hardcoded English.

---

### Task 1: Format column, filter, chips, CSV

**Files:**
- Modify: `src/pages/ReportTemplateManagement.tsx` (state ~107-123, `buildAdvance` ~126-150, handlers ~208-261, `handleExport` ~290-315, columns ~347, filter Sheet ~583-600, chips ~661-675)
- Modify (only if `ReportTemplate.template_format` is missing): `src/types/index.ts` — add `template_format?: 'fastreport' | 'carmen_report_designer'`

**Interfaces:**
- Consumes: `templateFormat(t: { template_format?: string; content: string }): TemplateFormat`, `TEMPLATE_FORMAT_LABEL_KEYS: Record<TemplateFormat, TKey>`.
- Produces: `buildAdvance(filters, sourceTypes, templateTypes, calcMethods, templateFormats: TemplateFormat[])`.

- [ ] **Step 1: State + advance.** Read `filters_report_templates_template_format` with `getStoredJSON<string[]>`, filter to the two valid values, hold in `templateFormatFilter` state. Add the 5th `buildAdvance` param: 1 value → `where.template_format = v`; >1 → `{ in: [...] }`. Update **every** `buildAdvance` call (initial paginate, 4 existing handlers, clear-all).
- [ ] **Step 2: Handler.** `handleTemplateFormatFilter(v: TemplateFormat)` mirroring `handleTemplateTypeFilter` (toggle, persist, page 1). Clear-all resets it + its key. `activeFilterCount` adds `templateFormatFilter.length > 0 ? 1 : 0`.
- [ ] **Step 3: Column.** After the `template_type` column: `accessorKey: 'template_format'`, header `templateFormatLabel`, cell `<Badge variant="outline">{t(TEMPLATE_FORMAT_LABEL_KEYS[templateFormat({ template_format: row.original.template_format, content: row.original.content ?? '' })])}</Badge>`. Add nothing to `useMemo` deps beyond `t` if already present.
- [ ] **Step 4: Sheet + chips.** Filter block after Template Type in the Sheet, buttons for `['fastreport', 'carmen_report_designer']` same classes as Template Type. Chip loop after the template-type chips, key `template-format-${v}`, same `removeFilterAria`.
- [ ] **Step 5: CSV.** In `handleExport` rows add `template_format_csv: t(TEMPLATE_FORMAT_LABEL_KEYS[templateFormat(...)])`; column `{ key: 'template_format_csv', label: t('pages.reportTemplates.templateFormatLabel') }` after `report_group`.
- [ ] **Step 6: Verify.** Run `bun run typecheck && bun run lint && bunx vitest run src/pages/ReportTemplateManagement.test.tsx` — all exit 0.
- [ ] **Step 7: Commit.** `git commit -am "feat(report-templates): format column, filter and CSV on list"`
- [ ] **Step 8: Manual check (user/browser).** `localhost:3304/report-templates`: column shows both formats; filter Designer → only designer rows, request `advance` contains `template_format`; TH locale; reload keeps filter; Clear all resets.
