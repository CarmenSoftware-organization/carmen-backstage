# Designer preview shows the BU's sample rows

Date: 2026-11-30 · Size: small change · Repo: carmen-backstage only

## Why

On Report Template Edit, the Carmen Report Designer's Preview of a list template shows only the
report header, no rows. Example: `Vendor List Report v2` (`0ee32b54-…`). The real print through
micro-report does have rows. So the person designing the report cannot see what it will look like.

## Cause (verified 2026-11-30)

- `POST /api-system/report-templates/designer-sources?bu_code=T02` returns 20 real rows, as a source
  keyed after `source_name` (`f_vendor_list`).
- The template's data band is bound to `dataSourceId="VendorList"`: a `json` source embedded in the
  XML, with fields and no `<Data>`.
- micro-report's `designerListData` gives the list rows to the source whose name, then id, matches
  `source_name`, **else to the first source**. That is why the print works.
- The designer applies no such rule. It only offers `f_vendor_list` under "Add Data Source", nothing
  is bound to it, and Preview reads `VendorList`'s empty `data`.

## Goal

Preview in the designer shows the same rows that micro-report would print, using the sample that
`designer-sources` already returns. No extra clicks from the user.

## Non-goals / anti-goals

- **Never write the sample rows into the template.** The serializer writes a json source's `data`
  as `<Data>`. Real vendor data must never end up in `content`, a version or a backup.
- Do not change the saved binding (`dataSourceId`) or a source's `type`.
- Do not touch `engine/` or the `report-render` CLI. micro-report must render exactly as before.
- Fields the dataset does not have (`GroupBy`, `BuName` here) stay empty in Preview. Out of scope.

## Approaches

1. **Chosen: preview-time fallback.** A json source with no rows asks the host for rows by its id.
   The page tells the host which template source each BU source belongs to, using micro-report's rule.
   Nothing is saved.
2. Write the rows into `VendorList.data` when the designer opens. Rejected: Save would persist the
   real rows into `content`.
3. No code: the user adds `f_vendor_list` and rebinds the band by hand. Rejected: has to be done per
   template, and it changes the saved binding.

## Design

- **`src/carmenReportDesigner/core/reportCore.ts` `loadRows`:** for `type === "json"`, when
  `ds.data` is missing or empty **and** `opts.hostData` exists, use `await opts.hostData(ds.id)`.
  Rows embedded in the template always win. `report-render` uses `engine/paginate` directly and never
  passes `hostData`, so the print path does not change.
- **`HostDataSource` (`lib/host.tsx`):** new optional `previewFor?: string`, the template source id
  this host source supplies rows for during Preview.
- **`CarmenReportDesigner` `resolveHostData(key)`:** match `d.key === key`, else
  `d.previewFor === key`.
- **Page (`ReportTemplateEdit.tsx`) + a small pure helper in `src/utils/designerReport.ts`:**
  read the template's sources (`parseReportContent`). For each BU source: match a template source by
  name, then id (case-insensitive). For a list template, when nothing matches, take the first
  source, the same rule as `designerListData`. Set `previewFor` to that id.
- The "Add Data Source" list keeps offering `f_vendor_list` as today.

## Left to the builder

- The helper's exact name and signature.
- `bun run check:report-engine` must stay green (it should, since `engine/` is unchanged).
- Check in the browser: the Preview of `0ee32b54-…` with BU T02 shows the vendor rows, and after
  "Save & close" the Content XML has no `<Data>` (check the editor; do not save to the DEV DB).

Tests are skipped per the user's standing preference. Type-check and lint still run.
