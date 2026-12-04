# FRX print-service zero totals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Sum_X`/`Group_X` totals with `Expression="0"` that micro-report rewrites become trusted info notes instead of "Check it" warnings.

**Architecture:** Converter-only. `readSources` marks a TotalDef that has micro-report's exact shape; `resolveTotal` checks band placement + column case and downgrades the note. Generated formulas do not change.

**Tech Stack:** TypeScript (ES5 target, no for-of over strings/Sets), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-frx-print-service-zero-totals-design.md`

## Global Constraints
- Mirror micro-report `service/template_rewrite.go`: `<Total Name="(Sum|Group)_(\w+)" Expression="0" Evaluator="…"\s*/>`, PrintOn = first GroupFooterBand.
- Formula output identical for all 56 DEV templates; warnings 50 → 26.
- Info message text: `Total [<name>] has no expression in the template; the print service sums '<X>' (<report|per group>), as converted`.

## Review Focus
- `Sum_X` printed in a group footer → still a warning (micro-report prints a running total there).
- `Group_X` in a template with two group footers → still a warning.
- `sum_qty` / column `qty` vs `Qty` (case differs) → still a warning.
- Total with an extra attribute (`TotalType`, `PrintOn`) → still a warning.
- A condition on a print-service total (`[Sum_Qty] == 0`) → no warning (exact).

---

### Task 1: Trust print-service zero totals

**Files:**
- Modify: `src/carmenReportDesigner/convert/frx/ctx.ts` (`TotalDef`, `ConvCtx`)
- Modify: `src/carmenReportDesigner/convert/frx/convertFrx.ts` (`readSources`, `convertFrxCore`)
- Modify: `src/carmenReportDesigner/convert/frx/elements.ts` (`resolveTotal`)
- Test: `src/carmenReportDesigner/convert/frx/convertFrx.test.ts`

**Interfaces:**
- Produces: `TotalDef.printService?: boolean` (attrs are exactly Name/Expression/Evaluator, Expression === "0", Name matches `^(Sum|Group)_\w+$`); `ConvCtx.groupFooterCount?: number` (GroupFooterBand count in the converted page).

- [ ] **Step 1: Tests** in `convertFrx.test.ts` (describe "print-service zero totals"): build a minimal FRX (main source with `Qty`, `Amount`; one GroupFooter) and assert
  - `Sum_Qty` (Expression="0") in ReportSummary → formula `Sum('Qty', 'report')`, issue level `info`, no warning mentioning `Sum_Qty`;
  - `Group_Amount` in the group footer → `Sum('Amount', 'group')`, info;
  - `Sum_Qty` placed in the group footer → warning kept;
  - two group footers + `Group_Amount` → warning kept;
  - `Sum_qty` (case differs from `Qty`) → warning kept;
  - `Sum_Qty` with `TotalType="Sum"` attr → warning kept;
  - `[Sum_Qty] == 0 ? "-" : …` in ReportSummary → no warning.
- [ ] **Step 2:** `bunx vitest run src/carmenReportDesigner/convert/frx` → new cases FAIL.
- [ ] **Step 3:** Implement per Interfaces; in `resolveTotal`'s `"0"/""` branch, when `t.printService` and stem equals the column exactly and placement holds (`Sum_` → band.type `reportFooter`; `Group_` → `groupFooter` and `ctx.groupFooterCount === 1`) emit the info note and return `{ code, exact: true }`.
- [ ] **Step 4:** vitest PASS; `bun run typecheck`; `bunx eslint` on the 3 files.
- [ ] **Step 5:** Scratch tally (`$SCRATCH/tally-warn.ts` over `../reports-backup/report-templates/dev`) → 56 templates, 26 warnings; converted report JSON identical to main for all 56.
- [ ] **Step 6:** Gap matrix "สิ่งที่ยังขาดมากที่สุด" item 3 count + rule; commit `fix(frx): trust Sum_/Group_ zero totals the print service rewrites`.
