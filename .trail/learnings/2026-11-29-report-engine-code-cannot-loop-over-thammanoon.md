---
title: "Report engine code cannot loop over strings, sets or byte arrays directly because backstage compiles for ES5"
author: Thammanoon
date: 2026-11-29
branch: feature/report-designer-in-tree
cost: { minutes: 37, tokens: 514098 }
id: l-63a97349
scope: repo
status: active
src: agent
touches:
  - eslint.config.mjs
  - AGENTS.md
  - CLAUDE.md
  - docs/superpowers/specs/2026-11-30-report-designer-in-tree-design.md
  - scripts/build-report-render.ts
  - package.json
  - src/reportDesigner/cli/imagePolicy.ts
  - src/reportDesigner/cli/report-render.ts
  - src/pages/reportTemplates/ReportDesignerOverlay.tsx
---

## Decided
Inside the report engine and its Node CLI, iterate strings, Sets, Maps and typed arrays with Array.from(...) or an index loop, never `for (const x of ...)` or `[...x]`.

## Watch out
Backstage's tsconfig targets ES5 without downlevelIteration, so those forms fail typecheck (TS2802). Code ported from the old designer repo (which targeted ES2022) or from Rust hits this on first compile. Changing tsconfig is off-limits (CLAUDE.md rule 18).

In the code:
- tsconfig.json `"target": "es5"`
- examples fixed: src/reportDesigner/cli/imagePolicy.ts (decodeDataUri, redact), src/reportDesigner/store/designerState.ts (Set loop)
