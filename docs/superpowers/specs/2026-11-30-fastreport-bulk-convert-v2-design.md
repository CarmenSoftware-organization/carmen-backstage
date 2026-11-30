# Convert every FastReport template to Carmen Report Designer ("v2") — design

Date: 2026-11-30 · Size: small change

## Intent
FastReport is being retired. Every template is moving to Carmen Report Designer.
This change covers step one only: in one run, make a Carmen Report Designer copy
named `<name> v2` of every FastReport template. People then fix each copy by hand
and switch it over, one template at a time.

## Goals / non-goals / anti-goals
- Goal: one action turns every `template_format=fastreport` template into an Inactive `<name> v2` designer copy, and lists what each copy still needs fixed.
- Non-goal: activating v2 or deactivating the original. Switch-over is separate, manual, per template (user chose option A).
- Non-goal: improving the converter. Unconvertible parts stay red and listed, as in Duplicate.
- Anti-goal: anything a user sees changing in a print. Originals stay untouched and active.

## Approaches
1. **A button on `/report-templates` (picked).** Runs in the browser with the user's session and permissions. Reuses `convertFrxToXml` and `convertedDuplicatePayload`. No backend change. Safe to re-run.
2. Node script in `scripts/`. Needs a backend token. Developers only. Contradicts the earlier "no bulk CLI" decision.
3. Backend endpoint. The converter is TS in this repo, so this means 3 repos and a deploy for the same result. Dropped.

## Design
- **Entry:** a toolbar button "Convert FastReport → v2" on `ReportTemplateManagement`, wrapped in `<Can permission="report_template.create">`. It opens a confirm dialog that states the count (from the list's `total` with `where.template_format='fastreport'`) and says the copies are Inactive and the originals are not touched.
- **Collect:** page through `reportTemplateService.getAll` filtered to `template_format: 'fastreport'` to get every id and name. Do not trust the current page or the user's filters.
- **Per template** (concurrency 4, `mapWithConcurrency` like `fetchFullTemplates`): `getById` → `convertFrxToXml(content, { name: "<name> v2", dialogXml: dialog })` → `create(convertedDuplicatePayload(source, "<name> v2", xml))`.
  - `REPORT_TEMPLATE_NAME_ALREADY_EXISTS` → **skipped** (v2 already exists). This makes re-runs idempotent.
  - `FrxConvertError` → **failed to convert**, no copy made.
  - Any other error → **error** (message from `reportTemplateErrorDetail`).
  - Success → **created**, with the warning count from `issues`.
- **Progress:** the same pattern as Backup (`n / total`). The button is disabled while a run is going.
- **Summary dialog:** counts for created / created with warnings / skipped / failed / error, then a table of name, outcome, warning count and detail. Created rows link to `/report-templates/:id/edit`. A "Download CSV" button (`generateCSV` + `downloadCSV`) exports one row per issue (template, band, element, level, message, original), so it can serve as the fix-up worklist. The list refetches when the dialog closes.
- **Naming:** `<source.name> v2`, using the stored EN `name`, never the localized one (same rule as Duplicate).
- **i18n:** EN + TH keys under `pages.reportTemplates.bulkConvert.*`.

## Left to the builder
- Where the conversion loop lives. The builder's call: a pure-ish util `src/utils/reportTemplateBulkConvert.ts` that takes the service as a seam, so the page stays thin.
- Exact button placement and icon, following the existing toolbar.

## Constraints / watch-outs
- The list endpoint sends no `content`, so the run must `getById` each template.
- Until micro-report re-vendors report-render, a DEV print of a v2 shows DocHeader fields as literals. That does not matter here, because v2 copies are Inactive.
