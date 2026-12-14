---
name: logic-verification
description: Portable logic and invariant verification skill. Verifies code, diffs, specs, and incidents through contracts, properties, counterexamples, and reproducible tests. Implements 9 formal methods (DBC, STATE, PROP, FMEA, FTA, STPA, STRIDE, MUT, DIFF), a 10-step lens discovery pipeline, 19 property lenses, and 14 check mechanisms.
---

# Logic Verification

Core question: **"Which property must hold, and which concrete input, event sequence, or interleaving violates it?"**

Formula: `Property (Contract) → Counterexample → Verification Check → Fix Direction`

Does NOT provide stylistic reviews, generic advice, or ungrounded risk lists. In `review` mode, production code is never modified.

---

## 1. Input Parameters

```text
TASK:      feature | spec | bugfix | refactor | tests | incident   (inferred or specified)
SCOPE:     paths, symbols, git diff ref, or document boundaries
DEPTH:     quick | standard | deep                                (default: standard)
METHODS:   AUTO | DBC,STATE,PROP,...                              (default: AUTO)
DISCOVERY: auto | only | off                                      (default: auto)
LENSES:    AUTO | boundaries,atomicity,...                        (default: AUTO)
BASELINE:  revision or path for DIFF                              (optional)
MODE:      review | fix                                           (default: review)
```

- **`DEPTH=quick`**: Pure analytical inspection; code execution, fuzzing, and mutation are **forbidden**.
- **`DEPTH=standard`**: Minimal reproducible checks for selected properties.
- **`DEPTH=deep`**: Fault injection, targeted state sequences, and mutation testing (`MUT`).
- **`DISCOVERY=only`**: Emits contracts, lenses, and planned checks; **zero code execution**, even if `MODE=fix`.
- **`MODE=review`**: Read, analyze, run local `*verify*` tests. Production code is never touched.
- **`MODE=fix`**: Minimal targeted patch for confirmed defects + re-verification.

---

## 2. Routing & Depth Budgets

DBC is always active. When `METHODS=AUTO`, pick base methods from `TASK` and add signal-triggered methods (see [routing.md](references/routing.md) and [lens-discovery.md](references/lens-discovery.md)):

| TASK | Base Methods | Typical Signals |
|---|---|---|
| `feature` | `DBC`, `PROP` | state/lifecycle → `STATE`; auth/input → `STRIDE`; external deps → `FMEA` |
| `spec` | `DBC`, `STATE` | control loops → `STPA`; trust boundaries → `STRIDE` |
| `bugfix` | `DBC`, `DIFF` | regression/root cause → `FTA`, `PROP` |
| `refactor` | `DBC`, `DIFF` | behavioral equivalence → `PROP`, `STATE` |
| `tests` | `DBC`, `MUT` | weak assertions → `PROP` |
| `incident` | `DBC`, `FTA` | failure cascades → `FMEA`, `STPA`, `STATE` |

**Budgets by `DEPTH`:**
- `quick`: `DBC` + ≤1 method, ≤2 lenses, ≤1 pairwise interaction.
- `standard`: `DBC` + ≤3 methods, ≤4 lenses, ≤2 pairwise interactions.
- `deep`: all triggered methods + `MUT`, all relevant lenses.

Lazy-load ONLY the references needed for active methods:
- [contracts.md](references/contracts.md), [dbc.md](references/dbc.md), [state.md](references/state.md), [prop.md](references/prop.md), [fmea.md](references/fmea.md), [fta.md](references/fta.md), [stpa.md](references/stpa.md), [stride.md](references/stride.md), [mut.md](references/mut.md), [diff.md](references/diff.md)
- [lens-catalog.md](references/lens-catalog.md), [lens-discovery.md](references/lens-discovery.md), [routing.md](references/routing.md), [check-mechanisms.md](references/check-mechanisms.md), [reporting.md](references/reporting.md)

---

## 3. Execution Workflow

1. **Scope Ingestion:** Inspect worktree, stack, and available test runners (`rg`, `git status`).
2. **Contracts & Lens Discovery:** Extract explicit, derived, and assumed contracts into the DBC Registry. Unless `DISCOVERY=off`, inventory inputs/state/side-effects/boundaries/clocks/errors, map to [lens-catalog.md](references/lens-catalog.md), identify pairwise interactions (e.g. `replay × atomicity`), and apply the `DEPTH` budget.
3. **Formulate & Execute Checks:** Assert against contracts (not implementation copies). Trace feasibility from entry points. If permitted (`DEPTH != quick` and `DISCOVERY != only`), run minimal reproducible tests, shrink counterexamples, and log command, exit code, and observation.
4. **Verify & Classify Findings:** Classify each finding as `confirmed`, `hypothesis`, or `rejected`.
5. **Fix & Re-Verify (`MODE=fix` only):** Apply minimal root-cause patch and re-run verification checks.
6. **Report:** Emit Markdown report using [report-template.md](assets/report-template.md).

---

## 4. Report Honesty Invariants (Mandatory)

1. A `confirmed` finding on an `assumed` contract is forbidden without an explicit independent justification.
2. A `passed` check MUST have `executed` evidence (never mark static analysis as `passed` execution).
3. When `DEPTH=quick` or `DISCOVERY=only`, zero `executed` checks are allowed.
4. A check with `oracle=unknown` cannot be declared `passed` or `violated`.
5. Deferred lenses MUST be listed explicitly in coverage gaps — never silently dropped.
6. Missing local runtimes/tools or missing `BASELINE` are reported as `blocked`, never as target defects.

---

## 5. Worktree Safety Rules

- Name temporary verification tests cleanly (`*verify*`) or run them in temp dirs; never leave mutated files (`MUT`) in the working tree.
- Never alter production files in `review` mode; never print secrets/credentials in evidence.

## Related Skills

- `adversarial-verify-util` — Skeptic pass verifying fixes and claims against source state.
- `adversarial-critic-util` — Devil's advocate review of architecture, specs, and plans.
