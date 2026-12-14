# mb3-dst — Extended Detail

Detail moved out of `SKILL.md` (TASK-550 UR-004 slimming pass). Zero content lost — this
file plus `SKILL.md` plus `references/rubric-source.md` together hold everything the
pre-split monolith held. Read on demand.

## Output Envelope — `mb3-dst.audit/v1` (AUDIT mode, full worked example)

Defined as an inline TypeScript interface (`interface DstAuditReport`) in
`scripts/build-audit.ts` with a literal `schema` discriminator. There is **no
standalone JSON-schema file and no runtime validator** — advisory lenses do not
gate, so they skip the schema-file + validator machinery (unlike the
`mb3-critic.review/v2` DA-gate envelope, which *does* gate and *does* have a
schema file + hook validator).

```json
{
  "schema": "mb3-dst.audit/v1",
  "task_id": "TASK-XXX",
  "project_root": "/abs/path",
  "mode": "audit",
  "target_posture": "DST-PARTIAL",
  "summary": {
    "write_surfaces_scanned": 14,
    "non_simulatable": 3,
    "needs_seam": 8,
    "dst_ready": 3,
    "overall_drs": 58
  },
  "surfaces": [
    {
      "id": "SURF-backend-filesystem-append",
      "subsystem": "event-store",
      "path": "mcp-server/engine/base/backend-filesystem.ts:203",
      "verdict": "NON-SIMULATABLE",
      "drs": 40,
      "dimensions": {
        "D1": "PASS", "D2": "PASS", "D3": "FAIL", "D4": "FAIL",
        "D5": "PASS", "D6": "PASS", "D7": "WARN", "D8": "FAIL"
      },
      "findings": [
        { "dimension": "D3", "severity": "CRITICAL",
          "description": "Bare appendFileSync on per-artifact write-surface; bypasses engine.backends, not wrapped in acquireRegistryLockSync (contrast jsonl.ts:91 locked). ISS-2559 hole.",
          "cheapest_seam": "Route through engine.backends OR wrap in acquireRegistryLockSync(backingPath) as jsonl.ts does." }
      ]
    }
  ],
  "seam_debt_backlog": [
    { "title": "Lock/route per-artifact append (backend-filesystem.ts) — close ISS-2559",
      "surface_ids": ["SURF-backend-filesystem-append"], "effort": "low", "impact": "high",
      "complexity_class": "MULTI_FILE" }
  ],
  "task_proposals": [
    { "title": "Add cross-process lock wrap to per-artifact append + deterministic interleave test",
      "scope_globs": ["mcp-server/engine/base/backend-filesystem.ts"],
      "covers_surface_ids": ["SURF-backend-filesystem-append"],
      "complexity_class": "MULTI_FILE", "depends_on_task_proposals": [] }
  ],
  "for_human_review": true,
  "open_questions": [],
  "provenance": [
    { "source": ".llm-wiki/pages/mb3-dst-architectural-review-lens.md", "findings_sha256": "..." }
  ]
}
```

**Notable boundary disciplines (the envelope MUST enforce these).**
- Emits **`complexity_class`** on `seam_debt_backlog[]` and `task_proposals[]` —
  NOT an MB3 `tier`. T-tier is assigned downstream by the operator / `mb3-prd` /
  `mb3-orchestration-intake`.
- Emits a per-surface **`drs`** and an **`overall_drs`** — NOT a DA verdict. There
  is **NO** top-level `verdict` / `PROCEED` / `REVISE` / `BLOCK` field anywhere in
  the envelope. (Per-surface `verdict` is the DST posture label `DST-READY` /
  `NEEDS-SEAM` / `NON-SIMULATABLE`, never a DA verdict.)
- `for_human_review: true` is baked in to remind downstream agents this is a
  planning aid, not an orchestration packet.
- Finding `severity` uses the project-standard scale (`CRITICAL` / `HIGH` /
  `MEDIUM` / `LOW`) so the operator can map it onto the S3 matrix *manually* —
  the lens itself never derives a verdict from severity.

## CLI Surface

### `scripts/scan-surfaces.ts` (AUDIT — the static scanner)

