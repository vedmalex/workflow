---
name: workflow-author
description: Design, create, migrate, validate, or extend declarative state-machine workflows in workflows/ (or private workflow repos) without scripts, using the canonical YAML schema and GUARDS.md (render Mermaid diagrams on demand or in separate docs).
---

Use this skill to author a new SM workflow, migrate an existing/personal process into the script-free format, or package personal workflows into a private repository.

## 1. Clarify Scope Before Writing

If phases, gate authorities, `resident` lifecycle, or storage target are ambiguous, run a brief [`grilling`](../grilling/SKILL.md) first. Never hardcode personal/private domain processes into a shared public template — place them in the project's `workflows/` or a dedicated private workflow repo.

## 2. Canonical Single-File Contract (`workflows/<id>.md`)

Every workflow lives in one compact Markdown file (target **≤ 120 lines**) with two parts (single source of truth — do **not** embed duplicate Mermaid diagrams inside `workflows/*.md`; render Mermaid `stateDiagram-v2` on demand or place it in separate documentation such as `docs/`):
1. **YAML specification block:**
   - Primary top block uses `id: <file-stem>` (matching `<id>.md`), `version`, `initial`, `resident` (`true` for never-closing dossiers/iterations), `state_storage`, optional `entities`, `states` (use `UPPER_SNAKE_CASE` IDs, no bare hyphens), `events`, `coverage_map`, `event_subscriptions`.
   - Companion sub-machines inside the same file (or in `workflows/ENTITIES.md`) live under `## <machine-id>` with their own YAML block `id: <machine-id>` matching the heading.
   - Reference shared/sub-machines strictly as `<file-stem>#<machine-id>` (e.g., `ENTITIES#artifact-sm`, `ops-runbook#runbook-checkpoint-sm`) — never copy foreign SM definitions.
2. **Compact phase/role/artifact table** (and brief workflow-specific rules if needed).

## 3. State, Gate & Storage Rules

- **No separate `phase_sequence`:** phase order is expressed directly by `states` and `events`.
- **Two-state gate split:** every gated phase has `<PHASE>` and `<PHASE>_GATE` (`onEnter: [resetVerdict]`), entered via `SUBMIT` and exited via ordered `ADVANCE` (and `REJECT` for `critic` / `user-approval`).
- **Centralized guards:** use only guards declared in [`workflows/GUARDS.md`](../../workflows/GUARDS.md) (or add new reusable guards there first). Every `auto` gate MUST declare a non-empty `checks[]`.
- **Zero extra artifacts (`state_storage`):** prefer `inline-frontmatter` (header of the task's main doc) or `log-section` (block in an existing log) over `dedicated-file` unless a standalone state file fits better.
- **Explicit phase skills & context hygiene:** bind required skills directly in `states.<PHASE>.skills` (repo-root-relative paths) instead of relying on soft `Related Skills` hints. Keep only standalone entry-point skills in `skills/` (symlinked to agents); store narrow phase/domain-only skills outside `skills/` (e.g., `workflows/skills/<name>/SKILL.md`) so they take **0 tokens** in the system prompt until that phase is entered.
- **Customizing upstream workflows:** never edit upstream `workflows/*.md` directly in a target project — create a local `workflows/<local>.md` with `extends: <upstream-id>` or declare `overrides[]` in `AGENTS.md` (`target_workflow`, `target_kind`, `target_id`, `mode`, optional `precedence`).

## 4. Fail-Closed Self-Validation Checklist

Before finishing, verify every item:
- [ ] Every state (except initial) is reachable; every `*_GATE` has `onEnter: [resetVerdict]`.
- [ ] Every `guard` exists in `workflows/GUARDS.md`; zero `auto` gates have empty `checks[]`.
- [ ] Every `<file-stem>#<machine-id>` resolves to an existing file, `## <machine-id>` heading, and matching `id`.
- [ ] All state IDs use `UPPER_SNAKE_CASE` (no bare hyphens, ready for on-demand Mermaid rendering).
- [ ] All relative markdown links and `states.*.skills` paths resolve inside the repo/release bundle.
