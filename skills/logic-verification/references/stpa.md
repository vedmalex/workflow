# Method: System-Theoretic Process Analysis (STPA)

STPA identifies hazards arising from complex control structures and feedback loops, specifically where hazardous behavior occurs *without any component breaking* (systems behave as designed, but coordinate unsafely).

## 1. Input
- Multi-component systems, microservices, background reconciliation loops, retry and circuit-breaker coordinators.

---

## 2. Operational Procedure

1. **Map the Control Structure**:
   - Identify Controllers, Controlled Processes, Control Actions (commands), and Feedback Channels.
2. **Analyze Unsafe Control Actions (UCAs)**:
   Evaluate four classic UCA archetypes for each control action:
   - *UCA-1*: Control action **not provided** when required by safety constraint.
   - *UCA-2*: Control action **provided** in unsafe context.
   - *UCA-3*: Control action provided **too early, too late, or out of order**.
   - *UCA-4*: Control action **stopped too soon or applied too long**.
3. **Inspect Process Model Inconsistency**:
   - What does the controller *believe* the process state is vs. what the state *actually is*? (e.g. controller assumes request timed out and failed, but worker is still executing).
4. **Formulate Verification**:
   - Build scenario simulating the misaligned feedback loop.

---

## 3. Minimum Output
- Control structure diagram or table.
- Table of Unsafe Control Actions (UCA):
  `Controller | Control Action | UCA Archetype | Flawed Context / Mental Model | Violated Safety Constraint | Scenario`

---

## 4. Non-Applicability Conditions
- Monolithic pure data structures or simple leaf libraries without feedback loops or asynchronous control commands.

---

## 5. Practical Example

```text
Controller: Order Cancellation Worker
Controlled Process: Warehouse Fulfillment Service
Control Action: CancelShipment(orderId)
Feedback: ShipmentStatus(orderId)

UCA Identified (UCA-3: Too late / out of order):
- Action: CancelShipment issued by worker.
- Context: Customer initiated cancellation 200ms after payment. Cancellation worker observed status "PACKING".
- Flawed Process Model: Worker assumes shipment can be aborted while packing.
- Reality: Warehouse worker scanned item onto delivery truck 10ms prior to cancellation receipt.
- Hazard: Customer is refunded while goods are physically in transit.
Safety Constraint Violated: Never issue refund without confirmed warehouse hold.
```
