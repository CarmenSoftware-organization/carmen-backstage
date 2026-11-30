---
title: "Dialog XML and its Preview share one tab: side by side only from 1400px, and the preview keeps the last valid render while the XML is broken"
author: Thammanoon
date: 2026-11-30
branch: feature/dialog-xml-preview-combined
cost: { minutes: 3, tokens: 100063 }
id: l-10c6a4ee
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-11-30-dialog-xml-preview-combined-tab-design.md
  - src/components/DialogPreview.tsx
  - src/pages/ReportTemplateEdit.tsx
  - tailwind.config.js
---

## Decided
2026-11-30, user choices: merge the Dialog XML and Preview tabs on Report Template Edit so typing XML shows the result immediately. Side by side at `2xl` (1400px), stacked below that. While the XML fails to parse, the preview keeps showing the last valid render with a small warning, and drag/drop plus the property panel are switched off until the XML parses again.

## Tried and ruled out
- Stacking at every width: on large screens you still have to scroll to see the result, which is the thing the user wanted gone.
- Collapsing the left form column while this tab is open: it would fit side by side at 1366, but it reworks the whole page layout and hides the form.
- Using `xl` (1280px) as the split point: a 1366 screen would split, leaving each pane about 320px wide.

## Watch out
Typing XML breaks the parse on nearly every keystroke. Before this change DialogPreview swapped the whole preview for a red error box, so a side-by-side view would flicker. The layout editor must stay read-only while showing a stale render, or a drag would write over XML the user is still typing.

In the code: spec docs/superpowers/specs/2026-11-30-dialog-xml-preview-combined-tab-design.md; src/components/DialogPreview.tsx (the `!parsed.ok` branch); src/pages/ReportTemplateEdit.tsx (`activeTab` union, `XML_TABS`); tailwind.config.js `screens.2xl` = 1400px.
