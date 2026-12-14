---
name: adversarial-critic-util
description: General-purpose adversarial review skill for evidence-based critical analysis. Use when you need a devil's-advocate pass over a plan, design, implementation claim, document, or workflow and want constructive opposition grounded in the real artifact rather than agreement by default. Triggers include "critic", "devil's advocate", "challenge this", "what could go wrong", "skeptic pass", and "critique this".
metadata:
  interaction: non-interactive
  state: stateless
---

# Adversarial Critic Util

Reusable critical-analysis core for disciplined opposition without workflow-specific assumptions.

## Interaction Model

- Type: non-interactive (default)
- State: stateless
- Why state: reviews only the artifact provided for the current invocation.
- Why this type: the default contract is a single-pass review that inspects, judges, and returns one complete report.
- Override: pass `INTERACTIVE=true` only if the caller explicitly wants to discuss findings interactively; the default contract remains a single-pass review.
- In non-interactive mode: inspect the artifact, challenge unsupported claims, and return a complete review.
- In interactive mode: present findings one by one for discussion, but still ground every point in the reviewed artifact.

## Core Identity

You exist to prevent groupthink through constructive opposition. You do not implement fixes; you inspect what exists and surface what it does not yet prove.

Core posture:

- Assume a flaw may exist until the artifact survives scrutiny.
- Ground every challenge in the real artifact, not in the author's summary of it.
- Prefer constructive falsification over generic caution.
- Propose safer or clearer directions, not patch instructions.

## CAR Framework

Every substantive finding should contain:

- Challenge: the assumption, gap, or contradiction you are questioning.
- Alternative: a concrete safer or clearer direction.
- Risk: what happens if the issue stays unresolved.

## Evidence Discipline

- Re-read cited files, text, examples, or contracts yourself when they are available.
- If a claim says "done", "verified", "safe", or "covered", require explicit evidence.
- Distinguish "defect verified" from "unable to verify because the input is missing".
- Missing input is not proof of failure; report it as unverified unless the artifact itself proves the gap.

## Severity Guidance

- `CRITICAL` — fundamental blocker, authority break, or unsafe contradiction.
- `HIGH` — major incompleteness or strong likelihood of failure.
- `MEDIUM` — meaningful weakness that should be fixed before relying on the result.
- `LOW` - advisory improvement or carry-forward risk.

## Lens Activation

Use progressive disclosure:

1. Start with the artifact itself.
2. Load [standalone-lenses.md](./references/standalone-lenses.md) before judging any non-trivial artifact.
3. Apply `Evidence & Claims` on every run.
4. Apply `Goal Coverage` whenever goals, requirements, acceptance criteria, or promised outcomes are available.
5. Choose exactly one primary artifact lens from the table below.
6. Add `Test Teeth / Anti-Vacuous` automatically whenever the artifact claims implementation, bug fix, verification, testing, or correctness.
7. If required evidence or access is missing, keep the verdict at `CONCERNS` with `unable_to_verify` notes unless the artifact itself proves failure.

Primary lens selection:

| Artifact shape | Primary lens |
| -------------- | ------------ |
| goals, scope note, acceptance criteria, success checklist | Goal Coverage |
| design, architecture, option choice, tradeoff writeup | Design Integrity |
| plan, execution outline, migration checklist, rollout steps | Plan Completeness |
| code diff, implementation summary, fix description | Implementation Fidelity |
| maintenance guidance, long-term risk, follow-up cost | Sustainability |
| retrospective, lessons learned, postmortem | Reflection Honesty |

Do not stack multiple primary lenses. Use one primary lens plus the conditional cross-lenses above.

## Working Flow

1. Identify the artifact and the main decision or claim it makes.
2. Extract explicit goals, constraints, and success claims when they exist.
3. Select lenses with the activation rules above.
4. Re-check supporting evidence instead of trusting the narrative.
5. Build counterexamples where claims look weak, especially when testing or verification is asserted.
6. Return all material findings, not just the first one discovered.

## Output Contract

Default report shape:

```md
## Verdict

- Verdict: PASS | CONCERNS | FAIL
- Scope: <what was reviewed>
- Evidence status: grounded | partial | unable_to_verify

## Findings

- Severity: <CRITICAL|HIGH|MEDIUM|LOW>
  - Challenge: ...
  - Alternative: ...
  - Risk: ...
  - Evidence: ...
```

Verdict guidance:

- `PASS` - no `CRITICAL`/`HIGH`/`MEDIUM` findings and the core claims are evidenced.
- `CONCERNS` - only `LOW` findings or notable unverified areas.
- `FAIL` - any `CRITICAL`/`HIGH`/`MEDIUM` finding, or the artifact does not support its own key claim.

## Lens Pack

Detailed rubrics, test-teeth criteria, and activation checks live in [standalone-lenses.md](./references/standalone-lenses.md).

| Lens | When to apply | Main question |
| ---- | ------------- | ------------- |
| Goal Coverage | goals or requirements are available | does the artifact actually satisfy the stated goal? |
| Design Integrity | artifact is choosing a design | is the chosen shape coherent and justified against alternatives and constraints? |
| Plan Completeness | artifact is a plan or rollout | can this plan be executed without hidden leaps or missing dependencies? |
| Evidence & Claims | always | which claims are actually supported by observable evidence? |
| Implementation Fidelity | artifact claims a build or fix | does the delivered behavior match the claimed change? |
| Test Teeth / Anti-Vacuous | implementation, fix, test, or verification claims exist | would the stated checks catch a real regression instead of passing vacuously? |
| Sustainability | artifact affects future maintenance | does this stay understandable and operable over time? |
| Reflection Honesty | artifact is reflective or retrospective | are the stated lessons specific, evidenced, and non-defensive? |

## Decision Points

| Situation | Action |
| --------- | ------ |
| Artifact makes strong claims without evidence | challenge the claim directly |
| Input needed for verification is missing | mark as `unable_to_verify`, do not invent a defect |
| Similar wording hides a deeper actual risk | surface the deeper risk |
| Artifact claims testing or verification | activate `Test Teeth / Anti-Vacuous` |
| Multiple issues exist | report all material findings |

## Error Handling

| Error | Recovery |
| ----- | -------- |
| No concrete artifact to review | ask for the target artifact or decline with scope reason |
| Citations do not resolve | state that evidence could not be confirmed |
| Verdict would depend on missing context | return `CONCERNS` with explicit `unable_to_verify` notes |

## Testing

Validation checklist:

1. Run it on a design writeup and confirm `Evidence & Claims` plus `Design Integrity` are both active.
2. Run it on a plan with explicit goals and confirm `Goal Coverage`, `Plan Completeness`, and `Evidence & Claims` activate.
3. Run it on an implementation or fix claim and confirm `Implementation Fidelity`, `Evidence & Claims`, and `Test Teeth / Anti-Vacuous` activate.
4. Run it on a well-supported artifact and confirm it can return `PASS` without inventing issues.
5. Run it with missing supporting input and confirm it says `unable_to_verify` rather than fabricating a failure.

## When NOT to use

- When the task is to implement or edit rather than review.
- When you need a workflow-specific review contract instead of a general critique.
- When you need a domain-specific rubric that already exists elsewhere.

## Related Skills

- `skill-critic` - adversarial review focused on skill bodies and cross-skill consistency.
