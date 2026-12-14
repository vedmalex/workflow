# Method: Mutation Testing (MUT)

MUT validates the strength, sensitivity, and completeness of tests by deliberately injecting targeted mutations into contract-enforcing lines of code.

## 1. Input
- Code containing contracts, guard clauses, or state updates, accompanied by an existing test suite.

---

## 2. Operational Procedure

1. **Target Contract-Enforcing Logic**:
   Focus specifically on operations that defend contracts:
   - Boundary comparisons (`>` to `>=`, `<` to `<=`).
   - Guard statements (inverting or removing `if (!authorized) return`).
   - Rollback and cleanup calls (`tx.Rollback()`, lock releases).
   - Deduplication / idempotency key lookups.
   - Ordering / async sequencing (`await`).
2. **Execute in Sandbox / Temporary Snapshot**:
   - *Strict Invariant*: Never mutate the active user worktree directly. Execute mutations in a temporary clone, git stash snapshot, or isolated memory buffer.
3. **Classify Mutation Outcomes**:
   - `killed`: A test failed *specifically due to an assertion violation* caused by the mutation.
   - `survived`: All tests passed despite the deliberate defect (indicates test gap!).
   - `equivalent`: Mutation does not change observable semantics.
   - `invalid`: Mutation failed to compile.
   - `timeout`: Mutation triggered an infinite loop.
   - `infra_error`: Test runner crashed due to environment issue.
   - `not_reached`: Mutated line was never executed during test run.
4. **Link Survived Mutations to Open Properties**:
   - Every survived reachable mutation is a candidate contract gap.

---

## 3. Minimum Output
- Mutation accounting ledger (`killed`, `survived`, `equivalent`, etc.).
- Direct mapping from each survived mutation to the specific uncovered contract property.

---

## 4. Non-Applicability Conditions
- `DEPTH=quick` (execution strictly forbidden).
- Codebases without a runnable local test suite.

---

## 5. Practical Example

```text
Target: Authorization Guard in RefundHandler
Original:
if (caller.Role != Role.Admin && caller.Role != Role.Manager) {
    throw new UnauthorizedException();
}

Mutation M-01 (Delete Guard):
// Guard commented out entirely.

Test Run Outcome:
All 14 unit tests PASSED.
Classification: SURVIVED.
Root Cause: Existing tests only tested valid Admin paths; no test asserted unauthorized rejection!
Uncovered Contract: C-04 (Only Admin or Manager callers can execute refunds).
Fix Direction: Add unit test asserting UnauthorizedException for Role.User.
```