```
bun scripts/scan-surfaces.ts \
    --project-root <abs-path> \
    [--scope-globs '["mcp-server/**/*.ts"]'] \
    --output <path-to-dst-findings.json>
```
Runs the 4 detector passes (write-surface, observability, test-quality,
invariant). Emits `dst-findings.json` — the structured inventory the DRS judgment
consumes. The §0 decorative-vs-observable classifier is encoded IN the scanner.

### `scripts/build-audit.ts` (AUDIT — the report composer)

```
bun scripts/build-audit.ts \
    --findings <path-to-dst-findings.json> \
    --project-root <abs-path> \
    [--target-posture DST-PARTIAL] \
    --task-id <TASK-XXX> \
    --output <path-to-DstAuditReport.json>
```
Composes `DstAuditReport.json` (schema `mb3-dst.audit/v1`) + `.md` from the
findings + the LLM-applied D1-D8/DRS judgment. Ranks the backlog by
severity × effort-inverse.

### `scripts/build-design-checklist.ts` (DESIGN — the checklist composer)

```
bun scripts/build-design-checklist.ts \
    --feature-spec <path> \
    --project-root <abs-path> \
    [--scope-globs '["..."]'] \
    [--target-posture DST-READY] \
    --output <path-to-DstDesignChecklist.md>
```
Reads the spec, identifies touched write-surfaces, walks D1-D8, and emits the
markdown checklist from `templates/DstDesignChecklist.template.md`.

All scripts exit with non-zero status on any error (see Error Handling below).
Audit-trail emission is best-effort: an unwritable evidence path will not fail
the primary operation; the main exit codes remain authoritative.

## Default Globs

The scanner reads source under `project_root`, honoring `scope_globs`. Sensible
defaults focus the scan on persistence-bearing TypeScript:

| Default `scope_globs` | Default `exclude_globs` |
|---|---|
| `**/*.ts` | `**/*.d.ts` |

The walker hard-skips (always): `.git`, `node_modules`, `dist`, `build`, `.next`,
`.nuxt`, `.cache`, `coverage`. Scoping to `.ts` keeps the scan fast and on-target.

`*.test.ts` files are NOT in `DEFAULT_EXCLUDE`. Instead, the file walker routes
them into a separate `testFiles` list via the `isTest` filename check — this
happens BEFORE the exclude-glob filter, so test files bypass `DEFAULT_EXCLUDE`
entirely and land directly in the D8 (test-quality) pass. `DEFAULT_EXCLUDE` is
`['**/*.d.ts']` only, matching the code exactly. This keeps the D8 vacuous-test
detector working without any special glob override.

**The test-quality pass (D8) is the one pass that DOES read `*.test.ts`** — that is
where vacuous concurrency tests live.

## Integration With Other Skills

| Skill | Direction | Contract |
|---|---|---|
| CD-62 cross-lens (in `mb3-architect` / `mb3-critic`) | orthogonal sibling | The CD-62 DST-Readiness cross-lens is **per-diff, auto-firing** inside `mb3-architect`/`mb3-critic` when an event-store write-path is in the diff (mirrors the ZTB/CD-60 pattern). `mb3-dst` is **whole-project AUDIT + design-time DESIGN** — it is NOT per-diff and does NOT auto-fire. They compose without overlap: cross-lens guards each diff; this skill takes stock of the whole tree and helps design new features. Both reference the same rubric SoT. |
| `mb3-critic` | this lens → critic | Operator may invoke `mb3-critic` against a `DstAuditReport` to challenge surface classifications or under-estimated seam-debt. **The lens never auto-emits DA verdicts** (CD-39 — only main session spawns mb3-critic). |
| `mb3-prd` | this lens → PRD | Operator manually copies `task_proposals[].title` and surrounding notes into the PRD's User Stories. No schema-level coupling. |
| `mb3-orchestration-intake` | this lens → intake | Operator manually constructs an orchestration packet from `task_proposals[]`. `for_human_review: true` is the explicit signal that direct piping is unsafe; the packet additionally requires `priority`, `assigned_agent`, dependency order, roadmap binding, and gate-policy lens refs the report does NOT supply. |
| `mb3-implementer` | this lens → implementer | `mb3-dst` identifies seam-debt; `mb3-implementer` *fixes* the seams. The lens never edits code. |
| `mb3-sim` | complement | The runnable fault-injection harness (now BUILT — TASK-494 M1→M3) is the *oracle* this audit is complementary to. The audit is a static-posture inventory, NOT a simulation; `mb3-sim` RUNS the seeded N-actor simulation, built on the seam-discipline this audit establishes. Audit a surface here → `mb3-sim` proves a fix on it. |
| `mb3-version-lens` | sibling | Both are advisory lenses with the same envelope-convention; `mb3-version-lens` plans runtime migrations, `mb3-dst` audits/designs determinism. They coexist without overlap. |
| `skill-validator` / `skill-critic` / `skill-enhancer` | IMPLEMENT-gate dependencies | Run on this skill's own SKILL.md before each release. |

