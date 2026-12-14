---
name: dst-sim
description: Blueprint and execution discipline for a project-specific Deterministic-Simulation-Testing (DST) harness. Use when setting up DST in a project, simulating N concurrent actors on a write-surface, building a seeded replay test, finding a seed that breaks an invariant, or proving a concurrency fix under simulation (RU "промоделируй N агентов детерминированно", "найди seed", "запусти DST-симуляцию", "создай DST-харнесс").
---

# DST Simulation Harness (`dst-sim`)

`dst-sim` defines the contract for **building and running a specialized DST harness in the target project's own programming language** (Rust, TypeScript, Go, Python, etc.). When initializing a project or adding the first concurrent/stateful module, create or extend the project's native DST harness so it solves the requirements below.

## Required Harness Capabilities (Target Language)
1. **Seeded PRNG & Virtual Clock:** All randomness, IDs, timeouts, and scheduling decisions derive from a single `DST_SEED=<n>`. No wall-clock sleeps.
2. **Real SUT Wiring:** Drives the project's real concurrent handlers/state-machine functions through swappable I/O, clock, and lock seams (avoid model-only reimplementations unless explicitly scoped).
3. **Bounded Actors & Op-Streams:** Runs N concurrent actor archetypes with bounded operation budgets and deterministic interleaving.
4. **Step/Post Invariant Oracles:** Asserts safety and progress invariants after every step and at shutdown; fail-stops immediately on the first violation.
5. **Fault Injection:** Supports standard fault classes at seam boundaries — `crash mid-write`, `torn write`, `lock-steal / timeout`, `event reorder`, `duplicate delivery`.
6. **Minimal Replay Witness:** Prints the exact `DST_SEED=<n>` replay command on failure so the failing interleaving reproduces bit-for-bit.

## Core Verification Contracts
- **Replay Determinism:** A run is a pure function of `(seed, actors, faults)`. Re-running the same `DST_SEED` must yield a byte-identical trace and final-state projection.
- **Test Teeth (`GREEN ↔ RED`):** An invariant is considered proven only after demonstrating that it fails (`RED`) on the broken path or injected fault, then passes (`GREEN`) with the fix.

## Workflow: Build/Extend → Run → Analyze
1. **Build or Extend Harness:** Implement missing seams/faults/actors in the project's language-native DST harness.
2. **Run:** Execute multi-seed sweeps (`DST_SEED` range) and single-seed replays.
3. **Analyze:** Report seed range, explored scenarios, per-invariant verdicts (`PASS` / `FAIL`), and exact `DST_SEED=<n>` replay commands on violation.

## Related Skills
- `dst-audit` — identify write-surfaces and seam gaps before building scenarios.
- `dst-log` — capture runtime anomalies for promotion into DST scenarios.
- `adversarial-verify-util` — independent verification of test teeth (`RED ↔ GREEN`).
