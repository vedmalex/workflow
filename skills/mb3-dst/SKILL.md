---
name: mb3-dst
description: Advisory DST-readiness lens. Use for "audit codebase for DST readiness", "DST debt inventory", "DRS report", "which write-surfaces are non-simulatable", "design a feature DST-aware from the start", "DST design checklist for <feature>"; RU "проаудируй кодовую базу на DST-готовность", "спроектируй фичу DST-aware". Produces a DstAuditReport (AUDIT mode) or a DstDesignChecklist (DESIGN mode); advisory only — no gates, no DA verdicts, no T-tier.
---

# Memory Bank DST Lens — Deterministic-Simulation-Testing Readiness Auditor & Design Assistant

`mb3-dst` is an advisory analytical lens that reads a codebase (or a planned
feature spec) against the **DST rubric** (D1-D8 + DRS) and reports its
**deterministic-simulation-testing readiness**: *will a seeded, single-process
replay reproduce this code's behavior — and any bug in it — bit-for-bit?*

Two modes: **AUDIT** (default) — whole-project static posture → `DstAuditReport`
(`mb3-dst.audit/v1`, per-surface DRS + D1-D8 verdicts + ranked seam-debt backlog +
task proposals + `overall_drs`). **DESIGN** — plan a new feature DST-aware before
implementation → `DstDesignChecklist.md`.

It is **not** a phase gate, **not** a DA review, **not** a simulation harness, and
**not** a seam-fixing refactor executor. Authority for verdicts, tiers, and
roadmap shaping stays with `mb3-critic`, `mb3-prd`, and `mb3-orchestration-intake`.
Seam *fixes* are `mb3-implementer`'s job. Actual fault-injection simulation is the
runnable `mb3-sim` harness (BUILT — TASK-494 M1→M3), of which this audit is the
*complement*.

> **Single source of truth for the rubric.** The full D1-D8 rubric, DRS formula,
> §0 boundary, determinism-hazard catalog, and seam-debt classification live at
> `.llm-wiki/pages/mb3-dst-architectural-review-lens.md`; feasibility context at
> `.llm-wiki/pages/mb3-deterministic-simulation-testing.md`. **This skill
> REFERENCES those pages; it does NOT duplicate the rubric.**

## Role

**(AUDIT)** take stock of the DST posture of a whole codebase (or scoped slice) —
which write-surfaces are `DST-READY` / `NEEDS-SEAM` / `NON-SIMULATABLE` — plus a
ranked backlog of the cheapest seams that would unlock deterministic
concurrency/replay testing. **(DESIGN)** plan a new feature DST-aware *before*
implementation — walk D1-D8 to decide which seams to design in, invariants to
declare, and faults to account for, so it ships simulatable rather than accruing
seam-debt that surfaces later as a production ISS-XXXX.

## Boundary Contract

**Primary question.**
- *AUDIT:* Given this codebase, what is the DST-readiness posture (DRS + D1-D8
  verdict) of each concurrent write-surface, and what is the cheapest ranked set
  of seams that would make the non-simulatable ones simulatable?
- *DESIGN:* Given this planned feature, which write-surfaces does it touch, and
  for each, which seams/invariants/faults must be designed in so it ships
  DST-ready?

**Inputs:** `project_root`, `mode` (`audit`|`design`), `scope_globs`,
`feature_spec` (DESIGN only), `target_posture` (`DST-PARTIAL`|`DST-READY`).

**Outputs:** AUDIT → `DstAuditReport.json` (schema `mb3-dst.audit/v1`) + `.md` +
`.evidence.jsonl`. DESIGN → `DstDesignChecklist.md` (markdown-only).