## Coverage Estimate (Honest)

The AUDIT is a **static-posture inventory**, NOT a simulation. It tells you
*which write-surfaces would be deterministically simulatable today and which carry
seam-debt* — it does **not** prove a bug reproduces. Real fault-injection (the
`mb3-sim` harness, now BUILT) is the *oracle*; this audit is its *complement*,
exactly as a static type-inventory is complementary to a compiler.

From the rubric retrospective: the lens's **highest-yield dimension is D7
(invariant declarability)** — every caught bug in the validation set had a
statable invariant that was either unchecked or checked vacuously. But honestly,
only the structural D3/D4 syscall-bypass catches (ISS-2559, ISS-2553-pre-fix) are
auto-detectable; reviewer-dependent catches (ISS-2556) and out-of-in-process-scope
classes (ISS-2552 warn-mode parity, TASK-493 shape-split) are NOT reliably caught
by a static audit. The audit is **necessary but not sufficient** — pair it with
the CD-62 cross-lens on diffs and the `mb3-sim` harness (now BUILT — TASK-494 M1→M3) as oracle.

### Recommended workflow with the harness/cross-lens as oracle

Run the AUDIT → read the report (find `NON-SIMULATABLE` surfaces + the highest
severity × effort-inverse seams) → fix the cheapest seams (delegate to
`mb3-implementer`), pairing each with a **deterministic** interleave/replay test
(NOT a probabilistic `sleep`-gated one — the VACUOUS anti-pattern D8 flags) →
re-audit to confirm DRS climbed. The **CD-62 cross-lens** then guards each future
diff against regression; the **`mb3-sim`** harness (now BUILT) is the runtime
oracle — run it to PROVE the fix under a seeded N-actor simulation.

## Testing

The skill ships with:
- Three dependency-free Bun TypeScript scripts (`scan-surfaces.ts`,
  `build-audit.ts`, `build-design-checklist.ts`) — only `node:fs` / `node:path` /
  `node:crypto`.
- A `DstDesignChecklist.template.md` for DESIGN mode.
- The rubric SoT pointer in `references/rubric-source.md` (NOT a copy of the
  rubric).

### Smoke tests (operator-runnable)

```bash
# 1. AUDIT end-to-end: scan → build the envelope + markdown.
bun scripts/scan-surfaces.ts --project-root <ABS> \
  --scope-globs '["**/mcp-server/engine/base/*.ts"]' --output /tmp/dst-findings.json
#    Expect exit 0; stdout "scanned N files; M write-surfaces found".
bun scripts/build-audit.ts --findings /tmp/dst-findings.json --project-root <ABS> \
  --task-id TASK-XXX --output /tmp/DstAuditReport.json
#    Expect exit 0; .json has schema "mb3-dst.audit/v1" + for_human_review:true;
#    DstAuditReport.md renders alongside.

# 2. Scanner fails loudly when scope excludes everything.
bun scripts/scan-surfaces.ts --project-root /tmp \
  --scope-globs '["__never-match__"]' --output /tmp/x.json
#    Expect exit 4, stderr "no files matched scope/exclude filters".

# 3. DESIGN mode emits a checklist from a spec.
bun scripts/build-design-checklist.ts --feature-spec <SPEC> --project-root <ABS> \
  --output /tmp/DstDesignChecklist.md
#    Expect exit 0; one section per touched write-surface.
```

