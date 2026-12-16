---
name: wave-workflow
description: Run structured multi-agent wave development (Preflight, wave-plan Gate, parallel Tracks with Exclusive File Locks, RED->GREEN+DST, independent DA/LV loop, Integration & Cleanup) paired with workflows/wave-coding.md.
---

Use this skill when a project opts into structured multi-agent **Wave** development (non-trivial features, `>1` file changes, refactors, or stateful/concurrent bugs). Execute transitions strictly via [`workflow-run`](../workflow-run/SKILL.md) over [`workflows/wave-coding.md`](../../workflows/wave-coding.md).

## Wave Lifecycle (Steps 1–5)

1. **`PREFLIGHT` (Baseline & Models):**
   - Check `git status`, active branch, `HEAD`, and baseline tests/metrics.
   - Determine next wave `W<N>` from `DEVLOG.md` / `docs/` and review open items in `RISK_REGISTER.md`.
   - Confirm or override models for this wave (`task → wave → repo` in `AGENTS.md`; ask via [`grilling`](../grilling/SKILL.md) if unclear per Rule 9).
2. **`PLAN` → `PLAN_GATE` (Plan Gate):**
   - Create `docs/WAVE<N>_PLAN.md` via [`wave-plan`](../wave-plan/SKILL.md) with `workflow_state` in `inline-frontmatter`.
   - Decompose into tracks (`W<N>-A`, `W<N>-B`, …) with disjoint **Exclusive File Locks** and isolated build/temp dirs in `$TMPDIR` (Rule 7) or `git worktree`. Shared entrypoints stay coordinator-only.
   - Run [`adversarial-critic-util`](../adversarial-critic-util/SKILL.md) on significant plans (`T4`/`T5`) and get explicit user approval (`gateUserApproved`) before Step 3.
3. **`IMPLEMENT` → `IMPLEMENT_GATE` (RED → GREEN + DST):**
   - Dispatch track subagents with strict file locks; offload multi-file exploration to [`research`](../research/SKILL.md) (cheap/free model) and trust its Context Pack.
   - Write reproducible tests/oracles first, then implement and run DST where applicable (Rule 8); achieve `0` compiler/linter warnings.
   - Subagents never run `git commit` and never edit files outside their locks.
4. **`DA_VERIFY` → `DA_GATE` (Independent DA/LV Loop):**
   - Hand diff and verification commands to an independent verifier (**implementer ≠ verifier**) using [`adversarial-verify-util`](../adversarial-verify-util/SKILL.md) / [`logic-verification`](../logic-verification/SKILL.md) (Rule 6).
   - On `CONCERNS` / `FAIL`: transition `REJECT → FIX_PLAN → IMPLEMENT → DA_VERIFY` until clean **`PASS`** (`0` open findings per Rule 2). Any justified out-of-path deferral goes to `RISK_REGISTER.md` and `DEVLOG.md`.
5. **`INTEGRATE` → `INTEGRATE_GATE` → `ARCHIVED`:**
   - Run full regression suite, create atomic commit(s) via [`commit`](../commit/SKILL.md), append one concise entry to `DEVLOG.md` (Rule 4), sync docs, reset temporary `wave`/`task` model overrides, delete created `$TMPDIR` dirs, and verify disk (`df -h`, Rule 7).

## Coordinator Invariants

- Never poll subagents in a busy loop; rely on reactive notifications (Rule 3).
- Never skip `PLAN_GATE` or `DA_GATE` without an explicit user waiver logged in `RISK_REGISTER.md`.
- Keep all project rules (Rules 1–9) and model routing consistent with [`WORKFLOW_TEMPLATE.md`](../../WORKFLOW_TEMPLATE.md).
