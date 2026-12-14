# mb3-dst — Maintainer Notes

> **Operators consume `SKILL.md`.** This README is for skill *maintainers*: the
> detector-extension procedure, the §0 anti-slop discipline, the rubric-drift
> policy, and the v2 backlog. If you are using the lens, read `SKILL.md`.

`mb3-dst` is an advisory **Deterministic-Simulation-Testing (DST) readiness** lens
with two modes — whole-project **AUDIT** and design-time **DESIGN**. It is modeled
1:1 on `mb3-version-lens` (same file layout, same inline-envelope convention, same
2-hop symlink registration, same advisory-lens `skill.json` shape).

## What this skill is NOT (the orthogonality that must never blur)

| Thing | What it is | NOT this skill |
|---|---|---|
| **`mb3-dst`** (this) | whole-project AUDIT + design-time DESIGN; reads code against the rubric | — |
| **CD-62 cross-lens** | per-diff, auto-firing inside `mb3-architect`/`mb3-critic` | NOT a whole-project audit |
| **`mb3-sim`** | runnable seeded fault-injection harness (now BUILT — TASK-494 M1→M3) | this skill runs NO simulation |
| **`mb3-implementer`** | fixes the seams | this skill never edits code |

If a future change makes `mb3-dst` auto-fire on diffs, or run a simulation, or
emit a DA verdict / MB3 T-tier, or fix a seam — that change has broken the
boundary and must be reverted. The lens emits **`complexity_class` + DRS only**.

## File layout

```
mb3-dst/
├── SKILL.md                                  # operator-facing contract (≤500 LOC)
├── skill.json                                # advisory-lens sidecar metadata
├── README.md                                 # this file (maintainer notes)
├── references/
│   └── rubric-source.md                      # POINTER to the rubric SoT (NOT a copy)
├── scripts/
│   ├── scan-surfaces.ts                       # AUDIT static scanner (4 detector passes)
│   ├── build-audit.ts                         # AUDIT report composer (mb3-dst.audit/v1)
│   └── build-design-checklist.ts              # DESIGN-mode checklist composer
└── templates/
    └── DstDesignChecklist.template.md         # canonical DESIGN output shape
```

There is **no `catalogs/`** directory: unlike `mb3-version-lens` (whose data is
per-version catalog packs), `mb3-dst`'s "data" is the static D1-D8 rubric, which
lives as a single wiki page. The skill encodes only the *mechanical detectors* and
points every judgment call back to the rubric.

## The rubric is a single source of truth — do NOT duplicate it

The full D1-D8 rubric, the DRS formula, the §0 boundary, the determinism-hazard
catalog, and the bug retrospective live at:

`/Users/vedmalex/work/agent-skills/.llm-wiki/pages/mb3-dst-architectural-review-lens.md`

Feasibility context (TigerBeetle P1-P7, fault model, seam inventory) is at:

`/Users/vedmalex/work/agent-skills/.llm-wiki/pages/mb3-deterministic-simulation-testing.md`

**Rubric-drift policy.** If the rubric changes (new dimension, changed DRS weight,
changed §0 boundary), update the wiki page FIRST, then reconcile:
1. `scripts/scan-surfaces.ts` detector configuration (the mechanical markers).
2. `scripts/build-audit.ts` DRS formula constants + verdict thresholds.
3. The DRS-formula restatement in `SKILL.md` (§ "DRS — DST-Readiness Score").
4. The D1-D8 obligations in `scripts/build-design-checklist.ts`.
The wiki page is the owner; the skill follows. Never let the skill's restatement
become a second source of truth.

## The §0 anti-slop discipline (the load-bearing maintainer rule)

The single most important property of this lens is that it does **NOT** become an
AI-slop generator. The §0 boundary is enforced **mechanically in the scanner**, not
left to prompt discretion:

- `classifyObservability()` in `scan-surfaces.ts` applies the observable predicate
  (asserted-by-replay OR branches-control-flow OR hash/ordering-input). A
  time/random hit that fails the predicate is classified `decorative` and is
  **dropped from the DRS deduction** in `build-audit.ts`.
- `classifyWriteSurface()` returns `null` for any syscall NOT on a concurrent
  write-surface — so a leaf/config `readFileSync` produces no finding.
- The test-quality pass only flags vacuous patterns in files that *look like*
  concurrency tests (`isConcurrencyTest` gate) — a `setTimeout` in a UI test is not
  a DST finding.

**When extending a detector, you MUST preserve these gates.** A new marker that
fires on a non-write-surface path, or a DRS deduction for a decorative value, is a
regression — it turns the lens into the slop it exists to catch. The litmus test:
*"would this finding survive the §0 one-liner — is the change on a concurrent
write-surface AND does it add a nondeterministic dependency?"* If no, the lens must
be silent.

## Extending the detectors

To add a new write-surface marker, a new observability source, or a new vacuous
pattern, edit the corresponding config block in `scripts/scan-surfaces.ts`:
- `SURFACE_MARKERS` — new concurrent write-surface path/identifier fragments.
- `OBSERVABILITY_SOURCES` — new nondeterministic source (e.g. a new entropy API).
- `OBSERVABLE_PREDICATES` / `DECORATIVE_MARKERS` — refine the §0 classifier.
- `VACUOUS_PATTERNS` — new probabilistic-test anti-patterns.
- `INVARIANT_CHECKERS` — new declared-invariant checker name patterns.

After any detector edit, re-run the smoke tests in `SKILL.md` § Testing and
confirm: (a) a known bare-append surface still flags D3/D4 FAIL; (b) a known
decorative `now()` in a log string still classifies `decorative` (no finding).

## Envelope convention (inline, no schema file)

The `mb3-dst.audit/v1` envelope is defined as an inline TS interface
(`interface DstAuditReport`) in `build-audit.ts` with a literal `schema`
discriminator. "Validation" is (a) the TS compile-time type and (b) the composer
building the object by literal assignment so the shape is correct by construction.
`skill.json` carries the schema NAME as a string (`envelope_schema`), declaration
only — NOT a `$ref` to a file.

**Do NOT create a JSON-schema file and do NOT wire a runtime validator.** That
machinery is reserved for GATING envelopes (`mb3-critic.review/v2` has a schema
file + hook validator because it clears DA gates). An advisory lens that does not
gate must not imply gating authority by shipping a validator.

## v2 backlog

- **Fixture-based e2e test.** A `__tests__/fixtures/` mini-project with one known
  bare-append surface + one known decorative `now()`, asserting the AUDIT report
  flags the former and PASSes the latter. (Listed in `SKILL.md` § Testing as
  backlog, mirroring version-lens.)
- **AST-aware observability classifier.** The current line-window heuristic for
  `classifyObservability()` can mis-classify across multi-line expressions; a real
  TS-AST data-flow check would tighten the observable predicate.
- **Cross-surface invariant linking.** Today D7 is per-file; some invariants span
  files (e.g. `da_reviewed` uniqueness touches both `da-persistence.ts` and the
  registry). v2 could link them.
- **`mb3-sim` handoff.** The harness now EXISTS (TASK-494 M1→M3). The AUDIT report's
  `seam_debt_backlog` + the DESIGN checklist's fault-enumeration are the natural
  fault-injection input for an `mb3-sim` run; a v2 could wire the report's surfaces
  directly into `mb3-sim`'s declared FAULTS/INVARIANTS. The skills stay orthogonal:
  `mb3-dst` AUDITS readiness, `mb3-sim` RUNS the sim.
