---
title: "Report Designer moves into backstage and its engine goes pure TypeScript, Rust dropped everywhere"
author: Thammanoon
date: 2026-11-29
branch: docs/report-designer-in-tree
cost: { minutes: 19, tokens: 186499 }
id: l-43a00505
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-11-30-report-designer-in-tree-phase-1.md
  - docs/superpowers/specs/2026-11-30-report-designer-in-tree-design.md
---

## Decided
- 2026-11-30, user decision: the Report Designer source lives in backstage (not a vendored package), and the engine becomes pure TypeScript with no WASM/Rust — in backstage AND in micro-report, so preview matches the printed PDF.
- micro-report (Go) will run the same TS engine as a single bundled Node script with the same CLI args as the Rust `report-render`, so the Go code does not change.
- Phase 1 moves the source in while still on the prebuilt WASM; phases 2–4 (TS engine, Node CLI, archive designer repo) get separate plans.
- xlsx → exceljs, uuid → crypto.randomUUID() (user approved).

## Tried and ruled out
- Keeping WASM with a committed prebuilt .wasm (no Rust at backstage build time): offered as the cheaper path, user chose pure TS anyway, knowing it gives up Rust's Thai word-boundary wrapping, vector barcodes and byte-identical server PDFs unless the TS engine rebuilds them.
- Headless Chrome in micro-report, or rendering in carmen-frontend: heavier or needs a third repo.

## Watch out
- "CI broken" on carmen-report-designer was GitHub Actions billing (jobs never start), not Rust. Moving code does not fix it; gates run locally.
- micro-report is Go, not Node — it shells out to the renderer.
- Pagination goldens were frozen from the old TS renderer and Rust kept its heuristic row-height formula; the new TS engine must keep it or the goldens fail.

In the code:
- Spec: docs/superpowers/specs/2026-11-30-report-designer-in-tree-design.md; plan: docs/superpowers/plans/2026-11-30-report-designer-in-tree-phase-1.md
- Source pin: carmen-report-designer@12814ad; old TS renderer at 97e04ad; wasm sha256 a9b8a927bbe5f621… identical in public/report-designer, the tgz and crates/report-wasm/pkg
- micro-report/service/render/designer_renderer.go (REPORT_RENDER_BIN, 60s timeout)
