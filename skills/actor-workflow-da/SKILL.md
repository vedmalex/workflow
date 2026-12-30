---
name: actor-workflow-da
description: Role-based actor-perspective devil's-advocate audit of declarative state-machine workflows with multi-model cross-verification. Use to find deadlocks, livelocks, guard contradictions, broken cross-workflow chains, and invariant leaks by walking every workflow from each actor's viewpoint (all roles and statuses) and cross-checking findings on a second/third model.
---

# Actor-Perspective Workflow DA (`actor-workflow-da`)

Find logical defects **inside** and **between** state-machine workflows that syntax/schema validators miss, by walking end-to-end scenarios from the viewpoint of **every canonical actor** and cross-verifying findings with an independent model.

## Prerequisites
1. **Commit or snapshot first:** ensure all workflow specs under audit are committed (or cleanly saved) before running DA so subsequent fixes produce a clear `git diff`.
2. **Read-only audit:** DA and cross-verifier agents MUST NOT edit workflow files.

## Step 1 — Primary Actor-Perspective Walkthrough (Model A, High Reasoning)
Delegate to an independent review agent (pick Model A from `AGENTS.md` DA/LV matrix):
1. Read all target workflow SM files, shared `ENTITIES.md`, `GUARDS.md`, and any UI/domain contracts (e.g., `UI_ACTIONS.md`, `README.md`).
2. **Enumerate every canonical actor** (all roles + distinct domain statuses, e.g., regular user in `active`/`suspended`/`pending`, operator/reviewer primary/substitute, admin, automated worker).
3. **Walk end-to-end journeys for each actor**, actively attacking:
   - **Deadlocks / Livelocks:** states where an actor gets stuck because a guard is impossible to satisfy (e.g., mutual confirmation resetting the other side, a peer going inactive/paused with no reassignment/fallback, a status with no outgoing transition).
   - **Cross-workflow seams (`emits` ↔ `event_subscriptions`):** broken handoffs, circular dependencies between two SMs, or duplicate/isolated state machines for the same domain event.
   - **Guard & permission contradictions:** missing role/self/status guards, chicken-and-egg guards, bypasses of terminal/immutable states, or scope leaks (e.g., one entity's flag blocking an entire batch/group).
   - **Domain invariant leaks:** retries or edge paths bypassing business/safety invariants (e.g., mutations during pause/freeze, losing grace-window protection, mutating immutable terminal states).
4. **Output format:**
   - Per-actor summary (which journeys break for each role/status).
   - Numbered defect registry (`ACT-01`, `ACT-02`, ...) with `Severity` (`CRITICAL`/`HIGH`/`MEDIUM`/`LOW`), affected actors/workflows, **exact counterexample (`file:line`)**, and **concrete fix**.

## Step 2 — Independent Cross-Verification (Model B, Different Provider/Family)
Delegate the full `ACT-01..N` list to a **different model/provider** (from `AGENTS.md` matrix):
1. Independently verify every `ACT-*` against the real files and classify each as:
   - `CONFIRMED` — genuine logical defect verified by `file:line`.
   - `PARTIAL / OVERSTATED` — real gap, but severity or claimed consequence is overstated/nuanced.
   - `FALSE_POSITIVE` — spec is actually consistent; do NOT apply the suggested fix.
2. Hunt for **additional defects** (`NEW-01`, ...) missed by Model A (especially bypasses, re-validation gaps, and retry/limit edge cases).
3. Produce a prioritized fix plan (`P0` / `P1` / `P2`) excluding `FALSE_POSITIVE` items.

## Step 3 — Optional Triangulation (Model C)
When `CRITICAL` findings are disputed or high-stakes, run a third independent model focused on the disputed `PARTIAL`/`FALSE_POSITIVE` items and `NEW-*` findings to lock in the final `P0`/`P1` fix set.

## Rules
- Never fix `FALSE_POSITIVE` findings blindly; cross-verification exists to prevent over-engineering and permission creep.
- Every finding MUST cite exact `file:line` in the workflow specs.
- Keep `AGENTS.md` Rule 2: resolve all confirmed `P0`/`P1` (and valid `P2`) findings before closing the audit.

## Related Skills
- `workflow-author` — design and edit declarative state-machine workflows.
- `ui-workflow-qa` — verify that the UI faithfully implements the audited workflow specs.
- `adversarial-critic-util` — general devil's-advocate review of plans and designs.
