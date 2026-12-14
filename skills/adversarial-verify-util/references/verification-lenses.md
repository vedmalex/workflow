# Verification Lenses

Use this file after the main skill has been selected. The main file decides when to activate each lens; this file defines the detailed bar.

## Shared Rules

- Re-check the real source-state evidence whenever it is reachable.
- Keep the review independent from the original author's narrative.
- Prefer counterexamples over agreement-by-default.
- Missing evidence usually means `unable_to_verify`, not invented certainty.
- A failed critical axis prevents a clean result.

## Grounding & Evidence

Questions:

- Which claims are directly supported by the current source state?
- Which citations actually resolve when you re-open them?
- Which logs, diffs, or examples prove the real behavior rather than a nearby proxy?
- Which statements are still only narrative?

Common failures:

- citation points to stale or different content
- evidence comes from a different branch, build, fixture, or scenario
- "done", "verified", or "safe" appears without direct proof
- examples demonstrate a happy-path proxy instead of the claimed behavior

## Verdict Challenge

Questions:

- If the artifact says `RESOLVED`, where is the active behavior change?
- If it says `SUPERSEDED`, what prevents the old failure mode from surviving in a new shape?
- If it says `DUPLICATE`, where is the matching root cause and scope?
- If it says `OPEN`, what current evidence still reproduces the problem?

Common failures:

- conclusion label chosen without checking the real path
- replacement explanation offered without proving equivalence
- duplicate claim matches symptoms but not cause
- "still open" asserted without current evidence

## Test Teeth

Minimum bar:

- the real subject under test is exercised on a public behavior path;
- there is a genuine `RED`-before` signal on that same path when feasible, preferably via a real kill-switch, regime knob, or old/new boundary;
- there is a `GREEN`-after` signal on that same path;
- the success signal and failure signal differ for the right reason;
- each load-bearing claim has its own falsification attempt, negative case, or counterexample challenge.

If a real-path `RED`-before is infeasible, the artifact must state why and provide the strongest available alternative on the same behavior surface.

Weak patterns:

- hand-coded failure path disconnected from the real subject under test
- warn-and-pass counted as proof of failure detection
- logic copied into the check instead of invoking the real behavior
- fake toggles or stubs that bypass the real path
- timing or concurrency checks that always pass
- a single global counterexample used to imply all load-bearing claims were challenged

## Counterexample Construction

Questions:

- What is the smallest way to make this specific load-bearing claim fail?
- Which input, mode, fixture, or sequence should break the promised behavior?
- Can you build a case where the evidence still looks green while the real claim is false?
- What would a skeptical reviewer try first to refute this?

Common failures:

- review never attempts to break a load-bearing claim
- only happy-path evidence is exercised
- a claim is left without its own falsification attempt
- confidence depends on assumptions the artifact never tests

## Critical Axes

Questions:

- Which booleans decide whether this result is safe to trust?
- Which axis would most damage the conclusion if it flipped false?
- Is each axis backed by direct evidence rather than narration?
- Are any important axes missing from the review?

Examples:

- `fix_active_on_real_path`
- `duplicate_matches_root_cause`
- `tests_reach_real_behavior`
- `counterexample_not_found`
- `evidence_grounded_in_current_source`

## Honesty Floor

Questions:

- Which parts are strongly evidenced?
- Which parts are only partially evidenced?
- What remains uncertain even if the result still passes?
- Is the language calibrated to what the evidence truly supports?

Common failures:

- overstated certainty from partial evidence
- omitted caveat that materially weakens the conclusion
- softening a real gap into vague language
- using confident wording to hide missing proof

## Independent Review Discipline

Questions:

- Is this review independent from the original author and their reasoning trail?
- Did the reviewer re-check the evidence instead of trusting prior summaries?
- Is there any sign of echoing the author's framing without challenge?
- Would a fresh reviewer reach the same result from the evidence alone?

Common failures:

- same-session self-review
- inherited conclusions not re-checked
- challenge section that never meaningfully challenges
- agreement language unsupported by fresh evidence
