# Method: Failure Modes and Effects Analysis (FMEA)

FMEA systematically evaluates how each component, side effect, or I/O boundary fails and examines the consequences for overall system state.

## 1. Input
- Code paths containing database operations, network RPCs, file I/O, cache updates, or third-party integrations.

---

## 2. Operational Procedure

1. **Enumerate Side Effects**:
   - List every point of persistent mutation or network interaction along the execution path.
2. **Inject Failure Modes at Each Point**:
   - *Pre-call failure*: connection refused, timeout before dispatch.
   - *Post-call failure*: operation completed on remote service, but acknowledgment/response dropped in transit.
   - *Partial write failure*: multi-row update or batch operation fails midway.
   - *Slow execution*: downstream service latency causes timeout on caller before remote completion.
3. **Trace System Consequence & Recovery**:
   - What happens to state? Does it ensure full rollback (strong exception safety), leave partial mutations (basic safety), or invoke compensating actions?
   - Do not fabricate numerical RPN or probability scores unless real telemetry data is provided.
4. **Formulate Verification**:
   - Construct simulated fault injection tests (using mocks, fakes, or network fault proxies).

---

## 3. Minimum Output
- FMEA Table:
  `Side Effect | Failure Mode | Observed State Result | Violated Contract | Verification Check`

---

## 4. Non-Applicability Conditions
- Pure in-memory algorithms without persistent state, distributed boundaries, or external dependencies.

---

## 5. Practical Example

```text
Side Effect: CheckoutService.processOrder
1. Step 1: OrdersDB.insertOrder(order) -> Succeeded.
2. Step 2: PaymentGateway.chargeCard(card, amount) -> Succeeded.
3. Step 3: OrdersDB.updateStatus(order.id, "PAID") -> DB connection drops (crash/timeout).

Observed Result:
Customer's card is debited, but order remains in status "PENDING_PAYMENT". Retry job runs and charges card a second time!
Violated Contract: C-03 (Atomicity of order placement and financial charge).
Verification: Fault-injection test injecting socket error after PaymentGateway return.
```
