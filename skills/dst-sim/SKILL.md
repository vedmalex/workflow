---
name: dst-sim
description: Runnable Deterministic-Simulation-Testing (DST) harness. Use when the operator says "run a DST simulation of <feature>", "simulate N concurrent agents on this write-surface", "give me a seeded replay harness", "find the seed that breaks this invariant", "prove this concurrency fix under simulation", "replay seed <n>", or RU "промоделируй N агентов детерминированно", "найди seed, который ломает инвариант", "запусти DST-симуляцию", "детерминированный replay по seed".
---

# DST Simulation Harness (`dst-sim`)

`dst-sim` runs seeded, single-process, replay-by-seed N-actor simulations over a System Under Test (SUT) and fail-stops on the first violated invariant with a `DST_SEED=<n>` witness.

## Four Inputs
1. **SUT:** Real concurrent handlers/state-machine functions under test (with clock/RNG/IO seams).
2. **ACTORS:** Agent archetypes and bounded operation streams.
3. **INVARIANTS:** Safety properties asserted after each step or at the end of the run.
4. **FAULTS (optional):** Standard fault classes — `crash mid-write`, `torn write`, `lock-steal / timeout`, `event reorder`.

## Core Contracts
- **Replay Determinism:** A run is a pure function of `(seed, actors, faults)`. Re-running the same `DST_SEED` must produce a byte-identical trace and final-state projection.
- **Test Teeth (`GREEN ↔ RED`):** An invariant is considered proven only after demonstrating that it actually fails (`RED`) on a broken path or injected fault, then passes (`GREEN`) with the fix.

## Workflow: Declare → Run → Analyze
1. **Declare:** Define actors, invariants, and optional faults for the target write-surface.
2. **Run:** Execute single-seed or multi-seed sweep (`DST_SEED` governs all interleaving and fault timing).
3. **Analyze:**
   - Report seed range, per-invariant verdicts (`PASS` / `FAIL`), and trace summary.
   - On violation, print the minimal `DST_SEED=<n>` replay command so the failure reproduces bit-for-bit.

## Boundary
- Runs simulations and reports invariant verdicts; does NOT edit product code or gate workflow phases.
