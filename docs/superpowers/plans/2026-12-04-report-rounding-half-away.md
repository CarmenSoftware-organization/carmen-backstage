# Report Rounding Half-Away Implementation Plan

**Goal:** Round/Format round half away from zero (15 significant digits first); converter number Format translations become quiet.

**Spec:** `docs/superpowers/specs/2026-12-04-report-rounding-half-away-design.md`

## Global Constraints
- No new test files; add cases to `utils/formulaEngine.test.ts` and `convert/frx/convertFrx.test.ts` / existing csharp tests.
- Engine stays DOM-free, ES5.
- `bun run typecheck`, `bun run lint`, `bun run check:report-engine` green; existing goldens unchanged.

### Task 1: engine rounding
- `utils/formulaEngine.ts`: `roundHalfAway(value: number, decimals: number): number`; use it in `round`,
  `formatNumberSection` (`text = roundHalfAway(value, maxFrac).toFixed(maxFrac)`) and `applySectionedMask`.
- Cases: Format(1.005,'0.00')=1.01, Format(2.675,'#,##0.00')=2.68, Format(-1.005,'#,##0.00;(#,##0.00)')=(1.01), Round(-2.5,0)=-3, Round(1.005,2)=1.01.

### Task 2: converter plain number Format
- `convert/frx/csharp.ts` `named()` Format and `postfix` ToString(mask): when mask is not a date and the argument type is `n`, `ty = "s"`.
- Case: `String.Format("{0:#,##0.00}", [T.Amt])` with Amt Double → plain; with a string field → not plain.

### Task 3: measure + docs
- Tally warnings (expect ~78 → ~51), dump compare vs main (only Format issues change level), gap matrix line 3.
