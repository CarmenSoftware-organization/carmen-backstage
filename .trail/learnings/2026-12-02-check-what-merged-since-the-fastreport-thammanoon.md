---
title: "Check what merged since the FastReport gap matrix's last-checked commit before trusting its priorities"
author: Thammanoon
date: 2026-12-02
branch: main
cost: { minutes: 5, tokens: 148494 }
id: l-37c9134e
scope: repo
status: active
src: agent
touches:
  - docs/report-designer/fastreport-gap-matrix.md
---

## Decided
The gap matrix records which main commit it was checked against. Before using its P0/P1 list, diff the report engine from that commit to HEAD: on 2026-12-03 two of the three P0 rows (date functions, nested groups) had already been closed by #539 and #536 while the doc still listed them open. The 2026-12-03 refresh re-checked only the rows those PRs touched and said so in the header, instead of re-auditing all 100 rows.

## Watch out
- Keep P0/P1 numbers stable when rows close; other rows cross-reference them (e.g. CheckBox → P1 #13).
- `trail check` flags the expression-editor line as "page text" — a keyword false positive, not a return to reading the demo's page text.

In the code:
- `git log --oneline <checked-sha>..HEAD --first-parent` and `git diff --stat <checked-sha>..HEAD -- src/carmenReportDesigner`
- the checked sha is in the doc header of `docs/report-designer/fastreport-gap-matrix.md` (now `123f4f68`)
- recount the Carmen column after edits: col 3 of every table row in section 2 must total 100
