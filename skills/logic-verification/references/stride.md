# Method: Threat Modeling across Trust Boundaries (STRIDE)

STRIDE explores security invariants and boundary violations across trust perimeters.

## 1. Input
- Code handling authentication, multi-tenancy, authorization, cryptography, serialization, or network input parsing.

---

## 2. Operational Procedure

1. **Map Trust Boundaries & Assets**:
   - Identify actors (unauthenticated client, tenant user, admin, background daemon).
   - Identify sensitive assets (tokens, tenant data, cryptographic keys, system resources).
   - Identify trust boundaries (public HTTP to internal service, tenant A to tenant B).
2. **Evaluate STRIDE Categories**:
   - **S**poofing: Can an actor impersonate another identity or service?
   - **T**ampering: Can message payload, JWT token, or DB row be modified in transit without detection?
   - **R**epudiation: Can a user deny performing an action without verifiable audit evidence?
   - **I**nformation Disclosure: Can tenant A read tenant B's data via ID manipulation or error stacks?
   - **D**enial of Service: Can malformed input, regex exponential blowup, or unbounded loops exhaust memory/CPU?
   - **E**levation of Privilege: Can an unprivileged user invoke administrative functions or mutate roles?
3. **Falsify Security Contract**:
   - Trace attack preconditions from a real entry point.
   - *Strict Rule*: Redact real credentials/keys in all evidence; use synthetic mock values.

---

## 3. Minimum Output
- Boundary Threat Table:
  `Actor | Asset | Trust Boundary | Category | Attack Preconditions | Verifiable Contract Violation`

---

## 4. Non-Applicability Conditions
- Code operating entirely within an isolated, single-tenant, unprivileged execution context without external inputs.

---

## 5. Practical Example

```text
Actor: Authenticated Tenant User (Tenant 42)
Asset: Invoice Document (belongs to Tenant 99)
Trust Boundary: Public REST API -> Invoicing Service
Category: Information Disclosure & Tampering (BOLA / IDOR)

Preconditions: Attacker knows or guesses `invoiceId = 10099`.
Endpoint: GET /api/v1/invoices/10099
Code Inspection:
`SELECT * FROM invoices WHERE id = :invoiceId` (missing `AND tenant_id = :currentTenantId`).

Observed Violation:
Tenant 42 receives full invoice details of Tenant 99.
Contract Violated: C-07 (Tenant isolation invariant across all queries).
Verification: Local test making request with Tenant 42 session targeting Tenant 99 entity ID.
```
