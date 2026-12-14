# Logic Verification Report

**Target Scope**: `{scope.target}`  
**Revision / Baseline**: `{scope.revision}`  
**Task Type**: `{request.task}` | **Depth**: `{request.depth}` | **Mode**: `{request.mode}`  
**Discovery Mode**: `{discovery.mode}`  

---

## 1. Contracts Registry (DBC Layer)

| ID | Kind | Origin | Source | Statement | Observables | Oracle |
|---|---|---|---|---|---|---|
| C-01 | precondition | explicit | `path/to/spec:L10` | When eventId is repeated, debit happens at most once | return code, balance | unique idempotency key check |
| C-02 | invariant | derived | `path/to/code:L45` | Parent state inactive implies all child regions inactive | active regions list | state hierarchy query |

*Origins: `explicit` (spec/doc), `derived` (code intent/tests), `assumed` (unconfirmed assumption; cannot claim confirmed violation without independent basis).*

---

## 2. Route & Execution Policy

- **Route Mode**: `{routing.route_mode}`
- **Selected Methods**: `{routing.selected}`
- **Deferred Candidates**:
  - `{method}`: `{reason}`
- **Execution Policy**: `{routing.execution_policy}`
- **Blockers / Warnings**: `{routing.blockers}` / `{routing.warnings}`

---

## 3. Lens Discovery Summary

- **Selected Lenses**:
  - `boundaries`: grounded (`file:line`), question: ..., perturbations: ...
  - `atomicity`: grounded (`file:line`), question: ..., perturbations: ...
- **Selected Interactions**:
  - `replay × atomicity`: shared path `handler.go`, scenario: duplicate request during network timeout
- **Deferred / Rejected Lenses**:
  - `resources`: deferred due to standard depth budget

---

## 4. Findings

### LV-001: {Title of finding}
- **Status / Severity / Confidence**: confirmed / high / high
- **Methods**: DBC, STATE, FMEA
- **Contract**: C-01; Source: `api.go:120`
- **Location**: `service.go:230-245` (callee chain: `db.go:40`)
- **Property**: At most one debit per idempotency key regardless of delivery retries.
- **Counterexample**:
  1. Send request A with key `K1` -> succeeds, writes DB.
  2. Network timeout drops acknowledgment to client.
  3. Client retries request A with key `K1` within 100ms.
  4. Second request bypasses in-memory cache before flush -> double debit.
- **Expected**: HTTP 200 with cached result, single debit in DB.
- **Actual / Observation**: Second debit inserted, balance decremented twice.
- **Verification**: executed (`evidence_ids: [E-01]`)
- **Impact**: Monetary loss / duplicate transaction.
- **Fix Direction**: Wrap debit check-and-insert in transactional unique constraint or serializable transaction.
- **Regression Check**: Test `TestDuplicateDebitRace_verify` must fail before fix and pass after fix.
- **Limitations**: Tested against local PostgreSQL mock; timing depends on queue latency.

---

## 5. Evidence Registry

| ID | Verification | Summary | Command / Scenario | Exit Code | Observation |
|---|---|---|---|---|---|
| E-01 | executed | Race condition reproduced | `go test -run TestDuplicateDebitRace_verify` | 1 | `FAIL: expected 1 debit, got 2` |
| E-02 | reasoned | Formal inductive trace | Inspection of `engine.go:88-112` | N/A | Path condition reachable from public API |

---

## 6. Checks Registry

| ID | Status | Mechanism | Oracle | Lenses | Contracts | Evidence |
|---|---|---|---|---|---|---|
| CHK-01 | violated | schedule-exploration | unique key index | replay, atomicity | C-01 | E-01 |
| CHK-02 | planned | reference-model | semantic spec | boundaries | C-02 | - |

---

## 7. Coverage & Limitations

- **Contracts Total**: `{coverage.contracts_total}` | **Covered**: `{coverage.contracts_covered}`
- **Lenses Explored**: `{coverage.lenses_covered}`
- **Identified Coverage Gaps**:
  - G-01: Fuzzing on binary payload boundary deferred due to standard depth budget.
  - G-02: Cluster failover restart testing blocked due to lack of local container runtime.
- **Verification Limitations**:
  - Analysis is bounded by local test environment. Passing checks do not constitute a formal proof of absence of all bugs.
