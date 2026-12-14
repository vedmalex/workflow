# Routing Rules, Signals, and Budgets

This reference defines how tasks and evidence signals are mapped to verification methods, prioritized, and budgeted.

## 1. Task Classification (TASK)

Every verification task belongs to one of six canonical types:

| TASK | Description | Base Methods | Expected Output |
|---|---|---|---|
| `spec` | Requirements, API design, RFC, architecture document | DBC, STATE, FTA | Contradictions, missing properties, forbidden states, undefined error paths |
| `feature` | New function, PR, or implementation diff | DBC, PROP | Property verification, counterexamples, scenario checks |
| `bugfix` | Defect report, fix commit, failing test | DBC, PROP, FMEA, MUT | Counterexample for original bug; regression test that fails before and passes after fix |
| `refactor` | Code restructuring claiming "no behavior change" | DBC, DIFF, PROP | Differential property tests against baseline revision; equivalence verification |
| `tests` | Test suite audit or test adequacy question | DBC, MUT, PROP | Mutation score on contract logic; uncovered boundary properties |
| `incident` | Postmortem, logs, crash dump, outage | DBC, FTA, STPA, FMEA | Minimal cut set of causal events; multi-factor reproduction scenario |

*Note: DBC is mandatory across all tasks without exception.*

---

## 2. Observable Signals & Method Mapping

A signal is an observable pattern in the codebase or problem statement. Every signal MUST cite a concrete `file:line` (or document section/timestamp) that was actually inspected.

| Code / Problem Signal | Method | What must be confirmed before adding |
|---|---|---|
| Enums representing lifecycle, status fields, retry loops, handshake protocols | STATE | Transitions affect allowable behavior; enum is not merely a dictionary of constants. |
| Async/await, goroutines, threads, locks, shared memory, event loops | STATE | Potential interleavings can violate invariants or cause lost updates / deadlocks. |
| Database writes, HTTP/RPC calls, queue messages, file writes, payment gateways | FMEA | Side effect lies on a significant execution path; failure can leave partial state. |
| Strict negative invariants: "never", "at most once", "exactly once", "no loss" | FTA | Specific top-level hazard (unwanted event) is clearly identifiable. |
| Multi-controller coordination, feedback loops, timeout/retry compensations | STPA | Hazard can arise from interaction between components even when none fails. |
| Auth boundaries, multi-tenancy, tokens, user roles, untrusted input parsing | STRIDE | Clear trust boundary exists; sensitive asset is identified. |
| Numerical domains, encodings, collections, transformations, equivalence classes | PROP | Property or metamorphic relation (e.g. idempotence, commutativity) is specifiable. |
| Existing tests claiming to cover contract-enforcing branches | MUT | Test suite runs locally and exercises contract-guarding logic. |
| Algorithm replacement, migration, optimization with backwards compatibility | DIFF | Baseline revision or independent reference implementation is accessible. |

---

## 3. Prioritization Tuple & Tie-Breaking

When `METHODS=AUTO`, candidate methods are ranked deterministically by the following tuple:

1. **Direct Signal or Known Defect**: Method is backed by a confirmed code signal or directly addresses a reported bug (weight: 1 vs 0).
2. **High-Impact Contracts Count**: Number of contracts affected by this method that have `high` business/architectural impact.
3. **Total Contracts Count**: Total number of unique contracts touched by this method.
4. **Base Set Membership**: Whether the method is part of the canonical base set for the current `TASK`.
5. **Base Set Order**: Index of the method within the canonical base set.
6. **Fixed Tie-Break Order**: Deterministic fallback:
   $$\text{STATE} \succ \text{PROP} \succ \text{FMEA} \succ \text{FTA} \succ \text{STPA} \succ \text{STRIDE} \succ \text{MUT} \succ \text{DIFF}$$

---

## 4. Depth Budgets

| DEPTH | AUTO Methods Budget | Execution Policy | Scope & Intent |
|---|---|---|---|
| `quick` | DBC + at most 1 additional | **Forbidden** (read-only) | Fast static/analytical review; no test generation or execution. |
| `standard` | DBC + up to 3 additional | **Minimal Checks** | Write and execute minimal reproducible counterexample tests. |
| `deep` | DBC + all triggered + MUT | **Full Checks & Mutation** | Comprehensive scenario testing, fault injection, and contract mutation analysis. |

---

## 5. Manual Override (`METHODS: <list>`)

- Explicit `METHODS` overrides the AUTO selection and the numerical cap, marked with `route_mode: manual`.
- DBC is always prepended if omitted.
- **Budget rules on execution still hold**: `DEPTH=quick` strictly forbids execution even if `MUT` was manually requested.
- In manual deep mode, if `MUT` is not listed, a warning is recorded that mutation analysis was excluded by user choice.
