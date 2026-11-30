# Report Templates list — template format column + filter

## Intent
`/report-templates` shows nothing about whether a template is FastReport (.frx) or
Carmen Report Designer (`<CarmenReport>` XML); today you only see it on the Edit page.
Show it in the list and let people filter by it.

## Goals
- Column **Format** (`template_format`) as an outline `<Badge>` beside Template Type,
  labels from `TEMPLATE_FORMAT_LABEL_KEYS` (TH/EN already exist).
- Filter **Format** in the existing filter Sheet — multi-select checkboxes, same shape as
  Template Type: stored in `localStorage` `filters_report_templates_template_format`, merged
  into `buildAdvance()` (`template_format` = value, or `{ in: [...] }`), counted in
  `activeFilterCount`, cleared by Clear all.
- CSV export gains a Format column.

## Non-goals
- No backend change: the list endpoint already selects `template_format`
  (`micro-cluster/.../report-template.service.ts:82`) and passes `advance.where` to Prisma.
- No sorting by format, no summary-band count.

## Constraints
- Column is `NOT NULL DEFAULT 'fastreport'` and the migration backfilled designer rows, so
  no null rows to miss on a server-side filter. Cell still falls back via `templateFormat()`
  for an older backend that omits the field.
- Mobile card (`meta.card`) — follow what Template Type does.

## Approaches
1. **Column + filter + CSV (chosen)** — mirrors the four existing filters; FE only.
2. Column only — cheaper but no way to find designer templates in a long list.
3. Client-side filter — wrong for a server-side paginated list.

## Left to the builder
Exact column order/width, i18n key names for the filter heading/column header (reuse
`templateFormatLabel` where it reads right).
