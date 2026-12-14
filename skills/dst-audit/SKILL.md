---
name: dst-audit
description: Strict DST-readiness lens. Use for "audit codebase for DST readiness", "DST debt inventory", "which write-surfaces are non-simulatable", "design a feature DST-aware from the start", "DST design checklist for <feature>"; RU "проаудируй кодовую базу на DST-готовность", "спроектируй фичу DST-aware". Produces a DstAuditReport (AUDIT mode) or a DstDesignChecklist (DESIGN mode).
---

# DST Readiness Auditor & Design Assistant (`dst-audit`)

`dst-audit` evaluates a codebase (or planned feature) against Deterministic Simulation Testing (DST) readiness: *will a seeded, single-process replay reproduce this code's behavior — and any bug in it — bit-for-bit?*

DST is a mandatory coverage bar wherever concurrency, state machines, timers, retries, locks, migrations, or background loops exist. Identified seam gaps are expected to be fixed rather than left as permanent debt.

Two modes:
- **AUDIT** (default): static posture of concurrent write-surfaces → `DstAuditReport` (D1–D8 verdicts, status per surface, ranked seam backlog).
- **DESIGN**: plan a new feature DST-aware before implementation → `DstDesignChecklist.md`.

## Boundary & Anti-Slop Guard
- **Non-goals:** Does NOT run simulations (`dst-sim`'s job) and does NOT edit product code directly.
- **Scope boundary:** Flag only concurrent/stateful write-surfaces (event-store append, ID allocation, locks, state/phase transitions, claim/release, background schedulers) or nondeterministic dependencies.
- **Observable predicate:** a value matters iff (1) a replay assertion reads it, OR (2) it branches control-flow, OR (3) it enters a hash/ordering input. Decorative time/random is `PASS`.
- **A seam without a deterministic test is debt.**

## D1–D8 Rubric & Qualitative Posture
- **D1 Determinism (Clock):** No observable wall-clock (`Date.now()`, `setTimeout`) on write-surfaces; inject virtual clock seams.
- **D2 Randomness / IDs:** No observable unseeded RNG or non-deterministic IDs; inject seeded RNG/ID seams.
- **D3 Seam Isolation:** External I/O (FS, network, DB, IPC) sits behind swappable interfaces/seams.
- **D4 Idempotency & Ordering:** Retries, duplicate deliveries, and out-of-order messages are handled safely.
- **D5 State Visibility:** Internal state transitions are inspectable without wall-clock sleeps.
- **D6 Reproducible Ordering:** Map/set iteration and hashing are deterministic under a given seed.
- **D7 Invariant Oracle:** Explicit step-by-step or post-run invariants are asserted (fail-stop, no silent skips).
- **D8 Fault Injection & Anti-Vacuous Tests:** Crash, torn-write, lock-steal, and reorder faults are injected at seam boundaries. Reject vacuous concurrency tests (`sleep` / `setTimeout` delays that pass even without a lock).

**Posture per write-surface (no artificial numeric scores):**
- **`DST-READY`**: 0 observable violations across D1–D6 AND real D7 invariants + D8 fault-injection coverage exist.
- **`NEEDS-SEAM`**: remediable D1–D6 violations or missing D7/D8 tests — must be fixed before considering the surface DST-covered.
- **`NON-SIMULATABLE`**: structural/architectural barrier preventing deterministic replay without redesign.

## Workflow
1. **Scope:** Identify all concurrent/stateful write-surfaces in `scope_globs` (or `feature_spec` in DESIGN mode).
2. **Evaluate:** Check each surface against D1–D8, applying the observable predicate.
3. **Report:**
   - **AUDIT:** Output `DstAuditReport` with per-surface posture (`DST-READY` / `NEEDS-SEAM` / `NON-SIMULATABLE`) and ordered seam fixes.
   - **DESIGN:** Output `DstDesignChecklist.md` with 4 sections: (1) touched write-surfaces, (2) D1–D8 seam checklist, (3) D7 fail-stop invariant predicates, (4) D8 fault → injection-seam table.

## Related Skills
- `dst-sim` — specification and execution of the project's language-specific DST harness.
- `dst-log` — runtime capture of anomalies and replay context for promotion into DST scenarios.
