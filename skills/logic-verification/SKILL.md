---
name: logic-verification
description: Portable logic and invariant verification skill. Verifies code, diffs, specs, and incidents through contracts, properties, counterexamples, and reproducible tests. Implements 9 formal methods (DBC, STATE, PROP, FMEA, FTA, STPA, STRIDE, MUT, DIFF), a 10-step lens discovery pipeline, 19 property lenses, and 14 check mechanisms.
---

# Logic Verification (v1.1)

Core question: **"Which property must hold, and which concrete input, event sequence, or interleaving violates it?"**

Formula of result:
$$\text{Property (Contract)} \longrightarrow \text{Counterexample} \longrightarrow \text{Verification Check} \longrightarrow \text{Fix Direction}$$

This skill does NOT provide stylistic reviews, generic advice, or ungrounded risk lists. In review mode, production code is never modified.

---

## Interaction Model

- Type: non-interactive (default)
- State: stateless
- Why state: each session evaluates a specific code or specification scope against its contracts.
- Why this type: returns one deterministic verification report with grounded counterexamples.
- Override: pass INTERACTIVE=true when user requests conversational contract formulation.
- In non-interactive mode: inspect the scope, construct contracts, select lenses/methods, execute checks, and return the complete verification report.
- In interactive mode: discuss contracts and potential counterexamples incrementally with the user.

---

## 1. Input Parameters

Parameters can be passed in structured format or inferred from plain text:

```text
TASK:      feature | spec | bugfix | refactor | tests | incident   (inferred or specified)
SCOPE:     paths, symbols, git diff ref, or document boundaries
DEPTH:     quick | standard | deep                                (default: standard)
METHODS:   AUTO | DBC,STATE,PROP,...                              (default: AUTO)
DISCOVERY: auto | only | off                                      (default: auto)
LENSES:    AUTO | boundaries,atomicity,...                        (default: AUTO)
BASELINE:  revision or path for DIFF                              (optional)
MODE:      review | fix                                           (default: review)
OUTPUT:    output report path                                     (optional)
LIMITS:    time, iteration, or tool limits                        (optional)
```

### Parameter Semantics
- **`DEPTH=quick`**: Pure analytical inspection; test execution, fuzzing, and mutation are **strictly forbidden**.
- **`DEPTH=standard`**: Write and run minimal reproducible checks for selected properties.
- **`DEPTH=deep`**: Comprehensive fault injection, targeted state sequences, and mutation testing (`MUT`).
- **`DISCOVERY=only`**: Emits lens discovery cards, contracts, and planned checks; **zero code execution**, even if `MODE=fix`.
- **`DISCOVERY=off`**: Bypasses discovery, relies on baseline task and signal routing. `LENSES` must be `AUTO`.
- **`MODE=review`**: Read, analyze, create local `*verify*` tests. Production code is never touched.
- **`MODE=fix`**: In addition to review, permits minimal targeted patch for confirmed defects, followed by re-verification.

---

## 2. Execution Workflow

### Step 1: Environment & Scope Ingestion
- Determine worktree status, available test runners, and language stacks using `rg` / `git status`.
- Normalize input parameters to standard JSON object.

### Step 2: Contract Registry & Lens Discovery
- Read scoped requirements, code, and diffs.
- Extract explicit, derived, and assumed contracts into the DBC Registry.
- Execute Lens Discovery (§18) unless `DISCOVERY=off`:
  1. Inventory: inputs, mutable states, side effects, boundaries, clocks, errors.
  2. Map properties to the [Lens Catalog](references/lens-catalog.md).
  3. Ground custom properties as `custom:<slug>`.
  4. Identify pairwise interactions (e.g. `replay × atomicity`).
  5. Select lenses using `scripts/select_lenses.py`.

### Step 3: Deterministic Routing
- Run `python3 scripts/route_methods.py` with normalized inputs, signals, and contract priorities.
- DBC is always active.
- Lazy load ONLY the reference files corresponding to the selected methods:
  - DBC: [contracts.md](references/contracts.md) / [dbc.md](references/dbc.md)
  - STATE: [state.md](references/state.md)
  - PROP: [prop.md](references/prop.md)
  - FMEA: [fmea.md](references/fmea.md)
  - FTA: [fta.md](references/fta.md)
  - STPA: [stpa.md](references/stpa.md)
  - STRIDE: [stride.md](references/stride.md)
  - MUT: [mut.md](references/mut.md)
  - DIFF: [diff.md](references/diff.md)
  - Mechanisms: [check-mechanisms.md](references/check-mechanisms.md)

### Step 4: Formulate & Execute Checks
- Formulate concrete test assertions against contracts (not copying implementation code).
- For each candidate violation, trace feasibility from entry point and check lower-level guarantors.
- If execution is permitted (`DEPTH != quick` and `DISCOVERY != only`):
  - Execute minimal reproducible test with project tooling.
  - Shrink failing inputs or event sequences to minimal counterexamples.
  - Log command, cwd, exit code, and observation.

### Step 5: Verification of Findings
- Classify findings into `confirmed`, `hypothesis`, or `rejected`.
- *Invariant*: A finding on an `assumed` contract cannot be declared `confirmed` without independent justification.

### Step 6: Fix & Re-Verify (MODE=fix only)
- Apply minimal patch addressing the root cause of confirmed findings.
- Re-run verification tests to prove that regression test passes and no new violations occur.

### Step 7: Report & Validation
- Compile Markdown report ([report-template.md](assets/report-template.md)) and structured JSON.
- Run `python3 scripts/validate_report.py --report <path>` to verify structural integrity, reference resolution, and honesty.
- Present final summary with confirmed findings, coverage gaps, and limitations.

---

## 3. Worktree Safety Rules

- Verification tests MUST follow naming conventions (e.g. `<name>_verify_test.go`, `<name>.verify.test.ts`, `tests/test_<name>_verify.py`) or run in temporary directories.
- In `review` mode, never alter production source files.
- Mutations (`MUT`) must be executed in isolated temporary snapshots; never leave mutated files in the working copy.
- Never print or leak real credentials or secrets in evidence.
- Environmental crashes or missing runners are reported as `blockers`, not as defects in target code.

---

## Testing

Run the automated test suite and behavioral evaluation fixtures:

```bash
# Unit tests for routing, lens selection, and report validation
python3 -m unittest discover -s tests/logic-verification -p "test_*.py"

# QA quality gates validation
python3 skills/skill-validator/scripts/validate_qa_gates.py skills/logic-verification
```

---

## Error Handling

| Error Condition | Recovery / Handling Policy |
|---|---|
| Invalid TASK or DEPTH parameter | Return actionable error listing valid options; do not substitute silently |
| Signal lacks source citation or contract ID | Reject signal with warning; fall back to base task routing |
| Baseline revision unavailable for DIFF | Mark DIFF check as `blocked (baseline_missing)`; continue with DBC and PROP |
| Missing local test runtime / tools | Record `blocker` in report; provide candidate verification code for manual run |
| Report schema validation failure | Fix structural links and re-run `validate_report.py`; never emit invalid JSON |

---

## Related Skills

- `adversarial-verify-util` - Skeptic pass verifying fixes and claims against source state.
- `adversarial-critic-util` - Devil's advocate review of architecture and plans.
- `mb3-critic` - Authoritative Devil's Advocate gate clearance in MB3 workflow.
