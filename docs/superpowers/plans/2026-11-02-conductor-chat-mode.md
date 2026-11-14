# Conductor chat mode Implementation Plan
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Native opt-out orchestration mode with deliberate provider selection.
**Architecture:** One global neutral coordinator, agent-preset identity predicate, additive preset declaration. No duplicated queues.
**Tech Stack:** TypeScript, native DSH plugin/presets, Vitest.
**Spec:** docs/superpowers/specs/conductor-chat-mode.md

## Task 1: Implement scoped orchestration and explicit routing
Interfaces: mode predicate consumed by parent model policy, prompt, stream and tool hooks; plan rationale consumed by parser/checkpoints; registry consumes bundle declaration.
- [ ] Write failing native runtime tests: Standard gets no prompt/default/guard, Conductor retains policy, new dispatch requires explicit models/catalog/rationale, legacy resumes remain accepted.
- [ ] Run tests. Expected: new behavior fails before implementation.
- [ ] Implement src/chat-mode.ts, src/index.ts gates, model-policy predicate, model reason parser/schema and dispatch requirements. Add additive preset from current public Standard declaration. Keep shared queues and controls.
- [ ] Run pnpm test, pnpm check, pnpm build. Expected: all pass.
- [ ] Commit implementation.

## Task 2: Verify and install
Interfaces: packed bundle exports and native plugin manager; volatile selectedDefault and registry roster.
- [ ] Fresh whole-branch review of source/tests and scope boundary.
- [ ] Fix consequential findings with failing regression tests; run suite.
- [ ] Pack, inspect native active work before replacement, install through pluginManager when idle. Set native default Conductor and scope Flash max companion. Verify roster and new native Conductor/Standard agents, preserve presets/plugins.
- [ ] Write concise outputs with installation status, tests, Muse audit and qualification limits. Expected: artifacts and truthful report.

## Review Focus
Check Standard independence, saved checkpoint resume authorization, owned child queue safety, preset-native service access, unavailable Muse and explicit saved choices, activation/reload hazards. No model accuracy claim or mandatory Muse quota.
