# Method: Differential Testing (DIFF)

DIFF verifies behavior preservation and backward compatibility across refactorings, optimizations, migrations, or alternative implementations.

## 1. Input
- Current code under test and an accessible baseline (prior git commit, reference branch, or legacy service).

---

## 2. Operational Procedure

1. **Establish Baseline & Equivalence Boundary**:
   - Determine baseline reference revision ($v_{old}$).
   - Define expected equivalence scope: which observable behaviors MUST match exactly.
2. **Define Observables & Normalization**:
   - Observables include: returned payload, HTTP status codes, error shapes, side-effect sequencing, database rows.
   - *Strict Rule on Normalization*: Normalization (stripping dynamic timestamps, server IDs) is permitted ONLY for agreed non-functional noise.
3. **Execute Both Versions on Identical Inputs**:
   - Run candidate inputs (from property generators or regression fixtures) against both $v_{old}$ and $v_{new}$.
   - Compare outputs.
4. **Detect Behavioral Drift**:
   - Capture minimal input where $v_{new}(x) \neq v_{old}(x)$.
5. **CRITICAL CAVEAT: Baseline Is Not an Oracle**:
   - If both $v_{old}$ and $v_{new}$ share an identical defect, DIFF will report PASS. DIFF must always be combined with DBC/PROP to ensure correctness of the requirement itself!

---

## 3. Minimum Output
- Baseline reference identifier.
- Equivalence scope and declared normalization rules.
- Minimal input and concrete observable difference between versions.

---

## 4. Non-Applicability Conditions
- Brand new features (`TASK=feature`) where no prior implementation exists.
- Inaccessible baseline (missing git commit or environment).

---

## 5. Practical Example

```text
Target: SortCatalogItems refactored from O(N^2) bubble sort to O(N log N) quicksort.
Baseline: git rev-parse HEAD~1 (Commit a5b75e)

Equivalence Scope: Sorted list of items by price.
Differential Property Check:
Input: [Item(id=1, price=100), Item(id=2, price=100)]
Baseline Output: [Item(id=1, price=100), Item(id=2, price=100)] (Stable)
New Output:      [Item(id=2, price=100), Item(id=1, price=100)] (Unstable Quicksort)

Observable Difference: Order of equal-price items altered!
Contract Violated: C-06 (Stable tie-breaking order in catalog search).
```
