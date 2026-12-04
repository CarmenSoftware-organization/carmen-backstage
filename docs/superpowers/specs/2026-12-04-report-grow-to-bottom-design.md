# Report GrowToBottom (FastReport) — engine, FRX converter, designer

Date: 2026-12-04 · Status: approved by user ("อนุมัติ") · Size: small change

## Intent
32 of 56 DEV FRX templates set `GrowToBottom="true"` on 265 data-band text cells, always in a band that
also has `CanGrow` cells. The converter dropped it silently, so when one cell wraps the row's other
cells keep their designed height: 63 bordered cells print a stepped, broken grid, and vertically
centred text is no longer centred in the row.

## Goals
1. `BaseElement.growToBottom?: boolean` (stored as `<Extra>`).
2. Engine: after a band's final height is known, `growToBottom` elements are stretched to it
   (`stretchToBottom`), at every place a band is laid out: bound bands, page header/footer,
   embedded subreport bands, per-row subreport parts.
3. FRX converter maps `GrowToBottom="true"`; designer panel switch; golden `grow-to-bottom`.

## Anti-goals
Templates without `growToBottom` print exactly as before; existing goldens unchanged.

## Approaches
A (picked): explicit per-element flag, as FastReport. B: make every cell of a row the same height
automatically — rejected, changes existing templates.

## My calls
- Stretch also applies when the band did not grow (the element reaches the designed band bottom), as FastReport.
- A band later cut across pages (splitBand) keeps the stretched heights of its parts as laid out.
