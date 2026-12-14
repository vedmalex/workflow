---
name: mb3-sim
description: Runnable Deterministic-Simulation-Testing (DST) harness. Use this skill when the operator says (1) "run a DST simulation of <feature>", "simulate N concurrent agents on this write-surface", "give me a seeded replay harness for this", "build a deterministic interleave test", "find the seed that breaks this invariant", "prove this concurrency fix under simulation", (2) "declare actors + invariants + faults and run the sim", "what DST_SEED reproduces this race", "replay seed <n>", "sweep seeds for an invariant violation", (3) "промоделируй N агентов детерминированно", "найди seed, который ломает инвариант", "запусти DST-симуляцию", "детерминированный replay по seed". Declare FOUR inputs — SUT functions + ACTORS (archetype op-streams) + INVARIANTS + FAULTS — and get a seeded, replay-by-seed N-actor simulation over the REAL MB3 workflow engine that fail-stops on the first violated invariant with a DST_SEED replay witness. A THIN ROUTER over plugins/_shared/runtime/sim/ primitives — duplicates NO sim logic. The EXECUTION complement of mb3-dst (the advisory readiness lens): mb3-dst AUDITS which write-surfaces are simulatable; mb3-sim RUNS the simulation. Runs simulations; gates NO phase exits; emits NO DA verdict / MB3 T-tier.
---

# Memory Bank DST Harness — the runnable seeded, replay-by-seed N-actor simulator

`mb3-sim` is the **execution rib** of Deterministic-Simulation-Testing in MB3.
You **declare four inputs** and get a runnable simulation:

| Input | What you declare | Where it comes from |
|---|---|---|
| **SUT** | the system-under-test functions the sim drives (the REAL co-located MB3 handlers — task/claim/phase/artifact/da-capture) | `sim/n-actor-runner.ts` (`runSimulation`) drives them; you rarely write SUT code — you point the sim at the real engine. |
| **ACTORS** | which agent archetypes run + their bounded op budgets + task universes | `sim/actor-archetypes.ts` (4 fixtures) + `sim/op-stream.ts` (`createOpStream`, `ActorSpec`) |
| **INVARIANTS** | which safety properties must hold on every seed | `sim/invariants/sim-trace.ts` (7 invariants) + `sim/invariants/index.ts` (the registry) |
| **FAULTS** | which crash / torn-write / lock-steal / reorder faults to inject (optional) | `sim/faults.ts` (4 `FaultSpec` classes + `createFaultInjector`) |

…and the sim returns a **deterministic, replay-by-seed** result: the same
`DST_SEED` reproduces the IDENTICAL interleave + final store, and any invariant
violation **fail-stops** with a `DST_SEED=<n>` witness you re-run to reproduce.

> **Single source of truth = the sim library.** This skill is a **thin router**
> over `plugins/_shared/runtime/sim/`. It declares no simulation logic of its own.
> Every primitive named below lives in that library (see `sim/README.md` and
> `.llm-wiki/pages/mb3-deterministic-simulation-testing.md` for the full design).
> **This skill REFERENCES those primitives; it does NOT duplicate them.**

## Role — declare-model → run-sim → analyze

Use `mb3-sim` to take a write-surface or a multi-agent interaction and **run** it
as a seeded simulation, the same declare→run→analyze shape as `flow-optimizer`
(model→sweep→analyze) and the `zigsim-modeler` family. The three steps:

1. **Declare the model** — pick the ACTORS (archetypes), the INVARIANTS to assert,
   and any FAULTS to inject. (The SUT is the real engine — you point at it, you do
   not re-implement it.)
2. **Run the sim** — `runSimulation(actors, { seed, seedTasks })` (one scenario) or
   `runWithSeed({ seed })` (the representative scenario sweep). The seed governs the
   interleave; the run is a pure function of `(seed, actors, faults)`.
3. **Analyze** — read the per-invariant verdicts and the trace facts; on a
   violation, replay the printed `DST_SEED` to reproduce the exact failing
   interleave.

## Boundary Contract — what this skill is, and is NOT

