---
name: dst-audit
description: Advisory DST-readiness lens. Use for "audit codebase for DST readiness", "DST debt inventory", "DRS report", "which write-surfaces are non-simulatable", "design a feature DST-aware from the start", "DST design checklist for <feature>"; RU "проаудируй кодовую базу на DST-готовность", "спроектируй фичу DST-aware". Produces a DstAuditReport (AUDIT mode) or a DstDesignChecklist (DESIGN mode); advisory only — no gates.
---

# DST Readiness Auditor & Design Assistant (`dst-audit`)

`dst-audit` evaluates a codebase (or planned feature) against Deterministic Simulation Testing (DST) readiness: *will a seeded, single-process replay reproduce this code's behavior — and any bug in it — bit-for-bit?*

Two modes:
- **AUDIT** (default): static posture of concurrent write-surfaces → `DstAuditReport` (per-surface DRS, D1–D8 verdicts, ranked seam-debt backlog).
- **DESIGN**: plan a new feature DST-aware before implementation → `DstDesignChecklist.md`.

## Boundary Contract & §0 Anti-Slop Guard
- **Non-goals:** Does NOT run simulations (`dst-sim`'s job), does NOT gate phase exits, and does NOT edit product code.
- **Over-application Boundary (§0):**
  - If a finding is NOT on a concurrent write-surface (event-store append, ID allocation, lock, state/phase transition, claim/release) AND introduces no nondeterministic dependency — emit NOTHING.
  - **Observable predicate:** a value matters iff (1) a replay assertion reads it, OR (2) it branches control-flow, OR (3) it enters a hash/ordering input. Decorative time/random is **PASS**.
  - **A seam without a deterministic test is itself debt.** Deduct only for violations that are both **observable** and on a **write-surface**.

## D1–D8 Rubric & DRS Scoring
- **D1 Determinism:** No observable wall-clock (`Date.now()`, `setTimeout`) on write-surfaces; inject clock seams.
- **D2 Randomness / IDs:** No observable unseeded RNG or non-deterministic IDs; inject seeded RNG/ID seams.
- **D3 Seam Isolation:** External I/O (FS, network, DB, IPC) sits behind swappable interfaces/seams.
- **D4 Idempotency & Ordering:** Retries, duplicate deliveries, and out-of-order messages are handled safely.
- **D5 State Visibility:** Internal state transitions are inspectable without wall-clock sleeps.
- **D6 Reproducible Ordering:** Map/set iteration and hashing are deterministic under a given seed.
- **D7 Invariant Oracle:** Explicit step-by-step or post-run invariants can be asserted (fail-stop, no silent skips).
- **D8 Fault Injection & Anti-Vacuous Tests:** Crash, torn-write, lock-steal, and reorder faults can be injected at seam boundaries. Flag vacuous concurrency tests (`sleep` / `setTimeout` / env delays that pass even without a lock).

**DRS Formula (per write-surface, start 100):**
- Bare/unseamed write (D3/D4): `-30`
- Observable clock (D1): `-15`
- Observable RNG/ID (D2): `-15`
- Vacuous concurrency test (D8): `-10`
- Missing invariant (D7): `-5`
- **Scale:** `DST-READY` (85–100), `DST-PARTIAL` (65–84), `DST-BLOCKED` (40–64), `DST-HOSTILE` (0–39).

## Workflow
1. **Scope:** Identify concurrent write-surfaces in `scope_globs` (or `feature_spec` in DESIGN mode).
2. **Evaluate:** Check each surface against D1–D8, enforcing §0.
3. **Report:**
   - **AUDIT:** Output `DstAuditReport` with per-surface DRS, posture, and cheapest ranked seams.
   - **DESIGN:** Output `DstDesignChecklist.md` with 4 sections: (1) touched write-surfaces, (2) D1–D8 seam checklist, (3) D7 fail-stop invariant predicates, (4) D8 fault → injection-seam table.