### Validation gates this skill must pass

1. `bun run check-symlinks` (from `plugins/`) → the 2-hop symlink + single-copy
   invariant verifies.
2. `bun run knip:plugin-validate` → SKILL.md frontmatter (name + description ≥30
   chars, ≤500 LOC) validates for the manifest `skills[].path`.
3. `bun run knip:plugin-orphans` → no ghost manifest entry, no orphan dir.
4. `mb3-critic` DA review at IMPLEMENT exit → `PROCEED` with zero
   CRITICAL/HIGH/MEDIUM findings (CD-40 S3 matrix). LOW findings are advisory
   carry-forward.

## Error Handling

| Condition | Behavior | Exit code |
|---|---|---|
| Required args missing | Fail loud with usage | 2 |
| `project_root` not a directory | Fail loud with path | 2 |
| `feature_spec` missing (DESIGN) | Fail loud with path | 3 |
| All files excluded by glob filters | Fail loud (empty scan is meaningless) | 4 |
| Findings file unreadable (build-audit) | Fail loud with path | 3 |
| Any other unexpected I/O error | Fail loud with path + cause | 6 |

The lens never silently degrades — silent fallbacks would invalidate the audit
trail operators rely on.

## Verbatim detail restored from pre-split monolith (TASK-550 zero-loss)

> These blocks were present in the pre-split `SKILL.md` monolith and are preserved here
> verbatim so `plugins/scripts/zero-loss-check.ts` proves zero content loss for this split.
> They are detail-tier (reference) content, loaded on demand — not the always-on body.

It runs in **two modes**:

- **AUDIT** (default) — *"given this codebase, what is the DST-readiness posture
  of each write-surface?"* → produces a **`DstAuditReport`** (`mb3-dst.audit/v1`):
  per-surface DRS, D1-D8 verdicts, a ranked `seam_debt_backlog`, `task_proposals`,
  and an `overall_drs`.

- **DESIGN** — *"given this planned feature/spec, which seams must be designed in,
  which invariants declared, which faults accounted for?"* → produces a
  **`DstDesignChecklist.md`** (per-seam pre-implementation checklist + an
  invariant-declaration template).

It is **not** a phase gate, **not** a DA review, **not** a simulation harness, and
**not** a seam-fixing refactor executor. It surfaces *which write-surfaces are
deterministically simulatable today and which carry seam-debt*, classified by the
8 DST dimensions. Authority for verdicts, tiers, and roadmap shaping stays with
`mb3-critic`, `mb3-prd`, and `mb3-orchestration-intake`. Seam *fixes* are
`mb3-implementer`'s job. Actual fault-injection simulation is the runnable
`mb3-sim` harness (now BUILT — TASK-494 M1→M3), of which this audit is the
*complement*.

> **Single source of truth for the rubric.** The full D1-D8 rubric, DRS formula,
> §0 boundary, determinism-hazard catalog, and seam-debt classification live at
> `.llm-wiki/pages/mb3-dst-architectural-review-lens.md`; feasibility context
> (TigerBeetle P1-P7, fault model, seam inventory) at
> `.llm-wiki/pages/mb3-deterministic-simulation-testing.md`. **This skill
> REFERENCES those pages; it does NOT duplicate the rubric.** Only the scoring
> summary + DRS formula the skill applies are restated below.

Use `mb3-dst` to either **(AUDIT)** take stock of the DST posture of a whole
codebase (or scoped slice) — which write-surfaces are `DST-READY` / `NEEDS-SEAM` /
`NON-SIMULATABLE` — plus a ranked backlog of the cheapest seams that would unlock
deterministic concurrency/replay testing; or **(DESIGN)** plan a new feature
DST-aware *before* implementation — walking D1-D8 to decide which seams to design
in, invariants to declare, and faults to account for, so it ships simulatable
rather than accruing seam-debt that surfaces later as a production ISS-XXXX.

