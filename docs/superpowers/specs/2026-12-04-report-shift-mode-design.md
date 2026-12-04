# Report ShiftMode (FastReport) — engine, FRX converter, designer

Date: 2026-12-04 · Status: approved by user ("อนุมัติ") · Size: small change

## Intent
The engine pushes every element below a grown element down (FastReport `ShiftMode="Always"`). DEV FRX
templates set `Never` 67 times and `WhenOverlapped` 13 times; the converter dropped it, so 5 templates
print differently when text grows: Recipe_Card ×3 (the right-hand cost box breaks apart),
Deviation_by_Item (second-line prices drift from their row), Vendor_Detail (columns push each other).

## Goals
1. `BaseElement.shiftMode?: "always" | "never" | "whenOverlapped"` (undefined = always), stored as `<Extra>`.
2. Engine growth push-down skips `never`, and for `whenOverlapped` only moves elements that overlap the grown one horizontally.
3. FRX converter maps `ShiftMode`; designer panel has a select; golden `shift-mode`.

## Non-goals
Shift-up when an element shrinks; splitBand (table/subreport across pages) still moves everything below.

## Approaches
A (picked): engine + converter + panel. B: converter + engine only, no UI — rejected, users could not change it.

## Anti-goals
Existing templates (no shiftMode) print exactly as before; existing goldens unchanged.
