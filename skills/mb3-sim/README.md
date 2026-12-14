# mb3-sim — Maintainer Notes

> **Operators consume `SKILL.md`.** This README is for skill *maintainers*: the
> thin-router discipline, the reconciliation with `mb3-dst`, and the worked-example
> contract. If you are using the harness, read `SKILL.md`.

`mb3-sim` is the runnable **Deterministic-Simulation-Testing (DST)** harness — the
EXECUTION rib of DST in MB3. It is a **thin router** over the sim library at
`plugins/_shared/runtime/sim/`. It is modeled on the `mb3-dst` skill topology (same
real-dir + 2-hop symlink registration, same advisory `skill.json` shape) and the
`flow-optimizer` declare-model→run-sim→analyze precedent.

## The thin-router discipline (the load-bearing maintainer rule)

The single most important property of this skill is that it **duplicates NO sim
logic**. Every simulation primitive — the op-stream generator, the N-actor runner,
the invariants, the replay capstone, the scenarios, the faults — lives in
`plugins/_shared/runtime/sim/`. The skill only:

1. Documents the four declarative inputs (SUT / ACTORS / INVARIANTS / FAULTS) and
   the seed/replay output (SKILL.md).
2. Ships ONE worked example (`scripts/example-sim.ts`) that IMPORTS those
   primitives and composes them into a runnable green/red sim.

**When extending, you MUST preserve this.** If you find yourself re-implementing a
scheduler, an invariant predicate, a seed generator, or a fault effect INSIDE this
skill — STOP. That logic belongs in `sim/`. The skill points; it does not
re-derive. The litmus test: *"does this code duplicate a function that already
exists in `sim/`?"* If yes, import it instead.

## File layout

```
mb3-sim/
├── SKILL.md                       # operator-facing declarative interface (the 4 inputs + seed/replay output)
├── skill.json                     # execution-harness sidecar metadata
├── README.md                      # this file (maintainer notes)
├── references/
│   └── sim-library.md             # POINTER to the sim library SoT (NOT a copy)
└── scripts/
    └── example-sim.ts             # the runnable worked example (green by default; MB3_SIM_EXAMPLE_INJECT_RED=1 → red)
```

There is **no `templates/`** directory: unlike `mb3-dst` (whose DESIGN mode emits a
checklist template), `mb3-sim` produces a runtime result, not a document — the
"template" is the worked example you copy.

## The worked example is the contract

`scripts/example-sim.ts` MUST stay runnable and MUST stay flippable green↔red:

- GREEN (default): `bun run scripts/example-sim.ts` → exit 0, every declared
  invariant holds on every seed, replay byte-identical.
- RED: `MB3_SIM_EXAMPLE_INJECT_RED=1 bun run scripts/example-sim.ts` → exit 1, a
  fabricated double-claim makes `INV-CLAIM` fail-stop with a `DST_SEED` witness.

The RED path is the RED-before that makes the GREEN non-vacuous (memory
`mb3-implementer-test-teeth-gap`): if the GREEN run can pass while a corrupted trace
ALSO passes, the example proves nothing. Keep both halves working when you touch the
example. The example's import path to `sim/index.ts` is the 5-level relative
`../../../../../_shared/runtime/sim/index.ts` (the skill is 5 dirs below `plugins/`);
if you move the skill, fix the depth.

## Reconciliation with `mb3-dst` (the orthogonality that must never blur)

`mb3-dst` and `mb3-sim` are complements — the review/planning rib and the execution
rib of the SAME discipline. The boundary:

| Thing | What it is | NOT this |
|---|---|---|
| **`mb3-dst`** (lens) | static AUDIT/DESIGN of DST *readiness* (DRS + D1-D8); runs NO simulation | does not run the sim |
| **`mb3-sim`** (this) | RUNS the seeded N-actor simulation; reports invariant verdicts + replay seed | does not score readiness / emit DRS |

`mb3-dst`'s SKILL.md + README previously called `mb3-sim` "the future harness
(deferred to Level-0 proof)". That pointer was UPDATED when this skill landed: the
Level-1 proof now exists (TASK-494 M1→M3 green), so the harness is BUILT — the lens
remains the complement, not a forward reference. If a future change makes `mb3-sim`
gate a phase, emit a DA verdict / DRS / T-tier, or get imported by a live runtime
file — that change has broken the boundary and must be reverted.

## Packaging gate

This skill was packaged ONLY AFTER the Level-1 proof existed (the M1→M3 sim library
green, including the M3-WP5 named-scenario correctness proof and the M3-WP7
de-vacuumized concurrency-regression thesis). Do not package a DST harness skill
ahead of a runnable, teeth-bearing proof — the whole value is that the sim actually
runs and catches real interleave bugs.

## Envelope convention

`mb3-sim` emits **no gating envelope**. It is an execution harness, not a gate: it
returns invariant verdicts + a replay seed, never a DA verdict or MB3 T-tier. Do NOT
add a JSON-schema file or a runtime validator — that machinery is reserved for
GATING envelopes (`mb3-critic.review/v2`). An execution harness that does not gate
must not imply gating authority.
