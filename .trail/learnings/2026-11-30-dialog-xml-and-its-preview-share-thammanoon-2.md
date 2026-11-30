---
title: "Dialog XML and its Preview share one tab: side by side from Tailwind 2xl (1536px), and the preview keeps the last valid render while the XML is broken"
author: Thammanoon
date: 2026-11-30
branch: feature/dialog-xml-preview-combined
cost: { minutes: 1, tokens: 3639 }
id: l-188cec33
scope: repo
status: active
replaces: l-10c6a4ee
src: agent
touches:
  - docs/superpowers/specs/2026-11-30-dialog-xml-preview-combined-tab-design.md
  - src/components/XmlEditor.tsx
  - src/pages/AGENTS.md
  - src/pages/CLAUDE.md
  - src/pages/ReportTemplateEdit.tsx
  - tailwind.config.js
  - src/components/DialogPreview.tsx
---

## Decided
2026-11-30, user choices: merge the Dialog XML and Preview tabs on Report Template Edit so typing XML shows the result immediately. Editor and preview sit side by side on wide screens and stack below that. While the XML fails to parse, the preview keeps showing the last valid render with a warning strip. Drag/drop and the property panel switch off until the XML parses again.

The split point is Tailwind's real `2xl` (1536px). The spec first said 1400px, which was wrong (see Watch out). Measured at 1400, each pane was 322px. At 1536 it is ~390px, and at 1920 ~580px.

## Tried and ruled out
- Stacking at every width: on large screens you still have to scroll to see the result.
- Collapsing the left form column while this tab is open: it reworks the whole page layout and hides the form.
- Splitting at 1400px (`min-[1400px]:`): the panes are too narrow beside the 240px sidebar and the 380px form column.

## Watch out
- `screens: { "2xl": "1400px" }` in tailwind.config.js sits under `theme.container`. It only sizes `.container`, not the `2xl:` breakpoint, which stays at Tailwind's default 1536px. Any `useMediaQuery` paired with `2xl:` must use 1536px.
- Typing XML breaks the parse on nearly every keystroke. The layout editor must stay unmounted while a stale render is shown, or a drag would write the old layout over XML that is still being typed.
- When stacked, the right card is `lg:sticky top-20`. At 1366×768 the non-preview part of the card is ~427px, so the preview is capped at `100vh-33rem` to keep the card's bottom on screen.
- XmlEditor's error line needed `min-w-0` for `truncate` to work. Card `overflow-hidden` used to hide the overflow, but beside the preview it spilled over the second pane.

In the code: src/components/DialogPreview.tsx (`lastValid` state, `stale`/`canEdit`); src/pages/ReportTemplateEdit.tsx (`splitView` = `useMediaQuery('(min-width: 1536px)')`, dialog panel grid); src/components/XmlEditor.tsx error row.
