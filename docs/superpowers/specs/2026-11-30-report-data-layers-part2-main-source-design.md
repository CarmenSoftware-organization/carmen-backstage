# Report data layers — Part 2: one main datasource, one name

Date: 2026-11-30 · Size: small change (2 repos: carmen-backstage, micro-report) · Part 2 of 3
Builds on Part 1 (`2026-11-30-report-data-layers-part1-bu-params-design.md`). Same branch
`feature/report-data-layers-part1` in both repos.

## Why

The list template's dataset appears under three names: `source_name` (`f_vendor_list`), the XML's
json source (`VendorList`) and the host source in "Add Data Source" (`f_vendor_list` again). micro-report
picks the source by name, then id, **else the first source**, and nothing on screen shows that.
Layer 3 of the user's model: the main datasource loops the data band, under one name.

## Decisions (controller calls, user asked to run all parts without stopping)

- **The XML marks the main source:** `<DataSource role="main" …>`. At most one per template. `role` is a new
  optional attribute on `DataSource` (`role?: "main"`). It round-trips through `engine/xml` parse and
  serialize. Old templates without it parse as before.
- **micro-report `designerListData`:** the source with `role="main"` wins. Without one, today's rule stays
  (name, then id, then first source). Existing templates print exactly as today.
- **Designer, on open (list templates with a `source_name`):** if no source has `role="main"`, the page tells
  the designer which source is main, using the existing `bindPreviewSources` rule (name, then id, then first).
  The designer sets `role="main"` on it. This is a content change, so it is saved by the user's next
  "Save & close" + page Save. It is never silent: the source shows under the "Main data" heading. If the
  template has no source at all, the designer adds one:
  `{ id: source_name, name: source_name, type: "json", role: "main", fields: <sample fields> }` with no data.
- **Designer Data panel:** the main source is shown in its own section, **"Main data · <source_name>"**
  (TH "ข้อมูลหลัก · <source_name>"), above "Data Source". It shows its fields as draggable `{field}` tags. It has
  no × (remove) button. Its display name is the template's `source_name`, the one name. The id is unchanged,
  so existing `dataSourceId` bindings keep working. The "Data Source" section lists only the other sources.
  "Add Data Source" no longer offers the host source whose key equals `source_name`, since it is the same
  dataset.
- **Preview rows:** `bindPreviewSources` maps the BU sample with key `source_name` to the `role="main"` source
  first, then falls back to today's rule.
- Form templates (no list dataset) are unchanged.

## Anti-goals

- Never write sample rows into the template (unchanged from before).
- Never change an existing binding's `dataSourceId`.
- No change to FastReport (.frx).

## Approaches

1. **Chosen: a `role="main"` marker in the XML**, which keeps the definition with the template (approach A of
   the whole effort).
2. Rename the source id to `source_name` on open. Rejected: it rewrites every band and element binding.
3. A backend column naming the main source id. Rejected: approach B, already ruled out.

## Left to the builder

Exact component split in `DataSourcePanel.tsx`, the prop name the page uses to pass `source_name`
(suggest `mainSourceName?: string` on `CarmenReportDesignerProps` / overlay / `HostConfig`), and the i18n keys.
Tests skipped per the user's standing preference. Run type-check, lint, `check:report-engine`, `go build/vet`.
Rebuild and re-vendor `report-render` into micro-report (`report-render.version` + sha).
