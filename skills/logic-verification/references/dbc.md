# Method: Design by Contract (DBC)

DBC is the foundational method of the logic-verification skill, executed across all task types.

## 1. Input
- Code artifacts, diffs, interface specifications, or requirement documents in scope.
- Declared behavior, error expectations, and domain assumptions.

---

## 2. Operational Procedure

1. **Extract Operations**: Identify every public function, API handler, state machine transition, and persistent mutation in the scope.
2. **Formulate Clauses**: For each operation, formulate:
   - *Preconditions*: What must caller satisfy?
   - *Postconditions*: What is guaranteed on normal exit?
   - *Invariants*: What must hold before, during idle states, and after?
   - *Error Behavior*: What rollback or compensation is promised upon failure?
3. **Trace Guarantors**: For each implicit assumption (e.g. non-null, unique key, monotonic sequence), inspect whether a lower layer (DB constraint, callee, framework middleware) already guarantees it.
4. **Link to Verification**: Associate each contract clause with a verifiable oracle.

---

## 3. Minimum Output
- Populated Contracts Registry (`C-01`, `C-02`, ...).
- Explicit mapping connecting each planned verification check to a contract ID.
- List of `assumed` assumptions documented as open specification questions.

---

## 4. Non-Applicability Conditions
- DBC itself is **never non-applicable**; it is the universal contract layer.
- Clauses without observable effects (e.g. pure internal formatting conventions) should not be framed as contracts.

---

## 5. Practical Example

```text
Operation: TransferFunds(fromAccount, toAccount, amount, idempotencyKey)
- C-01 [precondition / explicit]: amount > 0, fromAccount != toAccount.
- C-02 [postcondition / explicit]: fromAccount balance decreased by amount, toAccount balance increased by amount.
- C-03 [invariant / explicit]: sum(balances) remains constant; fromAccount.balance >= 0.
- C-04 [invariant / explicit]: exactly one debit recorded for any given idempotencyKey.
- C-05 [error / explicit]: if payment gateway fails, neither balance is altered (strong exception safety).
```
