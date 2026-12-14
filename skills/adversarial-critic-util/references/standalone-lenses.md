# Standalone Lenses

Use this file only after the skill has already been selected. The main file decides activation; this file defines the rubrics.

## Shared Rules

- `Evidence & Claims` is always active.
- Apply `Goal Coverage` when explicit goals, requirements, acceptance criteria, promised outcomes, or "done means" statements are available.
- Choose one primary artifact lens only.
- Add `Test Teeth / Anti-Vacuous` whenever the artifact claims implementation, test coverage, verification, correctness, or bug-fix confidence.
- Missing access, missing fixtures, or unreadable evidence is `unable_to_verify` and usually `CONCERNS`, not an invented `FAIL`.
- Reuse the existing CAR structure and severity scale.
- Verdict matrix stays unchanged:
  - `PASS`: no `CRITICAL`/`HIGH`/`MEDIUM` findings and core claims are evidenced.
  - `CONCERNS`: only `LOW` findings or notable `unable_to_verify` areas.
  - `FAIL`: any `CRITICAL`/`HIGH`/`MEDIUM` finding, or the artifact does not support its own key claim.

## Goal Coverage

Use when the artifact can be checked against a stated target.

Questions:

- What is the explicit goal?
- Which requirements are actually satisfied, partially satisfied, or ignored?
- Does the artifact solve the real user-facing problem or only a proxy?
- Are acceptance conditions concrete enough to detect success?

Common failures:

- Solves an easier adjacent problem.
- Leaves a stated requirement unaddressed.
- Claims completion without mapping outcomes to requirements.
- Replaces the requested constraint with a different assumption.

## Design Integrity

Use for architecture, structure, or tradeoff decisions.

Questions:

- Is the design internally coherent?
- Are constraints and tradeoffs explicit?
- Does the chosen structure fit the stated problem better than obvious alternatives?
- Are key failure modes and resource/power budgets (including idle/background energy behavior in browsers, clients, or workers) acknowledged and bounded?

Common failures:

- Contradictory goals hidden inside the design.
- Important tradeoff omitted.
- Complexity added without buying real capability.
- Critical dependency or assumption left implicit.

## Plan Completeness

Use for plans, rollouts, migrations, and multi-step execution outlines.

Questions:

- Can the steps be executed in the stated order?
- Are prerequisites, dependencies, and rollback paths covered?
- Are success checks defined per stage?
- Does the plan account for handoff, sequencing, and failure recovery?

Common failures:

- Hidden dependency between steps.
- "Then implement" leaps with no bridging detail.
- No validation point between risky steps.
- No ownership or exit condition for key work.

## Evidence & Claims

Always use this lens.

Questions:

- Which claims are directly evidenced by the artifact or linked support?
- Which claims rely only on narration?
- Is the evidence current, relevant, and specific to the claim?
- Do examples and logs prove the real behavior or only a nearby proxy?

Common failures:

- "Done", "safe", or "verified" with no concrete proof.
- Passing logs that do not exercise the claimed behavior.
- Evidence from a different artifact, branch, environment, or scenario.
- Strong wording supported only by anecdote.

## Implementation Fidelity

Use for code diffs, fix descriptions, implementation summaries, or delivered behavior claims.

Questions:

- Does the delivered change match the promised outcome?
- Did the fix modify the real path where the bug lives?
- Are edge cases or existing contracts preserved?
- Is any important behavior merely asserted rather than shown?

Common failures:

- Refactor described as a fix with no demonstrated behavioral change.
- Claimed bug path untouched.
- Fix handles the happy path only (e.g., ignores idle/background power drain, unstopped timers/rAF on hidden tabs, or cleanup paths).
- Verification proves compilation or superficial execution, not the intended behavior.

## Test Teeth / Anti-Vacuous

Use whenever the artifact claims implementation, testing, bug fix, or verification.

Minimum bar:

- A real SUT or public behavior path is exercised.
- There is a genuine `RED`-before signal when feasible, preferably via a kill-switch, regime knob, or controlled old/new mode boundary.
- There is a `GREEN`-after signal on the same public path.
- At least one negative or counterexample case exists where the check should fail.

What counts as weak or vacuous:

- Hand-coded `RED` that is not tied to the real public path.
- Warn-and-pass behavior presented as proof of failure detection.
- Local reimplementation of the production logic inside the check.
- Snapshot-only proxy that never asserts the real contract.
- Concurrency checks that cannot actually distinguish race-free from race-broken behavior.
- Fake toggles that do not route through the real SUT.

How to judge:

- Prefer public-interface behavior over private helper inspection.
- If a pre-fix `RED` path is infeasible, require a concrete reason and look for the strongest available alternative.
- When only partial verification exists, report the exact missing tooth rather than overstating failure.
- Missing access to the real SUT is an `unable_to_verify` concern, not a fabricated defect.

## Sustainability

Use when the artifact changes long-term maintenance burden or operational clarity.

Questions:

- Will the next maintainer understand the intended contract?
- Are assumptions, extension points, and failure handling clear?
- Does the solution reduce or increase future coordination cost?
- Is there avoidable coupling, duplication, or hidden policy?

Common failures:

- Short-term patch that makes future behavior harder to reason about.
- Knowledge trapped in one file or one person's head.
- Duplicate logic with no source of truth.
- Operational burden shifted elsewhere without acknowledgment.

## Reflection Honesty

Use for lessons learned, retrospectives, or self-assessment artifacts.

Questions:

- Are lessons specific to what actually happened?
- Are mistakes named without defensive reframing?
- Do claimed lessons map to observable evidence or concrete examples?
- Does the reflection distinguish known facts from speculation?

Common failures:

- Generic lessons that could fit any project.
- Self-congratulation standing in for diagnosis.
- Causal claims unsupported by evidence.
- Omitting what still remains unresolved.

## Validation Checklist

1. Design artifact: activates `Evidence & Claims` plus `Design Integrity`; `Goal Coverage` only if explicit goals are present.
2. Plan artifact: activates `Evidence & Claims` plus `Plan Completeness`; add `Goal Coverage` when requirements are listed.
3. Implementation or fix artifact: activates `Evidence & Claims`, `Implementation Fidelity`, and `Test Teeth / Anti-Vacuous`.
4. Retrospective artifact: activates `Evidence & Claims` plus `Reflection Honesty`.
5. Missing logs, fixtures, or runnable access: result stays `CONCERNS` with `unable_to_verify` notes unless the artifact itself proves a substantive gap.
