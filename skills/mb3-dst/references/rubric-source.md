# mb3-dst Rubric — Single Source of Truth (pointer, NOT a copy)

The full DST rubric — the **D1-D8 dimensions**, the **DRS formula**, the **§0
over-application boundary**, the **determinism-hazard catalog** (proper-lockfile,
`@vedmalex/statemachine` (NOT XState), Date/random/crypto, Bun async, fs O_APPEND),
the **seam-debt classification**, and the **bug retrospective** — is maintained as a
single authoritative wiki page. **This skill REFERENCES it; it does NOT duplicate it.**

## Canonical rubric (read this for any judgment call)

`/Users/vedmalex/work/agent-skills/.llm-wiki/pages/mb3-dst-architectural-review-lens.md`

Sections you will need:
- **§0** — over-application boundary (decorative = PASS; seam-without-test = debt
  not reward). The anti-slop guard. Read FIRST.
- **§2** — the D1-D8 scorecard with PASS/WARN/FAIL criteria per dimension and the
  per-surface verdict table (`DST-READY` / `NEEDS-SEAM` / `NON-SIMULATABLE`).
- **§3** — the third-party / language determinism-hazard catalog.
- **§4** — the bug retrospective (which dimension would have flagged ISS-2559,
  ISS-2553, ISS-2556; and the honest limits — what the lens would NOT catch).
- **§6b** — the DRS formula (restated in this skill's SKILL.md, derived here).

## Feasibility / underlying research (read for fault-model + seam-inventory)

`/Users/vedmalex/work/agent-skills/.llm-wiki/pages/mb3-deterministic-simulation-testing.md`

- §2.4 — TigerBeetle preconditions P1-P7 (D1→P3, D2→P2, D3→P4, D4→P1, D5→P6,
  D6→P2+P3+P6, D7→P7).
- §4.3 — the fault model (crash mid-write, lock-timeout, torn write, reorder,
  lock-steal, daemon restart).
- §7-9 — the Level-0 → Level-1 → `mb3-sim` harness ladder (the EXECUTION rib,
  now BUILT — mb3-sim, TASK-494 M1→M3; this skill is the REVIEW/PLANNING rib).

## Why a pointer, not a copy

Duplicating the rubric into the skill would create a drift hazard: two sources of
truth that diverge silently. The wiki page is the single owner; the skill encodes
only the **mechanical detectors** (in `scripts/scan-surfaces.ts`) and the **DRS
formula** (in `scripts/build-audit.ts` and SKILL.md), and points every judgment
call back here. If the rubric changes, update the wiki page — the skill follows.

## Orthogonality (load-bearing)

- **`mb3-dst` (this skill)** = whole-project **AUDIT** + design-time **DESIGN**.
- **CD-62 cross-lens** (inside `mb3-architect` / `mb3-critic`) = **per-diff**,
  auto-firing on a write-path diff (mirrors the ZTB / CD-60 pattern).
- **`mb3-sim`** = the runnable **simulation harness** (now BUILT — TASK-494
  M1→M3); the execution complement this audit defers the actual simulation to.

`mb3-dst` runs **no simulations**, gates **nothing**, and fixes **no seams** (that
is `mb3-implementer`). It emits **`complexity_class` + DRS**, never an MB3 T-tier or
a DA verdict.