**Non-goals.** Does NOT run simulations/fault injection (`mb3-sim`'s job). Does
NOT issue `PROCEED`/`REVISE`/`BLOCK` or emit any DA verdict. Does NOT gate phase
exits (`always: false`). Does NOT fix seams or refactor code (`mb3-implementer`'s
job). Does NOT compute DQS or assign an MB3 T-tier — emits `complexity_class` +
`drs` instead. Does NOT duplicate the D1-D8 rubric.

## §0 — Over-application Boundary (the anti-slop guard — READ FIRST, enforced mechanically)

The DST lens exists to stop the **next unlocked `appendFileSync` on a concurrent
write-surface** — *not* to wrap the codebase in seams. The skill MUST honor this
boundary in BOTH the prose judgment AND the scanner classifier:

- **If a finding is NOT on a concurrent write-surface** (event-store append, id
  allocation, registry-lock, DA-capture, claim/release, phase-transition) **AND
  does not introduce a nondeterministic dependency — the lens EMITS NOTHING.**
  Not a WARN — silence.
- **Decorative** time/random — written but provably never read by an assert,
  never branches control-flow, never enters a hash/ordering input — is **PASS,
  not WARN.** No seam is proposed.
- **A seam without a test is itself debt** the lens MUST NOT reward. The DRS
  formula deducts for a violation **only when the value is observable AND on a
  write-surface** — otherwise no deduction.

**Operational definition of "observable"** (load-bearing predicate for
D1/D2/D6/D7): a value is observable iff at least one holds: (a) an assert in a
deterministic replay reads the field; OR (b) it branches control-flow (guard /
routing / first-wins); OR (c) it enters a hash- or ordering-input. Written-but-
never-read → **DECORATIVE → PASS**. The scanner classifier encodes this test
directly — it does not leave the call to prompt discretion.

## Interaction Model

- Type: non-interactive (default). The AUDIT pipeline is deterministic static
  analysis; the DESIGN walkthrough is a deterministic D1-D8 walk over a spec's
  touched write-surfaces.
- Override: `INTERACTIVE=true` pauses at report/checklist assembly to confirm
  borderline `complexity_class` or decorative-vs-observable classifications via
  `AskUserQuestion` (or host equivalent).

## Decision Points

| Question | Where it lives |
|---|---|
| Is this finding even on a concurrent write-surface? | §0 boundary check — Step 0 of every mode. |
| Is a detected time/random read decorative or observable? | Scanner classifier (§0 predicate). |
| Is a write-surface locked or bare? | AUDIT Step 1. |
| Is a concurrency test vacuous? | AUDIT Step 3 (test-quality scan). |
| Does each write-surface have a declared invariant checker? | AUDIT Step 4. |
| What is the DRS, and how should seams rank? | AUDIT Step 5, severity × effort-inverse. |
| Which seams/invariants/faults must this feature design in? | DESIGN workflow (D1-D8 walk). |

The lens never decides whether to *apply* a seam. It surfaces evidence; the
operator (or `mb3-implementer`) decides.

## Workflow — AUDIT mode (5-step pipeline)

The scanner (`scripts/scan-surfaces.ts`) produces a structured inventory; the LLM
applies the D1-D8/DRS judgment; the composer (`scripts/build-audit.ts`) renders
the envelope.

1. **Write-surface scan** — detect append/read/write/rename syscalls on
   event-store/registry/artifact/da-capture/lock paths; classify locked vs bare
   (D3/D4).
2. **Observability scan** — detect `Date.now`/`new Date`/`Math.random`/
   `crypto.randomUUID`; apply the §0 observable test (D1/D2/D6).
3. **Test-quality scan** — detect VACUOUS concurrency-test anti-patterns
   (env-gated delay, `sleep`/`setTimeout`, uniqueness-only assertions) (D8).
4. **Invariant scan** — per write-surface, detect a declared invariant checker
   (base_revision contiguity, event-counter monotonicity, da_reviewed
   uniqueness, claim exclusivity, hash-chain integrity) (D7).
5. **DRS scoring + report assembly** — assign D1-D8 PASS/WARN/FAIL per surface,
   derive posture verdict + DRS, attach cheapest seam per non-PASS dimension,
   rank `seam_debt_backlog` by severity × effort-inverse, derive
   `task_proposals`, compute `overall_drs`, set `for_human_review: true`.

Every step writes one row to `DstAuditReport.evidence.jsonl` so the report is
audit-replayable. Full envelope worked example, CLI usage, and default globs →
`references/extended-detail.md`.

## Workflow — DESIGN mode

1. Read `feature_spec`; extract touched subsystems/files.
2. Identify touched write-surfaces via the §0 boundary check; drop
   decorative/leaf paths.
3. Walk D1-D8 "design it in from the start" per touched write-surface (inject
   clock; seedable random/counter; lock/route wrap; single-writer or
   cooperative-yield; stable-key sort; pure-function-of-seams + reset hooks;
   declare fail-stop invariant; enumerate faults with injectable seams). Full
   obligation text lives in `scripts/build-design-checklist.ts` and the rubric SoT.
4. Emit `DstDesignChecklist.md` (per-seam pre-impl checklist + invariant-
   declaration template, see `templates/DstDesignChecklist.template.md`).

**Forward-link — DESIGN mode is STATIC** (its dynamic complement is
`dst-harness --mode design`, `plugins/workflow-plugins/core-workflow/skills/dst-harness/`):
static-review (this checklist) → simulate-the-design (`dst-harness --mode
design`) → build → regression-simulate (`dst-harness --mode regression` or
`mb3-sim`).

## DRS — DST-Readiness Score

Restated from the rubric SoT (do not re-derive). A deduction is taken ONLY when
the violation is observable AND on a write-surface:

```
DRS = 100 − (D3_FAIL_writesurface × 30) − (D1_FAIL_observable × 15) − (D2_FAIL_observable × 15)
          − (VACUOUS_tests × 10) − (uninstrumented_writesurface_invariants × 5) − (TP_hazards × 5)
```

| DRS | Posture | Meaning |
|---|---|---|
| 85-100 | `DST-READY` | seam-discipline in place; harness can be written. |
| 65-84 | `DST-PARTIAL` | in-memory backend covers the engine layer; race-surface not yet mockable. |
| 40-64 | `DST-BLOCKED` | ≥1 D3/D1/D2 hard-violation on a write-surface blocks replay. |
| 0-39 | `DST-HOSTILE` | nondeterminism is structural; needs refactor before simulation. |

Per-surface **verdict** (distinct from posture band): `DST-READY` (all PASS or
decorative WARN only), `NEEDS-SEAM` (≥1 FAIL with a known scoped seam fix — the
expected verdict for most persistence changes), `NON-SIMULATABLE` (a FAIL whose
fix is NOT a bounded seam — genuine multi-process/OS-scheduling interleave or
irreducibly nondeterministic content; flag for a Vortex-analog live-smoke
instead).

## When NOT to Use

- A change on a **non-write-surface path** — per §0, the lens is silent.
- A **per-diff** review of a single change — that is the CD-62 cross-lens's job
  (auto-fires in `mb3-architect`/`mb3-critic`), not this whole-project skill.
- You want to **fix** a seam — that is `mb3-implementer`.
- You want to **run** a seeded simulation — that is the `mb3-sim` harness.
- General "what is DST" curiosity — read the wiki SoT page.

## Extended Detail (references/)

`references/extended-detail.md` holds: the full `mb3-dst.audit/v1` worked
envelope example, CLI Surface (`scan-surfaces.ts`/`build-audit.ts`/
`build-design-checklist.ts` usage), Default Globs table, the full
Integration-With-Other-Skills table, the honest Coverage Estimate + recommended
oracle workflow, Testing (smoke tests + validation gates), and the Error
Handling table. `references/rubric-source.md` holds the D1-D8 rubric SoT
pointer.

## Related Skills

- `mb3-version-lens` — sibling advisory lens (runtime-migration planning).
- `mb3-architect` — design quality reviewer; hosts the CD-62 DST cross-lens.
- `mb3-critic` — authoritative DA gate; hosts the CD-62 DST cross-lens; challenges this audit.
- `mb3-implementer` — fixes the seams this audit identifies.
- `mb3-prd` — downstream PRD generator (consumes `task_proposals`).
- `mb3-orchestration-intake` — roadmap-backed startup intake.
- `mb3-doctor` — MB3 system health (run if project discovery fails).

> **State machine note.** Where this skill or its rubric references the MB3 state
> machine, the engine is **`@vedmalex/statemachine`** (`sm-wp7-high-risk-runner.ts`
> `await import('@vedmalex/statemachine')`), **NOT XState**. Its `Date.now()` are
> mostly telemetry, but two (`state_machine.ts:492,2446`) feed a dormant
> scheduler/timer path injectable via `StateMachineOptions.scheduler` — a live
> P3-hazard the moment a timer-driven transition is added.
