---
title: "Check a converter fix on DEV by converting the FastReport original fresh, and rule out the data before blaming the report"
author: Thammanoon
date: 2026-12-04
branch: main
cost: { minutes: 10, tokens: 308907 }
id: l-2c5681a2
scope: repo
status: active
src: agent
---

## Decided
2026-12-04: to see a FastReport converter fix on DEV, convert the original FastReport template again with the row action "Convert to Carmen Report". This makes a new Inactive "<name> v2" copy. The user chose "delete the old v2 and convert again", but no deletion was needed: those v2 copies were already gone from DEV.

## Tried and ruled out
- Trusting the reports-backup snapshot to say which v2 copies exist on DEV: the 2026-12-01 export lists v2 files that no longer exist. List the live templates through the API first.
- "Convert all": it skips any template that already has a v2 and converts all 56, which is far too many for a check on 4.

## Watch out
- If a report shows wrong numbers, read the raw sample rows before suspecting the engine. Purchase Analysis by Item showed Price/Unit and Total as 0.00 because the DB function returns "0.00000" for those fields.
- Purchase Order Detail prints dates as raw ISO text because the FastReport original declares the date columns as String and sets no Format. The converter is being faithful here.

In the code:
- List templates: GET /api-system/report-templates?page=N&perpage=50 (needs the x-app-id header)
- Raw preview data: POST /api-system/report-templates/designer-sources?bu_code=T02 with {template_id, report_group, template_type}
- Function: f_procurement_purchase_analysis_by_item
