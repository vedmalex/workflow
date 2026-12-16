---
name: workflow-run
description: Execute, advance, or resume any declarative state-machine workflow from workflows/ (or custom repos): load/update state snapshots per state_storage, apply overrides, and enforce fail-closed guards without scripts.
---

Use this skill whenever a task follows a declarative state-machine process in `workflows/<id>.md`.

## 1. Select Process & Resolve Overrides

1. Pick `<id>` from user intent or `AGENTS.md`.
2. Resolve local overrides in strict precedence order (highest wins):
   `explicit user instruction (task)` → `workflows/<local>.md (extends: <id>)` → `AGENTS.md (overrides[])` → upstream `workflows/<id>.md`.
3. **Fail-closed collision check:** if two sources at the same precedence level override the same `(target_workflow, target_kind, target_id)` without distinct numeric `precedence`, STOP and ask the user.

## 2. Load or Initialize State Snapshot

1. Read `state_storage` from the workflow YAML (`strategy`: `inline-frontmatter` | `log-section` | `dedicated-file`, `path_pattern`, `section_marker`). Do **not** invent extra state files outside `path_pattern`.
2. Bind path placeholders (`<N>`, `<id>`, `<date>`) once at task start and keep them fixed.
3. On resume after restart or compaction, read the persisted snapshot first and treat its `state` as the source of truth.
4. Canonical snapshot fields:
   ```yaml
   workflow: <id>
   version: "<semver>"
   state: <CURRENT_STATE>
   gate_verdict: null   # { authority, verdict, by, reason?, at }
   revise_count: 0
   updated_at: "<ISO-8601>"
   ```

## 3. Execute Phases & Transitions (Strict Fail-Closed)

1. **Load phase skills on entry:** if the active state declares `skills: [...]` (repo-root-relative paths to `SKILL.md`), read and follow them before executing phase work — or pass those exact paths to the delegated subagent. This works identically for public `skills/` and hidden phase-scoped skills (e.g., `workflows/skills/`).
2. Identify the current state's allowed outgoing transitions in `events` and look up every guard in [`workflows/GUARDS.md`](../../workflows/GUARDS.md).
3. **Never skip a `*_GATE` state** unless explicitly modified by a resolved `override` or waived via `gateWaived`.
4. **Freshness anchor (`onEnter: [resetVerdict]`):** whenever entering any `*_GATE`, reset `gate_verdict: null` immediately before evaluating guards.
5. **Evaluate transitions top-to-bottom (first-match, lazy):**
   - `auto`: every check in non-empty `checks[]` must have empirical evidence. Empty `checks[]` on `auto` is a **BLOCK**.
   - `critic`: require a fresh independent review verdict (`PROCEED`/`PASS` for `ADVANCE`; `REVISE`/`CONCERNS`/`BLOCK`/`FAIL` for `REJECT`).
   - `user-approval`: require explicit user reply with attribution (`by`; and non-empty `reason` on `REJECT`). Never fabricate or assume approval.
6. If no guard passes, keep `state` unchanged and report exactly which guard and evidence are missing.
7. On transition: run `actions` (e.g., `countRevise`), cascade any `event_subscriptions` (`<file-stem>#<machine-id>` resolved fail-closed to `## <machine-id>` in `workflows/<file-stem>.md`), and persist the updated snapshot atomically in `state_storage`.
