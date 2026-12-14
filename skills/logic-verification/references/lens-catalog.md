# Initial Lens Catalog (19 Lenses)

The lens catalog groups common system properties and failure dimensions into three primary families: Data, Execution, and Boundaries.

## 1. Data Family

| Lens ID | What to Investigate | Typical Methods |
|---|---|---|
| `boundaries` | $0, 1, \infty$, range limits, empty strings, null bytes, off-by-one errors | DBC, PROP |
| `representation` | Loss of precision, units, Unicode normalization, serialization round-trips | DBC, PROP, DIFF |
| `conservation` | Financial balance, total quantities, unique identifiers, conservation of items | DBC, PROP, STATE |
| `data-provenance` | Source authenticity, versioning, data freshness, valid inputs for decisions | DBC, PROP, STRIDE |

---

## 2. Execution Family

| Lens ID | What to Investigate | Typical Methods |
|---|---|---|
| `state-lifecycle` | Reachability, legal transitions, nested regions, initialization/shutdown | DBC, STATE |
| `atomicity` | All-or-nothing rollback guarantees, commit boundaries, partial side-effects | DBC, FMEA, STATE |
| `replay` | Idempotency, duplicate events, dedup window duration, at-most-once delivery | DBC, PROP, STATE, FMEA |
| `ordering` | Event causality, effect sequencing, message permutations | STATE, PROP, FTA |
| `concurrency` | Lost updates, check-then-act races, mutex invariants, linearizability | STATE, PROP |
| `time` | TTL expiry, timeouts, deadline monotonicity, clock skew, late responses | STATE, STPA, PROP |
| `progress` | Termination, livelock, starvation, deadlock, eventual consistency | DBC, STATE, STPA |
| `recovery` | Crash/restart durability, log replay, compensation transactions | FMEA, FTA, STATE |
| `determinism` | Identical outputs on identical inputs, seeding, hidden state leakage | DBC, PROP, DIFF |

---

## 3. Boundaries Family

| Lens ID | What to Investigate | Typical Methods |
|---|---|---|
| `ownership` | Tenant isolation, user role boundaries, privilege elevation, revocation | DBC, STRIDE, STATE |
| `cache-consistency` | Cache key collisions, invalidation lag, cache stampede, stale reads | DBC, STATE, FMEA |
| `resources` | Leaks of handles, sockets, goroutines, DB connections, backpressure, and idle/background power drain (unstopped timers, rAF/render loops on hidden tabs, polling, held wake locks/GPU/audio contexts) | DBC, FMEA, STATE |
| `compatibility` | API contract evolution, schema migration, mixed-version cluster support | DBC, DIFF, PROP |
| `control-feedback` | Misaligned controller beliefs, timeouts/retries causing unintended feedback | STPA, STATE, FTA |
| `observability` | Can success/partial/failure be distinguished in logs and metrics? | DBC, FMEA, STRIDE |

---

## 4. Custom Lenses (`custom:<slug>`)

When a specific domain invariant is not captured by the 19 standard catalog lenses:
- Name format: `custom:<domain-slug>` (e.g. `custom:tokenomics-bonding-curve`, `custom:morphological-derivation`).
- Must declare:
  1. Provenance link to requirement or domain specification.
  2. Specific falsifiable question.
  3. Concrete perturbation model.
  4. Independent verification oracle.
- Custom lenses remain scoped to the session and are not automatically merged into the global catalog.
