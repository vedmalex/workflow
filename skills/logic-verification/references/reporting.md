# Reporting Standards and Findings Specification

This reference defines the schema, evidence criteria, deduplication policy, and status semantics for logic-verification reports.

## 1. Finding Card Schema

Every finding reported by the logic verifier must adhere to the standard card format:

```text
ID: LV-001
Title: Short descriptive title of the defect
Status / Severity / Confidence: confirmed / high / high
Methods: DBC, STATE, FMEA
Contract: C-01; Origin / Basis: <real citation>
Location: <real file:line citation and callee chain>
Property: <exact assertion and precondition requirements>
Counterexample: <minimal input, initial state, event sequence or schedule>
Expected: <result required by contract>
Actual / Observation: <observed output or reasoned violation>
Verification: executed (evidence_ids: [E-01]) | reasoned (evidence_ids: [E-02]) | not_run
Impact: <system, security, or business consequence>
Fix Direction: <minimal architectural or code change preserving property>
Regression Check: <specific test assertion that prevents recurrence>
Limitations: <environmental bounds or unverified external assumptions>
```

---

## 2. Statuses, Severities, and Verification Types

### Finding Status
- **`confirmed`**: A concrete, reachable counterexample violates an established contract. Backed by `executed` or step-by-step `reasoned` evidence. Cannot be based solely on an `assumed` contract without independent verification!
- **`hypothesis`**: Plausible violation path identified, but prerequisites, reachability, or normative requirement cannot be fully confirmed from available scope.
- **`rejected`**: Initial suspicion refuted; includes explanation of which guarantor or constraint protects the property.

### Verification Types
- **`executed`**: Verified by actual local test execution, fuzzing, or fault injection. Command, cwd, exit code, and observation must be logged.
- **`reasoned`**: Verified through deductive logic and complete code path inspection (every hop cited, preconditions reachable from public API).
- **`not_run`**: Not executed (e.g. quick depth, missing tool).

### Severity Levels
- **`critical`**: Verified access to foreign tenant data, unrecoverable data loss/corruption, complete service failure.
- **`high`**: Significant breach of core business workflow, financial discrepancy, or security control.
- **`medium`**: Functional error with bounded blast radius or fallback available.
- **`low`**: Minor inconsistency or contract deviation with low practical impact.

*Rule: Severity reflects real-world impact and reachability, NOT the prestige of the method (e.g. a STRIDE finding is not automatically critical).*

---

## 3. Deduplication Policy
- **One Root Cause = One Finding**: Multiple manifestations, scenarios, or methods discovering the same underlying logical flaw are merged into a single finding card listing all involved methods.
- Independent bugs violating the same property are reported as distinct findings.

---

## 4. Coverage & Honesty
- Reports must map:
  $$\text{Lens} \longrightarrow \text{Contract} \longrightarrow \text{Check} \longrightarrow \text{Evidence}$$
- Gaps and unverified properties must be explicitly listed in `coverage.gaps` and `limitations`.
- Zero findings does NOT equal a mathematical proof of program correctness; report states: *"Within the analyzed scope and evaluated properties, no violations were discovered."*
