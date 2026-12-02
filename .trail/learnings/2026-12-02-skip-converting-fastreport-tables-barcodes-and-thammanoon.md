---
title: "Skip converting FastReport tables, barcodes and matrices: no real template uses them"
author: Thammanoon
date: 2026-12-02
branch: docs/gap-matrix-frx-counts
cost: { minutes: 8, tokens: 45926 }
id: l-970e89b0
scope: repo
status: active
src: agent
touches:
  - scripts/frx-usage-tally.ts
  - docs/report-designer/fastreport-gap-matrix.md
  - src/carmenReportDesigner/convert/frx/elements.ts
---

## Decided
2026-12-03, user decision: the FRX converter does not get Table, Barcode or Matrix support for now. Counting the 56 FastReport templates in the DEV snapshot found 0 TableObject, 0 BarcodeObject, 0 MatrixObject/AdvMatrixObject, 0 SubreportObject (CheckBox: 1). The gap matrix had this as its last P0; it is now P2. Raise it again only when a template that uses one shows up (prod is not measured yet, or a customer .frx).
The converter work that real templates hit instead: AutoShrink (9 templates, long text clipped), totals like `x != "" ? 1 : 0` turned into Count, which also counts empty strings (5, numbers can be silently wrong), ChildBand (3), HtmlTags (3).

## Watch out
- The reports-backup repo next to this one holds a full DEV export of the report-template table; no DEV token is needed to count FRX usage. Its prod folder is empty, so prod usage is unknown.
- Template content carries customer SQL and names: copy only to a scratch folder outside every repo, commit counts only.
- About half the DEV snapshot is already Carmen XML (`<CarmenReport`), not FRX; keep only files that start with `<Report `.

In the code:
- `../reports-backup/report-templates/dev/*.content.xml` (snapshot commit 65f8992, exported 2026-12-01)
- `bun scripts/frx-usage-tally.ts --tally <dir>` then `--fill <dir> docs/report-designer/fastreport-gap-matrix.md`
- converter dispatch: `convertObject` in `src/carmenReportDesigner/convert/frx/elements.ts`
