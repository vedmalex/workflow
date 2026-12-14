# Lens Discovery: 10-Step Pipeline and Modes

Lens Discovery is the structured process of identifying which properties, invariants, and failure modes are relevant to the target code or specification.

## 1. Discovery Modes

- **`DISCOVERY=auto`** (default): Runs discovery to build the lens map, then proceeds with verification checks up to the selected `DEPTH` budget.
- **`DISCOVERY=only`**: Analyzes the scope, produces the lens discovery map and planned checks, and validates the report. **Zero code execution or production edits**, even if `MODE=fix`.
- **`DISCOVERY=off`**: Skips lens discovery and falls back directly to the signal-based method router. DBC remains active. `LENSES` must be set to `AUTO`; passing a manual lens list when discovery is `off` is an input error.

---

## 2. The 10-Step Discovery Sequence

1. **Inventory**:
   Inspect the scope bounded by the request. Identify inputs/outputs, mutable state, persistent side effects, trust boundaries, actors, clocks, randomness, and error paths. Do not expand into an uncontrolled repository-wide audit.
2. **Explicit Properties**:
   Extract stated contracts, specifications, ticket requirements, and interface invariants. Begin the DBC registry.
3. **Implicit Assumptions**:
   For each key operation, determine what must silently hold for correctness: single caller? sorted data? monotonic clock? idempotent delivery? Link each assumption to its guarantor or mark as `assumed`.
4. **Perturbations**:
   Identify relevant environmental and input perturbations: $0 / 1 / \infty$, boundary values, duplicates, reordering, async concurrency, cancellation, partial failures, version upgrades.
5. **Catalog Mapping**:
   Map candidate properties against the 19 standard catalog lenses in [lens-catalog.md](lens-catalog.md).
6. **Catalog Gaps (`custom:<slug>`)**:
   If a significant domain aspect is not covered by the 19 catalog lenses, create a `custom:<slug>` card. Custom lenses MUST include a specific property question, perturbation, and verifiable oracle.
7. **Pairwise Interactions**:
   For grounded lenses, examine pairs that share state, resources, or boundaries:
   - `replay × atomicity` (retries during partial failure)
   - `ownership × cache-consistency` (stale permissions after role revocation)
   - `progress × resources` (worker cancellation/shutdown leaking locks or listeners)
   - `state-lifecycle × compatibility` (mixed-version serialization during rollout/upgrade)
8. **Check Verifiability & Oracles**:
   Determine available mechanisms, tools, and oracles. If an independent oracle is missing, document as an open question; do not plan a verified check without an oracle.
9. **Prioritization & Budget Reconciliation**:
   Filter eligible lenses according to `DEPTH` budget caps:
   - `quick`: up to 2 primary lenses, up to 1 interaction.
   - `standard`: up to 4 primary lenses, up to 2 interactions.
   - `deep`: all grounded lenses and interactions within budget.
10. **Bounded Feedback**:
   If verification reveals a new unexpected execution path, refine the discovery card map (max 1 additional pass in standard mode).

---

## 3. Lens Card Required Fields

```text
id: catalog-id | custom:<slug>
kind: catalog | custom
title: Concise description
applicability: grounded | tentative | rejected
source_refs: [ "file:line", ... ] (mandatory for grounded)
scope: Target component or symbols
question: Which exact property must hold?
contract_ids: [ "C-01", ... ]
assumptions: [ "Monotonic clock guaranteed by OS", ... ]
perturbations: [ "Network timeout", "Duplicate message" ]
oracle: Independent reference rule
candidate_methods: [ "STATE", "FMEA" ]
candidate_mechanisms: [ "schedule-exploration" ]
selection: selected | deferred | rejected
reason: Stated rationale for selection or deferral
blockers: Environmental blockers if any
```

---

## 4. Grounded vs. Defect Semantics

- Marking a lens as `grounded` means its relevance to the inspected code path is proven by evidence. It does **NOT** mean a bug exists. A grounded lens may yield zero violations if the implementation is correct.
