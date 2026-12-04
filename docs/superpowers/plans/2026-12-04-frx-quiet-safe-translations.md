# FRX Quiet Safe Translations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Converter records translations that cannot differ from C# as `info`, so the Check tab only lists risky ones.

**Architecture:** One pure classifier `isPlainFormula(code)` in `convert/frx/csharp.ts`; `convertCondition`/`convertText` (`convert/frx/text.ts`) report whether every translated piece was plain; the four call sites in `convert/frx/elements.ts` pick `info` vs `warning` from that.

**Tech Stack:** TypeScript, ES5-safe engine code (no `for…of` over strings).

**Spec:** `docs/superpowers/specs/2026-12-04-frx-quiet-safe-translations-design.md`

## Global Constraints

- User preference: no new `*.test.ts` files, skip RED steps. Verification = `bun run typecheck`, `bun run lint`, existing `bunx vitest run src/carmenReportDesigner`, and the tally measurement.
- No converted formula may change — only issue levels/messages. Prove it by diffing the converted report JSON of all 56 DEV FRX before/after (Task 2).
- Info message = the warning text without the trailing ". Check it".

## Review Focus

- A string literal containing `Sum(` or `-` (e.g. `'Total - Net'`) must not make a translation risky: strip literals (with `\'` escapes) before scanning.
- A `[Total]` reference (resolves to `Sum(...)`) inside an otherwise plain ternary → risky.
- Negative number literal from C# `-1` → risky (unary minus is risky by spec).
- Multi-piece text where one `[...]` is plain and another risky → whole element warning.
- `[BU.Name]` / `PageNumber` / `RowNumber` pieces count as plain references.

---

### Task 1: Classifier and call sites

**Files:**
- Modify: `src/carmenReportDesigner/convert/frx/csharp.ts` (add export)
- Modify: `src/carmenReportDesigner/convert/frx/text.ts` — `convertCondition` (~120), `convertText` (~139-185), `TextResult`
- Modify: `src/carmenReportDesigner/convert/frx/elements.ts` — lines ~187, ~201, ~212, ~299

**Interfaces:**
- Produces: `export function isPlainFormula(code: string): boolean` — true iff, after removing `'…'` string literals (honouring `\\` escapes), the remaining text contains only: `{…}` field refs, `[…]` refs, the identifiers `If true false null PageNumber TotalPages RowNumber AbsRowNumber`, number literals, whitespace, `( ) ,`, and operators `?? == != <= >= < > && || ! +`. Any other identifier, any `-`, `*`, `/`, `%`, or a function call other than `If(` → false.
- Produces: `convertCondition` returns `{ code: string; plain: boolean }` on success; `TextResult` gains `plain?: boolean` (set when `translated`; true only if every translated piece's code is plain).

- [ ] **Step 1:** Implement `isPlainFormula` as above (single left-to-right scan; ES5-safe `charAt` loop).
- [ ] **Step 2:** `convertCondition`: `plain: !t.dateMask && isPlainFormula(t.code)`. `convertText`: track `allPlain` across translated pieces the same way; return `plain` alongside `translated`.
- [ ] **Step 3:** `elements.ts` 187/201/212/299: when `plain`, `issue(ctx, "info", <same text without ". Check it">, …same args)`; otherwise unchanged. CheckBox (353) and Totals (402/416) untouched.
- [ ] **Step 4:** `bun run typecheck && bunx eslint src/carmenReportDesigner/convert && bunx vitest run src/carmenReportDesigner` — all pass.
- [ ] **Step 5:** Commit `feat(frx): translations that cannot differ from C# are info, not review notes`.

### Task 2: Measure, prove no formula changed, docs

**Files:**
- Modify: `docs/report-designer/fastreport-gap-matrix.md` (§5 or the converter-notes paragraph: one line with the before/after warning counts)

- [ ] **Step 1:** Copy the 56 FRX (`../reports-backup/report-templates/dev/*.content.xml` whose first 300 bytes contain `<Report `) into a scratchpad dir; `bun scripts/frx-usage-tally.ts --tally <dir>`; sum `warning:` counts. Expected: ~117 (was 374), `error:` 0.
- [ ] **Step 2:** Formula-unchanged proof: a scratch script (in the scratchpad, not the repo) that runs `convertFrxCore` on every FRX at `main` (via `git stash`-free approach: `git worktree add <scratch>/main-wt main`) and on this branch, and compares `JSON.stringify(report)` minus `reviewNotes`. Expected: 56/56 identical.
- [ ] **Step 3:** Update the gap matrix line; commit `docs: FRX review notes drop to <n> after quieting safe translations`.
