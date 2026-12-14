# Method: Fault Tree Analysis (FTA)

FTA performs top-down deductive failure analysis to discover all combinations of lower-level events that cause a specific critical top-level hazard.

## 1. Input
- A defined top-level hazard (e.g. "Double debit occurs", "Unauthorized tenant reads private data", "Database corrupted").
- System architecture, error handling logic, and retry protocols.

---

## 2. Operational Procedure

1. **Define the Top Undesirable Event (Hazard)**:
   - Formulate precise, falsifiable statement of the forbidden occurrence.
2. **Decompose via Logic Gates (AND / OR)**:
   - Identify immediate, necessary, and sufficient causes:
     - **OR Gate**: Any single event triggers the hazard.
     - **AND Gate**: Hazard requires simultaneous or sequential co-occurrence of multiple conditions.
3. **Determine Minimal Cut Sets (MCS)**:
   - A cut set is a combination of primary events that guarantees the top event occurs.
   - A cut set is *minimal* only if removing any single event prevents the hazard.
   - *Strict Rule*: Do not claim a cut set is minimal until you have verified the necessity of each constituent event.
4. **Construct Reproduction**:
   - Synthesize a concrete multi-factor test scenario that activates the identified minimal cut set.

---

## 3. Minimum Output
- Fault tree diagram or structured logical cause table.
- At least one concrete minimal combination of events (cut set) proven sufficient to trigger the top event.

---

## 4. Non-Applicability Conditions
- Broad exploratory quality reviews where no specific safety, security, or business hazard is defined.

---

## 5. Practical Example

```text
Top Hazard: Double billing for a single customer transaction.

Decomposition:
[Top Event] Double Billing Occurs
  └── [AND Gate] (Both conditions must hold)
        ├── [Event A] Webhook delivery retried by payment provider due to network timeout
        └── [Event B] In-memory deduplication cache evicted key prior to retry arrival

Minimal Cut Set: {Event A, Event B}
Test Reproduction:
1. Fire webhook for event #101 -> processed, stored in cache with 5s TTL.
2. Advance virtual time by 6s (evicts cache).
3. Resend webhook for event #101.
Result: Second debit emitted. Minimal combination verified!
```
