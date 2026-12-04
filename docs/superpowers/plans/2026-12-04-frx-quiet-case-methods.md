# FRX quiet case methods — plan

Spec: `docs/superpowers/specs/2026-12-04-frx-quiet-case-methods-design.md`

### Task 1: type through postfix
- `R/convert/frx/csharp.ts` `postfix`: hold the receiver type (`this.ty` after `primary`); ToLower/ToUpper/Trim keep
  `"s"` only when it is `"s"`; every other member, Length and ToString(format) → `"u"`; set `this.ty` before return.
  `unit()` stops overriding the type after `postfix`.
- Verify: typecheck, lint, ad-hoc cases from the spec, `bun run test`, tally (expect ~78 warnings), dump diff 56/56.
- Commit `feat(frx): ToLower/ToUpper/Trim on text keep a translation plain`.

### Task 2: docs
- Gap matrix line: rule mentions these methods + new count. Commit `docs: …`.
