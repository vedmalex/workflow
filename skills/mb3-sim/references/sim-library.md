# mb3-sim — sim library pointer (NOT a copy)

`mb3-sim` is a **thin router** over the Deterministic-Simulation-Testing harness
library. This file is a POINTER to the single source of truth — it intentionally
does NOT restate the API (that would fork the SoT).

## The library (the single source of truth)

```
plugins/_shared/runtime/sim/
├── index.ts                 # the barrel — the single coherent injection surface; re-exports everything below
├── README.md                # the library design + the M1/M2/M3 WP-DAG
├── op-stream.ts             # (M3-WP1) SimOp union + createOpStream(seed, spec) + ActorSpec
├── actor-archetypes.ts      # (M3-WP1) the 4 archetype ActorSpec fixtures (ORCHESTRATOR/EDIT-ONLY-WORKER/CRITIC/CLI-DIRECT)
├── n-actor-runner.ts        # (M3-WP2) runSimulation(actors, opts) → SimulationResult; simReplayProjection
├── invariants/
│   ├── index.ts             # (X-WP5) InvariantRegistry + InvariantViolationError (fail-stop)
│   └── sim-trace.ts         # (M3-WP3) the 7 SimTrace invariants + checkSimTraceInvariants / assertSimTraceInvariants
├── replay.ts                # (M3-WP4) runWithSeed / replay / printSeedReport / drawSeed (the seed lifecycle capstone)
├── scenarios/
│   └── multi-agent.ts       # (M3-WP5) the 6 named scenarios (S-FANOUT/S-CONCURRENT-CLAIM/S-DA-DIFF-GATE/S-DA-SAME-GATE/S-SESSION-ENFORCE/S-HANDOFF)
└── faults.ts                # (M3-WP6) the 4 FaultSpec classes + createFaultInjector (fault injection)
```

Plus the deterministic substrate the above compose over: `rng.ts` (seeded RNG),
`clock.ts` (virtual clock), `scheduler.ts` (interleave scheduler), `lock-provider.ts`
(parameterized cross-process lock DI), `memfs.ts` / `storage-provider.ts`
(in-memory backend), and the M2 drivers (`sim-mcp-driver.ts`, `sim-cli-driver.ts`,
`sim-hook-dispatcher.ts`).

## The replay-by-seed contract

- Env var: **`DST_SEED`** (`DST_SEED_ENV`); default `0x9E3779B9` (`DST_SEED_DEFAULT`).
- Resolution: explicit › `DST_SEED` env › a deterministic generated seed.
- A run is a pure function of `(seed, actors, faults)`; the same seed reproduces the
  identical trace + store; a violation fail-stops with a `DST_SEED=<n>` witness.

## Design context (further SoT)

- `.llm-wiki/pages/mb3-deterministic-simulation-testing.md` — the DST feasibility
  study (TigerBeetle P1-P7, the fault model, the seam inventory).
- `.llm-wiki/pages/mb3-dst-architectural-review-lens.md` — the D1-D8 readiness rubric
  the COMPLEMENT lens (`mb3-dst`) applies.

If the library API changes, update the library + its README FIRST, then this skill
(SKILL.md entry-point table + this pointer) follows. Never let the skill restatement
become a second source of truth.