**Primary question.** *Given these actors interleaving over this write-surface
(optionally under these faults), does every declared invariant hold on every
seed — and if not, what is the minimal seeded interleave that breaks it?*

| Thing | What it is | NOT this skill |
|---|---|---|
| **`mb3-sim`** (this) | RUNS a seeded N-actor simulation; reports invariant verdicts + replay seed | — |
| **`mb3-dst`** (the lens) | advisory AUDIT/DESIGN of DST *readiness* (DRS + D1-D8); runs NO simulation | this skill is the runnable harness `mb3-dst` defers to |
| **CD-62 cross-lens** | per-diff auto-firing readiness review inside `mb3-architect`/`mb3-critic` | NOT a simulation run |
| **`mb3-implementer`** | fixes the seams / writes the lock | this skill never edits product code |
| **`dst-harness`** | the general, project-agnostic DST-harness builder | `mb3-sim` is the **MB3 Layer-1a instance** of it — one concrete binding of the general harness over the extracted Layer-0 kernel (`plugins/_shared/runtime/sim-kernel/`); mechanics here are unchanged. |

**This skill does NOT**:
- Gate phase exits, emit a DA verdict, compute a DQS, or assign an MB3 T-tier — it
  is a test harness, not an authority. (Authority stays with `mb3-critic`.)
- Touch the live registry. The runner pins `MB3_REGISTRY_PATH` to a disposable
  temp project (`mkdtemp`); a stray live-registry write THROWS under the test
  preload (`MB3_FORBID_SYSTEM_WRITE`).
- Get imported by live runtime code. `sim/` is grep-guarded (`__tests__/sim/no-live-import.test.ts`):
  production NEVER depends on the harness.

If a future change makes `mb3-sim` gate a phase, emit a DA verdict, or get imported
by a live runtime file — that change has broken the boundary and must be reverted.

---

## The four declarative inputs

### (1) SUT — the system under test

The SUT is the **REAL MB3 workflow engine** over an in-memory / temp-fs backend:
`runSimulation` builds one shared temp-fs engine and dispatches every actor op
through the **co-located real handlers** (`task-crud.ts`, `claim.ts`,
`phase-commands.ts`, `evidence.ts`, the SM DA-capture runners). You do **not**
write or stub the SUT — the whole point is that the simulation drives production
code paths deterministically. The seams that make the real engine deterministic
(seeded RNG, virtual clock, parameterized lock provider, in-memory backend) are
the `SimSeams` DI bag (`sim/index.ts`); production passes none of them and runs
byte-identically.

### (2) ACTORS — archetype op-streams

An **`ActorSpec`** declares one agent: `{ actorId, sessionId, archetype, opBudget,
taskUniverse, phaseUniverse }`. `createOpStream(seed, spec)` (`sim/op-stream.ts`)
is a PURE function deriving the actor's whole op-stream from the seed alone (no
`Math.random` / wall-clock / real-uuid). The four canonical archetype fixtures
(`sim/actor-archetypes.ts`) cover the CD-41 multi-agent role taxonomy:

| Fixture | Archetype | Op-mix |
|---|---|---|
| `ORCHESTRATOR_ACTOR` | main session (CD-41) | create / start / transition / da-capture |
| `EDIT_ONLY_WORKER_ACTOR` | edit-only subagent | claim / artifact / evidence / release |
| `CRITIC_ACTOR` | mb3-critic DA gate | da-capture / advisory da_review |
| `CLI_DIRECT_ACTOR` | direct-CLI / human | handoff / claim / transition / release |

Spread a fixture and override fields to compose your scenario (e.g. pin a worker
to one `taskUniverse` so it never contends with another worker — the fan-out
model). Each actor's `opBudget` bounds its stream so the sim terminates.

### (3) INVARIANTS — the safety properties

The 7 declarable `SimTrace` invariants (`sim/invariants/sim-trace.ts`,
`SIMTRACE_INVARIANT_IDS`), each a pure predicate over the trace + final store with
a witness that names the conflicting actors / rows:

