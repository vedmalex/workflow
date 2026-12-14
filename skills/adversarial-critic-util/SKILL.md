---
name: adversarial-critic-util
description: General-purpose adversarial review skill for evidence-based critical analysis. Use when you need a devil's-advocate pass over a plan, design, implementation claim, document, or workflow and want constructive opposition grounded in the real artifact rather than agreement by default. Triggers include "critic", "devil's advocate", "challenge this", "what could go wrong", "skeptic pass", and "critique this".
---

# Adversarial Critic (`adversarial-critic-util`)

Constructive opposition grounded in the real artifact — prevents groupthink without editing code.

- Assume a flaw may exist until the artifact survives scrutiny.
- Re-read cited files, diffs, and contracts yourself; never trust narration alone.
- Distinguish verified defects from missing input (`unable_to_verify` → `CONCERNS`, not an invented `FAIL`).
- Frame every substantive finding via **CAR**: **Challenge** (gap/contradiction), **Alternative** (safer/clearer direction), **Risk** (consequence if unresolved), **Evidence**.

## Lens Activation

Load [standalone-lenses.md](./references/standalone-lenses.md) for detailed rubrics.
- Always apply `Evidence & Claims`.
- Add `Goal Coverage` when explicit goals/acceptance criteria exist.
- Add `Test Teeth / Anti-Vacuous` whenever implementation, testing, bug fixes, or verification are claimed.
- Pick **one** primary artifact lens:

| Artifact | Primary lens |
|---|---|
| Goals, scope, acceptance criteria | `Goal Coverage` |
| Design, architecture, tradeoffs | `Design Integrity` |
| Plan, rollout, migration | `Plan Completeness` |
| Code diff, fix summary | `Implementation Fidelity` |
| Maintenance, long-term risk | `Sustainability` |
| Retrospective, postmortem | `Reflection Honesty` |

## Output Contract

```md
## Verdict
- Verdict: PASS | CONCERNS | FAIL
- Scope: <what was reviewed>
- Evidence status: grounded | partial | unable_to_verify

## Findings
- Severity: CRITICAL | HIGH | MEDIUM | LOW
  - Challenge / Alternative / Risk / Evidence
```

- `PASS`: no `CRITICAL`/`HIGH`/`MEDIUM` findings and core claims are evidenced.
- `CONCERNS`: only `LOW` findings or notable `unable_to_verify` gaps.
- `FAIL`: any `CRITICAL`/`HIGH`/`MEDIUM` finding, or a key claim is unsupported.

## Related Skills

- `grilling` — interactive interview to stress-test a plan or design directly with the user.
- `adversarial-verify-util` — independent source-state verification and falsification of implementation/fix claims.
- `logic-verification` — formal contract, property, and counterexample verification.
