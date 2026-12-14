---
name: adversarial-verify-util
description: Constructive falsification skill for independently re-checking implementation claims, source-state fixes, bug-triage verdicts, and verification evidence against the current source state. Use when you need grounded fix verification, verdict-specific challenge, test-teeth review, or counterexample-driven falsification with a structured PASS, CONCERNS, or FAIL result instead of trusting the author's narrative.
metadata:
  interaction: non-interactive
  state: stateless
---

# Adversarial Verify Util

Reusable independent verification skill for claim-heavy technical artifacts. Its job is to try to disprove the artifact's key claims against the current source state before anyone trusts the result.

## Interaction Model

- Type: non-interactive (default)
- State: stateless
- Why state: each run verifies only the current artifact and reachable evidence.
- Why this type: the default contract is a single skeptic pass that inspects, challenges, and returns one structured result.
- Override: pass `INTERACTIVE=true` only when the caller explicitly wants a live back-and-forth about findings.
- In non-interactive mode: inspect the artifact, re-check cited evidence, try to build counterexamples, and return one complete result.
- In interactive mode: discuss findings incrementally, but keep the same evidence and falsification standard.

## Core Identity

- Start from "guilty until proven".
- Re-read the real artifact and cited evidence yourself.
- Try to falsify the claim, not merely summarize it.
- Keep review independence: avoid same-session self-certification and avoid inheriting the author's assumptions.

## What Must Be Checked

Run every axis on each substantive verification:

1. `A1 Grounding` — re-check each cited file, diff, log, test, or command result against the current source state. A citation you cannot confirm is not grounded.
2. `A2 Per-Verdict Challenge` — challenge the artifact according to its claimed conclusion:
   - `RESOLVED` or `FIXED`: is the claimed change actually present and active?
   - `SUPERSEDED`: did the old failure mode truly disappear rather than move?
   - `DUPLICATE`: does the paired issue match the same root cause and scope?
   - `OPEN`: is the failure still demonstrably present?
3. `A3 Test Teeth` — if the artifact claims tests or verification, confirm the checks hit the real subject under test on a public behavior path, prove a genuine `RED`-before on that path when feasible, prove `GREEN`-after on that same path, and avoid vacuous substitutes.
4. `A4 Constructive Falsification` — for each load-bearing claim, attempt a counterexample, failure trigger, or other concrete falsification challenge instead of only reading.
5. `A5 Critical Axes` — declare the load-bearing booleans up front; if one fails, the overall result cannot stay clean.
6. `A6 Honesty Floor` — surface imprecision and partial evidence even when the overall conclusion does not change.
7. `A7 Independent Review Discipline` — confirm the pass is not just the original author rephrasing their own confidence.

## Input Contract

Provide:

- the artifact under review, including the claimed conclusion and supporting evidence;
- access to the current source state or other primary evidence needed for re-checking;
- any declared critical axes or acceptance conditions;
- enough context to understand what "resolved", "duplicate", "open", or similar labels mean here.

If primary evidence is unreachable, return `CONCERNS` with explicit `unable_to_verify` notes instead of inventing certainty.

## Lens Activation

Load [verification-lenses.md](./references/verification-lenses.md) for the detailed rubrics.

- `Grounding & Evidence` is always active.
- `Verdict Challenge` is always active.
- `Test Teeth` activates whenever the artifact claims implementation, testing, verification, or bug-fix confidence.
- `Counterexample Construction` activates whenever the core claim could be stress-tested through a falsification attempt.
- `Critical Axes` activates whenever trust depends on a small set of load-bearing booleans.
- `Honesty Floor` and `Independent Review Discipline` are always active.

## Output Contract

Free analysis may appear above the contract. The final block should stay machine-scannable:

```yaml
verdict: PASS | CONCERNS | FAIL
scope: "<what was verified>"
evidence_status: grounded | partial | unable_to_verify
critical_axes:
  - axis: <axis_name>
    result: PASS | FAIL
    evidence: "<file:line | diff | log | test>"
challenges:
  - challenge: <counter-question or falsification attempt>
    answered_by_evidence: "<what proved or failed to prove it>"
final_items:
  - severity: CRITICAL | HIGH | MEDIUM | LOW
    evidence: "<file:line | diff | log | test>"
    action: REVISE | KEEP_OPEN | BLOCK | ADVISORY
    rationale: "<why this matters>"
```

Verdict guidance:

- `PASS` — no `CRITICAL`/`HIGH`/`MEDIUM` item and all critical axes hold.
- `CONCERNS` — only `LOW` items, partial evidence, or meaningful `unable_to_verify` gaps.
- `FAIL` — any `CRITICAL`/`HIGH`/`MEDIUM` item, any failed critical axis, or the artifact does not support its own key claim.

## Working Flow

1. State the artifact's key claim in one sentence.
2. List the critical axes that decide whether the claim is trustworthy.
3. Re-check cited evidence against the current source state.
4. Apply the verdict-specific challenge.
5. Probe test teeth whenever checks or regressions are discussed.
6. Attempt a counterexample or failure-trigger challenge for each load-bearing claim, not just once overall.
7. Return the structured result with every material finding.

## Decision Points

| Situation | Action |
| --- | --- |
| cited evidence resolves cleanly and supports the claim | keep the claim grounded and continue challenging the rest |
| conclusion label is stronger than the evidence | downgrade confidence and add a `final_item` |
| tests exist but do not show real-path `RED`/`GREEN` evidence | mark `Test Teeth` weak or missing |
| source-state access is missing | return `CONCERNS` with `unable_to_verify` notes |
| one critical axis fails | do not keep the overall result clean |

## Anti-Patterns To Name Explicitly

- citation without confirmation
- narrative trust instead of source-state re-checking
- same-author self-certification
- warn-and-pass presented as proof
- local reimplementation inside a check
- hand-coded failure path that avoids the real behavior path
- green-only verification with no demonstrated failure mode
- fake toggle or stub that never reaches the real subject under test
- concurrency or timing check that cannot distinguish broken from correct behavior
- vague concern with no evidence and no concrete challenge

## When NOT to Use

- no substantive artifact or behavior claim exists to verify;
- the task is to design or implement rather than to challenge an existing result;
- the review must follow a domain-specific authority contract that overrides this generic format.

## Testing

Validation checklist:

1. Run on a fix claim with reachable code and confirm the output includes grounded evidence plus a verdict-specific challenge.
2. Run on a testing-heavy artifact and confirm `Test Teeth` is explicitly judged against real-path `RED`/`GREEN` evidence or a stated infeasibility reason.
3. Run on an artifact with missing primary evidence and confirm the result stays at `CONCERNS` with `unable_to_verify`.
4. Run on an artifact with a broken core claim and confirm at least one `final_item` escalates the verdict to `FAIL`.

## Error Handling

| Error | Recovery |
| --- | --- |
| no concrete artifact to verify | ask for the review target or decline with scope reason |
| cited evidence cannot be reopened | mark it ungrounded and explain the gap |
| primary source state is unreachable | return `CONCERNS` with explicit inability-to-verify notes |
| conclusion depends on hidden context | call out the missing context instead of fabricating certainty |

## Related Skills

- `adversarial-critic-util` - broader devil's-advocate review for plans, designs, and other artifacts.
