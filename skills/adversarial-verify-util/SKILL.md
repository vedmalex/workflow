---
name: adversarial-verify-util
description: Constructive falsification skill for independently re-checking implementation claims, source-state fixes, bug-triage verdicts, and verification evidence against the current source state. Use when you need grounded fix verification, verdict-specific challenge, test-teeth review, or counterexample-driven falsification with a structured PASS, CONCERNS, or FAIL result instead of trusting the author's narrative.
---

# Adversarial Verify (`adversarial-verify-util`)

Independent falsification of claim-heavy technical artifacts against the current source state. Start from "guilty until proven"; avoid same-session self-certification.

Load [verification-lenses.md](./references/verification-lenses.md) for detailed rubrics.

## Seven Axes (A1–A7)

1. **`A1 Grounding`:** Re-check every cited file, diff, log, test, or command against current source state. Unconfirmable citations are ungrounded.
2. **`A2 Per-Verdict Challenge`:**
   - `RESOLVED`/`FIXED`: is the change actually present and active on the real path?
   - `SUPERSEDED`: did the failure mode truly disappear rather than move?
   - `DUPLICATE`: do root cause and scope actually match?
   - `OPEN`: is the failure still demonstrably reproducible?
3. **`A3 Test Teeth`:** Confirm checks hit the real SUT public path, show `RED`-before (or explain infeasibility) and `GREEN`-after on the same path, and catch real regressions.
4. **`A4 Constructive Falsification`:** Attempt a concrete counterexample or failure trigger for each load-bearing claim.
5. **`A5 Critical Axes`:** Declare load-bearing booleans up front; any failed axis blocks `PASS`.
6. **`A6 Honesty Floor`:** Surface imprecision and partial evidence even when the verdict holds.
7. **`A7 Independent Review Discipline`:** Re-verify from primary evidence rather than echoing the author's narrative.

Flag explicitly: unconfirmed citations, warn-and-pass tests, reimplemented logic inside checks, green-only verification without a failure mode, fake toggles/stubs, vacuous concurrency/timing tests.

## Output Contract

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

- `PASS`: no `CRITICAL`/`HIGH`/`MEDIUM` item and all critical axes hold.
- `CONCERNS`: only `LOW` items, partial evidence, or `unable_to_verify` gaps (missing source access).
- `FAIL`: any `CRITICAL`/`HIGH`/`MEDIUM` item, any failed critical axis, or unsupported key claim.

## Related Skills

- `adversarial-critic-util` — devil's-advocate review of plans, designs, and documents.
- `logic-verification` — formal contract, property, and counterexample verification.
- `dst-sim` — seeded deterministic simulation to prove concurrency fixes.