| Id | Property |
|---|---|
| `INV-CLAIM` | no two distinct actors hold one task's claim simultaneously (the lock serialized) |
| `INV-DA-UNIQUE` | at most one non-PROCEED `da_reviewed` per (task, phase) per session (TASK-489 dedup) |
| `INV-1` | persisted-row count = intended (no phantom / no silent duplicate) |
| `INV-2` | no torn / unparseable JSONL row survives |
| `INV-9` | the event-id counter is strictly monotonic (no dup / reorder) |
| `INV-SESSION-PTR` | each session resolves its OWN active task (per-session pointer isolation) |
| `INV-PHASE-LEGAL` | phase transitions follow the legal order (honest-scope: catches the runtime's unenforced order) |

Declare a SUBSET via `checkSimTraceInvariants(snapshot, { only: [...] })`
(non-fail-stop, collects every verdict) or `assertSimTraceInvariants(...)`
(fail-stop on the first violation with the seed/step context). The registry
(`InvariantRegistry.runAfterEachStep`) enforces the assert-and-crash contract: a
violated invariant CANNOT be silently logged-and-continued.

### (4) FAULTS — optional fault injection

Four declarable `FaultSpec` classes (`sim/faults.ts`), fired ONLY at scheduler
yield-points (deterministic, replay-by-seed; NO real fs — a `RealFsGuard` spy
proves it):

| Kind | What it corrupts | Gives teeth to |
|---|---|---|
| `F-CRASH-MID-APPEND` | aborts an actor between counter-allocate and append → a lost row | INV-1 (lost is benign, not a phantom) + INV-9 (counter still monotonic) |
| `F-TORN-WRITE` | truncates a >4KB append mid-write | INV-2 / INV-8 (recovery skips the torn line vs the atomicity gap is RED-flagged) |
| `F-LOCK-STEAL` | steals a held lock | INV-CLAIM (a stolen lock = two holders) |
| `F-REORDER` | reorders two appended rows | INV-9 (counter monotonicity) |

`createFaultInjector(scheduler, memfs?)` returns the hook a scenario drives via
`await injector.fireAt(label, actorId)` at a fire-point; the deterministic
fired-fault log (`injector.fired()`) is part of the replay record. The full
probabilistic fault atlas is explicitly DEFERRED (`DEFERRED_FAULT_ATLAS` — no
over-claim).

---

## The seed / replay output

The replay-by-seed env var is **`DST_SEED`** (`DST_SEED_ENV`); the documented
default constant is the golden-ratio `0x9E3779B9` (`DST_SEED_DEFAULT`). Seed
resolution is **explicit › `DST_SEED` env › a deterministic generated seed**
(`drawSeed` / `resolveDstSeed`).

- **Determinism.** A run is a pure function of `(seed, actors, faults)`: the SAME
  seed reproduces the IDENTICAL `SimTrace` + IDENTICAL final store. `simReplayProjection(result)`
  is the canonical byte-comparable projection; re-running a seed and deep-equalling
  the projection is the replay-determinism proof.
- **Fail-stop witness.** On a violation, `runWithSeed` builds a structured
  `SeedReport` — `{ seed, seedSource, gitCommit, scenario, failingInvariant,
  witness, message, minimalOpPrefix, replayCommand }` — and `printSeedReport(report)`
  renders the canonical `DST_SEED=<n> … invariant=<id>` line. The reader re-runs the
  printed `replayCommand` (`DST_SEED=<n> …`) to reproduce the EXACT failing
  interleave on any machine/session.
- **`runWithSeed` never `process.exit`s** — it RETURNS `exitCode` (0 clean / 1
  violation) so a test runner is never bricked; a CLI wrapper reads it and exits.

### Entry points (the thin-router surface)

| Goal | Call (from `sim/index.ts`) |
|---|---|
| run ONE scenario at a seed | `runSimulation(actors, { seed, seedTasks })` → `SimulationResult` |
| run a NAMED scenario over a seed range | `getMultiAgentScenario(name).run({ seeds })` → `ScenarioRunResult` |
| sweep the representative scenario set + fail-stop report | `runWithSeed({ seed })` → `RunWithSeedResult` |
| replay one seed byte-identically | `replay(seed)` / re-`runSimulation` + `simReplayProjection` |
| check a declared invariant subset | `checkSimTraceInvariants(snapshot, { only })` / `assertSimTraceInvariants(...)` |
| the 6 named multi-agent scenarios | `MULTI_AGENT_SCENARIOS` / `MULTI_AGENT_SCENARIO_NAMES` (S-FANOUT, S-CONCURRENT-CLAIM, S-DA-DIFF-GATE, S-DA-SAME-GATE, S-SESSION-ENFORCE, S-HANDOFF) |

---

## Worked example — declare a sim, run it green/red

`scripts/example-sim.ts` is a complete, runnable worked example: it DECLARES a sim
(1 orchestrator + 3 edit-only workers pinned to DIFFERENT tasks; INVARIANTS
`INV-CLAIM` + `INV-DA-UNIQUE`; a bounded 8-seed sweep; no fault in the green
baseline) and RUNS it to a deterministic result. It imports the four inputs from
`sim/index.ts` and composes them — it duplicates NO sim logic.

```bash
# GREEN — every declared invariant holds on every seed; replay is byte-identical (exit 0)
bun run scripts/example-sim.ts

# GREEN, pinned seed (replay-by-seed)
DST_SEED=123 bun run scripts/example-sim.ts

# RED — inject a fabricated double-claim into the trace; INV-CLAIM fail-stops with a
# DST_SEED witness, proving the invariant has TEETH (exit 1)
MB3_SIM_EXAMPLE_INJECT_RED=1 bun run scripts/example-sim.ts
```

GREEN output ends with `RESULT: GREEN — every declared invariant held on every
seed; replay is byte-identical.` and **exit 0**. RED output prints, for each seed,
`[RED] DST_SEED=<n> invariant=INV-CLAIM VIOLATED` + the conflicting-actors witness +
the replay command, ends with `RESULT: RED`, and **exits 1**. The RED path is the
RED-before that makes the GREEN non-vacuous: the SAME invariant that PASSES on the
real trace FAILS on the corrupted one.

To build your OWN harness for an MB3 feature, copy the example's shape: declare your
ACTORS (spread the archetypes), your INVARIANTS subset, your FAULTS, your seed range
— then `runSimulation` + `checkSimTraceInvariants`. No re-derivation of the wiring.

---

## Testing

- Run the worked example green AND red (above) — green exit 0, red exit 1.
- The sim library's own suite is the regression net:
  `bun test --isolate __tests__/sim/` (must stay green). The named-scenario
  correctness proof is `__tests__/sim/m3-wp5-multi-agent-scenarios.test.ts`; the
  central concurrency-regression thesis is `__tests__/sim/m3-wp7-concurrency-regression-supersede.test.ts`.
- Always `--isolate` (memory `test-suite-isolate-flag-and-genuine-bug-catalog`):
  plain `bun test` leaks a process-global `mock.module()` across files.

## When NOT to use this skill

- You want a **static** readiness posture (DRS + D1-D8) without running anything →
  that is **`mb3-dst`** (AUDIT/DESIGN). `mb3-sim` is the runnable complement.
- You want a phase gate / DA verdict / T-tier → that is `mb3-critic` / `mb3-prd`.
  `mb3-sim` reports invariant verdicts, not MB3 authority.
- You want to FIX a seam (add a lock, parameterize a clock) → that is
  `mb3-implementer`. This skill only RUNS the sim that proves the fix.

## References

- `references/sim-library.md` — pointer to the sim library SoT (NOT a copy).
- `plugins/_shared/runtime/sim/README.md` — the library design + WP-DAG.
- `.llm-wiki/pages/mb3-deterministic-simulation-testing.md` — the DST feasibility
  study (TigerBeetle P1-P7, fault model, seam inventory).
- `mb3-dst` SKILL.md — the advisory readiness lens this harness complements.
