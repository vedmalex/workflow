# Contracts Registry (DBC Layer)

Design by Contract (DBC) is the mandatory foundation of every logic verification session. Before selecting or executing any specific check, the agent MUST construct a registry of relevant contracts.

## 1. Schema of a Contract

Every contract in the registry must contain the following required fields:

| Field | Description | Values / Examples |
|---|---|---|
| `id` | Stable identifier within the verification session | `C-01`, `C-02`, etc. |
| `statement` | Exact, testable assertion with applicable preconditions | *"When a debit request is retried with the same idempotency key, the account balance is debited at most once."* |
| `kind` | Category of contract guarantee | `precondition`, `postcondition`, `invariant`, `error`, `temporal` |
| `origin` | Basis of knowledge | `explicit` (spec/doc), `derived` (code/test intent), `assumed` (hypothesis) |
| `source` | Concrete citation where contract was defined or observed | `docs/checkout.md:section-3`, `payment_service.go:L114` |
| `observables` | Measurable system behavior determining compliance | Return values, state mutations, error codes, database rows, emitted events |
| `oracle` | Independent evaluation rule for pass vs fail | Unique DB constraint query, mathematical reference function, state assertion |

---

## 2. Contract Kinds

- **Precondition (`precondition`)**: Conditions the caller must establish before invoking the operation. E.g., valid token, non-negative transfer amount, non-null parameters.
- **Postcondition (`postcondition`)**: Guarantees established by the system upon successful normal return. E.g., destination account credited, order status set to `PAID`.
- **Invariant (`invariant`)**: Properties that must hold across all reachable valid states (before and after every public operation). E.g., $\sum balances = Total$, child states inactive when parent state is inactive.
- **Error Behavior (`error`)**: Guarantees upheld when an operation fails or raises an exception. Distinguish exception safety levels:
  - *No-throw*: Never fails.
  - *Strong (all-or-nothing)*: State is rolled back completely to pre-call state.
  - *Basic*: State remains valid and uncorrupted, but partial side effects may persist.
- **Temporal Guarantee (`temporal`)**: Liveness or ordering relationship between events. E.g., event A is always followed by event B within 5 seconds.

---

## 3. Safety vs. Liveness

- **Safety ("Nothing bad happens")**: Violation can be demonstrated by a finite counterexample (a specific state or sequence of calls leading to an invalid state).
- **Liveness ("Something good eventually happens")**: Cannot be refuted by a finite timeout alone unless a bounded deadline was explicitly contracted. When testing liveness on finite execution horizons, state the observation window explicitly; do not claim permanent livelock or deadlock without proof.

---

## 4. Origin Rules & Hard Invariants

- **`explicit`**: Stated in normative documentation, API schemas, product specs, or ticket requirements.
- **`derived`**: Inferred directly from code mechanisms (guards, types, database constraints, existing assertions). Note: current code is NOT normative; code may be buggy!
- **`assumed`**: Hypothesized by the agent where the specification is silent or ambiguous.
- **CRITICAL RULE**: An `assumed` contract CANNOT be used to declare a `confirmed` defect in the implementation. If an assumed contract is violated, it must be reported as a `hypothesis` or `spec_gap` until an authoritative requirement is established.
