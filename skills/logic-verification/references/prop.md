# Method: Property-Based & Metamorphic Testing (PROP)

PROP verifies general invariants across arbitrary input domains using property-based generation, metamorphic relations, and shrinking.

## 1. Input
- Functions, parsers, serializers, mathematical transformations, or sorting/filtering logic.
- Invariants that must hold across wide or infinite input distributions.

---

## 2. Operational Procedure

1. **Formulate Invariant Properties**:
   - *Algebraic Invariants*: Idempotence ($f(f(x)) = f(x)$), round-trip ($decode(encode(x)) = x$), conservation ($\text{len}(filter(xs)) \le \text{len}(xs)$).
   - *Metamorphic Relations*: If an exact oracle is unavailable, define relation between transformed inputs:
     e.g., $sort(reverse(xs)) == sort(xs)$. (Ensure transformation validity: permutation preserves output only when order is insignificant!).
2. **Design Generators & Partition Domains**:
   - Define input boundaries: $0, 1, 2^{31}-1$, empty strings, UTF-8 multibyte, null bytes, NaN, infinity.
3. **Generate & Fuzz with Independent Oracle**:
   - Execute property tests using framework (e.g. `fast-check`, `Hypothesis`, `rapid`). Do not run arbitrary fuzzing without a verifiable oracle!
   - Capture seed for reproducibility.
4. **Shrink Counterexample**:
   - Minimize the failing input to the simplest possible counterexample that reproduces the failure.

---

## 3. Minimum Output
- Property definition and oracle specification.
- Generator domain classes and seed (if randomized).
- Minimal shrunk counterexample input demonstrating contract violation.

---

## 4. Non-Applicability Conditions
- Black-box systems with non-deterministic or uncontrolled external side effects where neither an exact oracle nor metamorphic relations can be established.

---

## 5. Practical Example

```text
Property: ParseAndSerializeJSON preserves exact numerical precision for 64-bit integers.
Oracle: BigInt(roundTrip(x)) === BigInt(x)
Failing Input (Shrunk):
x = 9007199254740993 (2^53 + 1)
Observation:
encode(x) -> "9007199254740992" (coerced to IEEE-754 double precision float).
Contract Violated: C-05 (Lossless 64-bit ID representation).
```