This skill is the **review/planning rib** of DST. The **execution rib** (the
runnable seeded fault-injection harness `mb3-sim`) is now BUILT (TASK-494 M1→M3);
the harness builds on the seam-discipline this audit establishes.

- *AUDIT:* *Given this codebase, what is the DST-readiness posture (DRS + D1-D8
  verdict) of each concurrent write-surface, and what is the cheapest ranked set
  of seams that would make the non-simulatable ones simulatable?*

- *DESIGN:* *Given this planned feature, which write-surfaces does it touch, and
  for each, which seams must be designed in, which invariants declared, and which
  faults accounted for, so it ships DST-ready?*

**Inputs.**

- `project_root` — absolute path to the project being analyzed.

- `mode` — `audit` (default) or `design`.

- `scope_globs` (optional) — restrict the scan to a subtree (AUDIT) or the
  spec's touched files (DESIGN).

- `feature_spec` (DESIGN only) — path to a tech_spec / plan / creative artifact
  describing the planned feature.

- `target_posture` (optional) — `DST-PARTIAL` or `DST-READY`; the posture the
  operator is aiming the codebase/feature toward (tunes the backlog ranking and
  the checklist's required-seam set).

**Outputs.**

- *AUDIT:* `DstAuditReport.json` (schema `mb3-dst.audit/v1`) + `.md` rendering +
  `DstAuditReport.evidence.jsonl` (per-step audit trail).

- *DESIGN:* `DstDesignChecklist.md` (markdown-only; no JSON envelope, mirroring
  version-lens's `MigrationBrief.md` companion).

**Non-goals (the boundary the skill MUST honor).**

- Does NOT run simulations / fault injection — that is the `mb3-sim` harness (now
  BUILT). This skill is a *static-posture* inventory + design assistant.

- Does NOT issue `PROCEED` / `REVISE` / `BLOCK`, and does NOT emit any DA verdict.

- Does NOT gate phase exits; `always: false` — it never auto-fires on diffs (the
  CD-62 cross-lens does that, orthogonally — see Integration).

- Does NOT fix seams or refactor code — that is `mb3-implementer`'s job.

- Does NOT compute DQS and does NOT assign an MB3 T-tier; emits its own
  `complexity_class` (`STANDALONE` / `MULTI_FILE` / `CROSS_SUBSYSTEM` /
  `ARCHITECTURAL`) and a **DRS** score instead.

- Does NOT duplicate the D1-D8 rubric — references the wiki SoT page.

The DST lens exists to stop the **next unlocked `appendFileSync` on a concurrent
write-surface** — *not* to wrap the codebase in seams. A lens that demands
"injectable clocks for every `new Date()`" becomes the very AI-slop generator it
is meant to catch. The skill MUST honor this boundary in BOTH the prose judgment
AND the scanner classifier:

- **Decorative** time/random — *written but provably never read by an assert,
  never branches control-flow, never enters a hash/ordering input* — is **PASS,
  not WARN.** No seam is proposed. `now()` in a log string is not a finding.

- **A seam without a test is itself debt** that the lens MUST NOT reward. A seam
  is worth adding only where a deterministic concurrency/replay test will
  actually be written. The DRS formula deducts for a violation **only when the
  value is observable AND on a write-surface** — otherwise no deduction.

- One line to remember: *"If the change is not on a concurrent write-surface and
  adds no nondeterministic dependency — the DST lens is silent."*

**Operational definition of "observable" (the load-bearing predicate for
D1/D2/D6/D7 — without it, inter-rater divergence):** a value is **"observable in
persistent state"** iff at least one holds: (a) an assert in a deterministic
replay reads the field; OR (b) it branches control-flow (guard / routing /
first-wins); OR (c) it enters a hash- or ordering-input. A value that is
**written but provably never read by an assert, branch, or hash/sort input is
DECORATIVE → PASS.** The scanner classifier encodes this test directly — it does
not leave the decorative-vs-observable call to prompt discretion. **This is what
stops the skill from becoming slop-generating.**

- Type: non-interactive (default).

- Why this type: the AUDIT pipeline is deterministic static analysis (five
  mechanical detector passes) and the DESIGN walkthrough is a deterministic D1-D8
  walk over a spec's touched write-surfaces — the lens never makes a runtime
  choice the operator must second-guess; downstream decisions (which task / packet
  to build) are explicitly the operator's.

- Override: pass `INTERACTIVE=true` to pause at report-assembly (AUDIT) or
  checklist-assembly (DESIGN) and confirm borderline `complexity_class` or
  borderline decorative-vs-observable classifications before emitting.

- In non-interactive mode: AUDIT — scan surfaces → run the five detector passes →
  the LLM applies the DRS judgment per surface over the scanner's structured
  inventory → assemble `DstAuditReport.json` + `.md` → exit. DESIGN — read
  `feature_spec` → identify touched write-surfaces → walk D1-D8 "design it in from
  the start" → emit `DstDesignChecklist.md` → exit.

- In interactive mode: after the per-surface inventory is known and before
  report/checklist assembly, the lens uses `AskUserQuestion` (or the host-side
  equivalent) to confirm any borderline `complexity_class` or
  decorative-vs-observable classification before emitting.

| Question | Where it lives in the lens |
|---|---|
| Is this finding even on a concurrent write-surface? | §0 boundary check — Step 0 of every mode. If not, the lens is silent. |
| Is a detected time/random read decorative or observable? | Scanner classifier (the §0 observable predicate), per finding. |
| Is a write-surface locked or bare? | AUDIT Step 1 — `acquireRegistryLockSync` wrap classification. |
| Is a concurrency test vacuous? | AUDIT Step 3 (test-quality scan). |
| Does each write-surface have a declared invariant checker? | AUDIT Step 4 (invariant scan). |
| What is the DRS, and how should seams rank? | AUDIT Step 5, ranked severity × effort-inverse. |
| Which seams/invariants/faults must this feature design in? | DESIGN workflow (D1-D8 walk). |

The AUDIT pipeline is mechanical static analysis over the code tree. The scanner
(`scripts/scan-surfaces.ts`) produces a structured inventory; the LLM applies the
D1-D8 / DRS judgment over that inventory; the report composer
(`scripts/build-audit.ts`) renders the envelope.

1. **Write-surface scan.** Detect `appendFileSync` / `readFileSync` /
   `writeFileSync` / `renameSync` on event-store / registry / artifact /
   da-capture / lock paths. Classify each surface **locked vs bare** by whether
   it is wrapped in `acquireRegistryLockSync` (cf. the calibrated MB3 asymmetry:
   `jsonl.ts` is locked; `backend-filesystem.ts` per-artifact append is bare —
   the ISS-2559 hole). Maps to **D3 / D4**.

2. **Observability scan.** Detect `Date.now` / `new Date` / `Math.random` /
   `crypto.randomUUID`, then apply the **§0 observable test** to each hit:
   *asserted-by-replay OR branches-control-flow OR hash/ordering-input* → else
   **decorative = PASS** (no finding emitted). Maps to **D1 / D2 / D6**.

3. **Test-quality scan.** Detect VACUOUS concurrency-test anti-patterns:
   `MB3_TEST_*_DELAY` env-gated timing, `sleep` / `setTimeout` in concurrency
   tests, `Set(x).size === N` uniqueness assertions without interleave proof.
   Maps to **D8** (probabilistic-only fault test).

4. **Invariant scan.** Per write-surface, detect whether a declared invariant
   checker exists: `base_revision` contiguity (INV-2), event-counter monotonicity
   (INV-9), `da_reviewed` uniqueness per gate-step (INV-4), claim exclusivity
   (INV-5), hash-chain integrity (INV-3). A write-surface with no declared
   invariant is uninstrumented debt. Maps to **D7**.

5. **DRS scoring + report assembly.** For each surface, the LLM assigns D1-D8
   PASS/WARN/FAIL from the inventory, derives the surface verdict
   (`DST-READY` / `NEEDS-SEAM` / `NON-SIMULATABLE`) and a per-surface DRS from the
   formula below, attaches a "cheapest seam" to each non-PASS dimension, then
   ranks the `seam_debt_backlog` by **severity × effort-inverse**, derives
   `task_proposals`, computes `overall_drs`, and sets `for_human_review: true`.

Every step writes one row to `DstAuditReport.evidence.jsonl`
(`{step, started_at, finished_at, inputs_sha256, outputs_sha256, exit_status}`)
so the report is audit-replayable.

1. **Read the spec.** Parse `feature_spec`; extract the set of subsystems and
   files the feature will write to or mutate.

2. **Identify touched write-surfaces.** For each, run the §0 boundary check: is
   this a concurrent write-surface (event-store / id / registry-lock / DA-capture
   / claim-release / phase-transition)? Decorative/leaf paths are dropped — the
   checklist is silent on them.

3. **Walk D1-D8 "design it in from the start."** For each touched write-surface,
   walk each dimension and decide the *pre-implementation* obligation (D1 inject
   `now()`; D2 seedable random/seeded-counter; D3 `engine.backends` or
   `acquireRegistryLockSync` wrap; D4 single-writer/daemon or injectable
   cooperative-yield lock; D5 `.sort()` by unique stable key; D6
   pure-function-of-(clock,prng,store,op-stream) + reset hooks + pinned env-vars;
   D7 declare the one-line invariant checker, fail-stop not silent-skip; D8
   enumerate breaking faults + give each an injectable seam). The full obligation
   text per dimension lives in `scripts/build-design-checklist.ts` and the rubric
   SoT — do not re-derive it here.

4. **Emit `DstDesignChecklist.md`** — per-seam pre-impl checklist + an
   invariant-declaration template (see `templates/DstDesignChecklist.template.md`).

**Forward-link — DESIGN mode is STATIC (its dynamic complement is `dst-harness --mode design`).**
This DESIGN workflow only *plans* seams/invariants/faults from a spec — it runs no code and produces
a checklist, never a trace. To actually exercise a candidate design before building it — running the
planned op_surface as a seeded op-stream over injected clock/rng/lock/storage seams, so a broken
invariant fails stop with a `SEED=n` replay witness *before* a line of production code exists — use the
`dst-harness` skill (`plugins/workflow-plugins/core-workflow/skills/dst-harness/`) in `--mode design`.
The two compose as one pipeline: static-review (this checklist) → simulate-the-design (`dst-harness
--mode design`) → build → regression-simulate (`dst-harness --mode regression`, or `mb3-sim` for the
MB3 target itself).

## Output Envelope — `mb3-dst.audit/v1` (AUDIT mode)

## DRS — DST-Readiness Score (the formula the skill applies)

Restated from the rubric SoT (do not re-derive — reference the page for the full
rationale). **A deduction is taken ONLY when the violation is observable AND on a
write-surface** (decorative/leaf time/random does not deduct — per §0):

Per-surface **verdict** (distinct from posture band):

- `DST-READY` — all dimensions PASS, or only decorative WARNs.

- `NEEDS-SEAM` — ≥1 FAIL on a write-surface whose fix is a known scoped seam
  (inject clock / thread PRNG / route through `engine.backends` / cooperative
  lock-stub / `.sort()` / reset-hook). The expected verdict for most persistence
  changes today.

- `NON-SIMULATABLE` — a FAIL whose fix is NOT a bounded seam: correctness depends
  on genuine multi-process / OS-scheduling interleave (`proper-lockfile`
  stale-reclaim, ENOENT-on-realpath windows) or on irreducibly nondeterministic
  *content*. In-process DST is the wrong tool — flag for a Vortex-analog (4-vector
  live-smoke + real `bin/mb3` + real daemon).

All scripts exit with non-zero status on any error (exit codes below). Audit-trail
emission is best-effort: an unwritable evidence path will not fail the primary
operation; the main exit codes remain authoritative.

- A change on a **non-write-surface path** (decorative ts/id, leaf config read) —
  per §0, the lens is silent; running it adds nothing.

- You want to **run** a seeded simulation / fault injection — that is the
  `mb3-sim` harness (now BUILT — the runnable complement to this lens).

- General "what is DST" curiosity — read the wiki SoT page; the lens is for
  *auditing a concrete codebase* or *designing a concrete feature*.
