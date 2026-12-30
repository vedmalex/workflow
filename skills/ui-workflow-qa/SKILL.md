---
name: ui-workflow-qa
description: Workflow-driven automated and live agentic UI testing against declarative state-machine specs (workflows/, ENTITIES.md, GUARDS.md, UI_ACTIONS.md). Stack-agnostic across Web (Playwright/Vitest/RTL), Flutter (flutter_test + Marionette MCP), Mobile (iOS/Android), and Desktop. Covers Level 1 deterministic stateful UI tests (zero external flakiness) and Level 2 live agentic walkthroughs via semantic element trees.
---

# Workflow-Driven UI QA (`ui-workflow-qa`)

Verify that any client UI (Web, Flutter, Mobile, Desktop) faithfully executes every declarative state-machine workflow (`workflows/`, `ENTITIES.md`, `GUARDS.md`, `UI_ACTIONS.md`) across all canonical roles and entity statuses.

## Two-Level Testing Architecture

### Level 1 — Deterministic Workflow UI Tests (CI Gate)
Fast, 100% deterministic component/widget/integration tests with **zero emulators, real browsers, or network flakiness**:
- **Transport / Backend Seam:** In-memory stateful transport/mock server with zero simulated delay (`delay = 0`) that records every API/RPC call (endpoint + payload + idempotency/version keys) and enforces fail-closed guards from `GUARDS.md`.
- **What each workflow test MUST assert:**
  1. **UI Actions Completeness Gate (`UI_ACTIONS.md`):**
     - **Conditional guard semantics (`when:` + `guard`):** for every `(state, role)` pair, assert that each `required_actions` entry is rendered and enabled (targeted by canonical test ID `wf_<NN>_<action>`) **when** its `when:` condition and `guard` hold — and hidden or disabled when false (never expect mutually exclusive guarded actions to be enabled simultaneously).
     - **Forbidden & unlisted roles:** verify every `forbidden_actions` entry is hidden or disabled; for roles omitted from a `(state, role)` block (`default_unlisted_roles`), assert zero mutating controls appear (read-only or hidden).
     - **Post-transition re-check:** after executing a state transition, re-assert the updated `required_actions` and `forbidden_actions` of the new state.
     - **Empty-state & non-blocking rules (`empty_state_rules`):** on uninitialized/empty screens, assert per-role CTA completeness (authorized roles see creation/init actions, unauthorized roles see read-only/appropriate guidance — never a dead-end placeholder).
  2. **Happy-path state transitions:** every UI-exposed transition fires the expected API/RPC call (including optimistic-concurrency version / idempotency keys) and renders the new state.
  3. **Fail-closed guard enforcement:** negative cases (paused/frozen states blocking writes, stale version conflicts, immutable terminal states, missing peer consent, no silent role bypasses).
  4. **Domain invariants & clean error telemetry:** domain-specific UI invariants hold on every screen; structured error logger stays clean on happy paths and records `workflowId` on injected errors.
  5. **Spec-to-UI Matrix Parity (static check):** before accepting a workflow PR, verify `UI_ACTIONS.md` covers 100% of `states` and interactive `events` of the target workflow specs with valid `guard` names from `GUARDS.md`.

### Level 2 — Live Agentic E2E Walkthrough
Live runtime verification where an AI agent drives the real running app directly via its **semantic element tree** (test IDs, roles, accessible labels, logs, screenshots) — **no fragile pixel-guessing**:
- **Web (React/Vue/Svelte/etc.):** browser automation / Playwright / preview snapshot locators (`data-testid="wf_<NN>_<action>"`).
- **Flutter (macOS/Web/Mobile):** Marionette MCP (`marionette_flutter` + `marionette_mcp`, `ValueKey('wf_<NN>_<action>')`, debug-only `MarionetteBinding.ensureInitialized()`).
- **Native Mobile (iOS/Android):** `agent-device` / accessibility tree (`accessibilityIdentifier` / `testTag` = `wf_<NN>_<action>`).
- **Desktop (Electron/Tauri):** Playwright / WebDriver / accessibility locators.

#### Agentic Walkthrough Protocol (per Workflow)
1. Read the target workflow spec, `GUARDS.md`, and `UI_ACTIONS.md#<workflow-id>`.
2. Connect to the live app (against stateful demo mode or full-stack backend).
3. Inspect the live element tree, switch to each required canonical role/account, and **first run the UI Actions Completeness Check**:
   - Confirm every `required_actions` control whose `when:` and `guard` hold (including `empty_state_rules`) is present and enabled; confirm conditionally false actions, `forbidden_actions`, and mutating controls for unlisted roles are absent or disabled.
   - If a required action is missing (e.g., dead-end placeholder on empty state), immediately log a **FAIL / missing UI action** finding (planned backend gaps are logged as tracked `[Plan]` gaps, never silently ignored).
4. Execute each state transition step-by-step (tap/click, text input, scroll).
5. After each transition:
   - Verify visible UI state matches the spec target state and re-check the new state's `required_actions` and `forbidden_actions`.
   - Check runtime logs/console for unhandled exceptions or structured error warnings.
   - Capture verification screenshots at key milestones.
6. Verify negative guard paths (attempting forbidden actions in paused/unauthorized/stale states).
7. Record any broken UI/API seam or missing `UI_ACTIONS` control (with `file:line`) and promote every reproducible failure into a **Level 1** regression test.

## UI Instrumentation Rules (for Reliable Level 1 & Level 2)
- Put the exact canonical identifier `wf_<NN>_<action>` from `UI_ACTIONS.md` on every required button, tab, form field, and status action (`data-testid`, `ValueKey`, `testTag`, `accessibilityIdentifier`) so both Level 1 and Level 2 assert completeness unambiguously regardless of localization text changes.
- Keep live-inspection bindings (e.g., `MarionetteBinding`, debug test hooks) strictly guarded to debug/test builds — never enable them in production releases.
- Never hardcode wall-clock sleeps (`sleep` / `setTimeout` / `Future.delayed`) in Level 1 tests; use zero-delay mock transports and deterministic frame/tick flushing.

## Related Skills
- `actor-workflow-da` — audit the workflow specs themselves before testing the UI against them.
- `dst-sim` — deterministic multi-actor simulation for backend/state-machine concurrency.
- `adversarial-verify-util` — independent verification of test teeth and fix claims.
