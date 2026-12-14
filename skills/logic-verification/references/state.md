# Method: State & Transition Analysis (STATE)

STATE explores discrete states, transitions, concurrency interleavings, and lifecycle protocols.

## 1. Input
- Code containing status enums, state machines, lifecycle hooks, async operations, or shared mutable variables.
- Requirements describing allowed and forbidden sequences of actions.

---

## 2. Operational Procedure

1. **Extract State Space**:
   - Identify discrete states, flags, and composite/nested states (including parallel regions).
   - Identify triggering events and transitions.
2. **Build Transition Matrix**:
   - Map $(State_{current}, Event) \to (State_{next}, Actions)$.
   - Explicitly identify forbidden transitions and unexpected duplicate events.
3. **Analyze Concurrency & Interleavings**:
   - Identify shared resources (memory, DB rows, files).
   - Test for lost updates, check-then-act races, and out-of-order event consumption.
   - For race conditions, use controlled barriers/synchronization (e.g. `fast-check` async model run or `CountDownLatch`), not raw non-deterministic `sleep`.
4. **Falsify Invariants**:
   - Generate candidate sequences: e.g. duplicate close, message arrival in uninitialized state, parent cancellation while child worker is active.

---

## 3. Minimum Output
- State transition table or state diagram.
- Concrete minimal sequence of events or interleaving schedule violating the state contract.

---

## 4. Non-Applicability Conditions
- Pure mathematical functions without state, memory persistence, or async execution.
- Single static constants or enums that do not alter execution paths.

---

## 5. Practical Example

```text
Target: Order lifecycle manager (INIT -> PENDING -> AUTHORIZED -> SHIPPED / CANCELLED)
Event Sequence Violating Invariant:
1. Order created [INIT]
2. Payment initiated [PENDING]
3. Customer cancels [CANCELLED]
4. Late async webhook arrives from payment gateway: "AUTH_SUCCESS"
Observation: Order transitions from CANCELLED to AUTHORIZED, shipping cancelled item!
Contract Violated: C-02 (Terminal states CANCELLED and SHIPPED cannot accept authorization events).
```
