# mb3-dst-log — Extended Detail

Detail moved out of `SKILL.md` (TASK-550 UR-004 slimming pass). Zero content
lost — this file plus `SKILL.md` together hold everything the pre-split
monolith held. Read on demand.

## Why NOT a runtime hook (full rationale)

A PostToolUse hook could auto-capture every `mcp__mb3__*` / `bin/mb3` call's raw
op/result/timing — but it would be **the wrong tool here, not a future enhancement**: a hook
captures *raw operations*; it cannot judge *"this was incorrect behavior"* or supply the
*invariant / fault / seam* reasoning — which is the entire signal. A hook would produce a
high-volume raw stream that *still* requires agent judgment to find the incident in — adding
noise, not saving work, and missing the actual signal. Therefore the model is **behavioral,
agent-judged capture**, by design. (If raw op/timing telemetry is ever wanted as a *separate*
data source, that is a distinct mechanical artifact, not this skill's incident log.)

## Duplication-scale measurement (`measure-dup` — full detail)

**Purpose:** quantify the cross-artifact **REPETITION** problem and let you measure the impact
of a **single-source change before/after** it. It counts how many times the SAME content —
primarily a **UR-ID**, the spine of MB3's traceability — is *written* across a task's artifacts.

```bash
bun scripts/dst-log.ts measure-dup --task-dir <abs path to a memory-bank/tasks/<taskdir>> [--json]
```

- **Scans** (via `fs`, no MB3-engine import): `requests.md` (the **DEFINITION** source), `plan.md`,
  `tech_spec.md`, `_task.md`, and any `*.jsonl` evidence/event files (top-level + `artifact-events/`)
  — those are the **RE-STATEMENTS**. A **missing file contributes 0**, never an error.
- **Counts** every inline UR-ID match (`UR-\d+`, **case/zero-pad/separator tolerant** — `ur-1`,
  `UR 1`, `UR_001` all fold onto canonical `UR-NNN`, mirroring the WP-2 recognizer's spirit but
  kept dependency-free). Only **real matches in real files** are counted — **no phantom**.
- **Reports** (human summary; `--json` adds a machine record): per-UR file→count breakdown, total
  UR-occurrences (split definition vs restatement), distinct UR count, a **DUPLICATION FACTOR**
  (total ÷ distinct; `1.0` = no duplication), and **REDUNDANT occurrences** (total − distinct).
- **Optional:** when a dst-log session is enabled (`.current` exists), it also appends a
  `type:"measurement"` record (reuses the guarded-append path) — never required.

**Read-only · dependency-free (`node:fs`/`node:path` only) · deterministic** (the count reads no
clock/rng; the optional appended record's `ts` is metadata, not part of the count). It is **NOT a
hook** — like the rest of this skill, it is a measurement **COMMAND the agent runs** (per *Why not a
hook*: judging *which* duplication a single-source change should target is the agent's call). Per
CD-63 §0 it is a pure read-surface, so its regression guard is a **UNIT test**
(`__tests__/measure-dup.test.ts`), not a sim.

## Session debrief — full key list

WHEN the agent judges the work/session COMPLETE (before `off`), it answers a structured debrief — its
lived experience of MB3 this session — recorded as a `session_debrief` record so the answers travel WITH
the collected op/friction logs (and surface in `render` as Section C). This makes the log self-contained:
it CAPTURES during the session and DEBRIEFS at the end, then `render` bundles everything.

Run `bun scripts/dst-log.ts debrief --json '<answers>'` answering these keys (omit any not applicable):

- `frictions` — top usability frictions (avoidable repeats / slow round-trips / confusing steps) + what would have smoothed each.
- `wrong_routes` — where the WRONG tool/route was the natural/obvious one (the discoverability gap; the ISS-2600 class) + what would make the right route easy.
- `ergonomics` — which core ops (task create / append_ur / phase transition / check_exit / DA gate / artifact write) felt natural vs clunky; any where the action/param was unclear.
- `feedback_quality` — were MB3's error messages / gate diagnostics / remediation HELPFUL or MISLEADING? which led you astray.
- `overhead` — rough MB3 paperwork (round-trips, re-emits, redundant steps) vs the actual work, and whether it was worth it.
- `wishlist` — top operations you wished existed (batch append_ur, put-doc-as-canonical, "which file does the gate read", …); a recurring workflow-change ask here is a route-(c) promotion candidate.
- `dst_log_dogfood` — is THIS skill's `on/append/status/render/promote/debrief` flow + the JSONL record shape ergonomic?
- `transport` — did MCP `-32001`/timeouts/CLI-fallback/daemon-staleness disrupt the flow, and how you worked around it.
- `what_worked_well` — which MB3 parts were smooth/helpful/saved work (so we don't regress them).
- `repro_candidates` — the A-N/B-N records worth `promote` (to an mb3-sim scenario, an mb3_issue, or — route (c) — a process-improvement REQ/FT when the record is a workflow-change ask rather than a bug).

The debrief is the agent's own HONEST reflection — it is logged, not graded; it feeds MB3 usability + DST improvement. It is the structured-but-non-punitive end-cap to the session capture.

## Record schemas — Target field (full detail, TASK-533 C8 / WP-2)

Both `op` and `friction` records accept an OPTIONAL top-level `target` object:

```
"target": { "project": "<string, required>", "root"?: "<string>", "adapter"?: "<string>" }
```

- **Absent = MB3-default.** No `target` key at all is today's (and the original) record
  shape — every reader that renders/aggregates records already defaults missing fields via
  `String(r.field ?? "")`, so an absent `target` is silently a no-op everywhere; nothing about
  the existing record shape changed. This is a pure ADDITIVE field, not a schema version bump.
- **Present = disambiguates a non-MB3 project.** This is the extensibility hook the
  general-purpose DST harness (TASK-533) needs: a session/log consumed outside the
  MB3-default context can tag which project/consumer + (optionally) root path + seam/adapter
  a record belongs to, without any other field changing meaning.
- **How to set it (`append` only):** either embed `target` directly in the `--json` record
  blob, or pass the dedicated `--target-project <name> [--target-root <path>] [--target-adapter <name>]`
  flags — the `--json` blob's own `target`, if present, always wins over the flags. `project`
  is required whenever `target` is set (via either path); a `target` missing `project`, or
  with a non-string `root`/`adapter`, is rejected (exit 4), never silently dropped.
- The ISS-2596 append-guard (newline-termination) applies identically to target-bearing
  records — `target` is just another field in the same guarded JSONL line.

## Promotion (field-data → DST loop) — full detail

When a logged incident warrants action, the agent promotes it (a manual step — the log
records; the agent acts):
- A Section-A fault with a seam + invariant → a scenario+invariant **stub** in the `mb3-sim`
  library (conventionally `sim/scenarios/` + `sim/invariants/` under
  `plugins/_shared/runtime/sim/`; `mb3-sim` owns the exact location). `mb3-sim` then builds
  the runnable guard. Per CD-63, a simulatable MB3 behavior change owes such a guard — this
  is how field-observed ones get one.
- A recurring Section-B friction → an MB3 issue via `mb3_issue note` with category
  `mb3_stability` (a free-string category this skill establishes for MB3-health issues),
  carrying the reproduction context.
- **(c) PROCESS-IMPROVEMENT / OPTIMIZATION** — an `mb3_proposal`, a debrief `wishlist` item, or
  a recurring process-friction that is proposing a **workflow change** (not a bug) promotes to
  `mb3_issue request` (REQ) or `mb3_issue feature` (FT), or — when it is substantial enough to
  need its own phases/gates — a dedicated process-improvement task. This is an ACTIONABLE
  surface distinct from route (b): route (b) is for defects, route (c) is for "the process
  itself should work differently." A debrief `wishlist`/`repro_candidates` entry that reads as
  a workflow-change ask belongs on route (c), not (b).

**DECISION (TASK-536):** route (c) stays **DOC-only** — no scripted `promote`
command is added by this skill. This keeps the deliberate manual-agent-judgment model (the
agent decides which route a captured incident deserves, exactly as it already decides what to
log) and adds zero new script surface to `scripts/dst-log.ts`. A scripted, agent-invoked
`promote` subcommand (parallel to the existing `on`/`append`/`status`/`render`/`debrief`
subcommands — still NOT a runtime hook) remains a legitimate, documented **future** option if
the manual routing step itself becomes a recurring friction.

## Testing / Validation Gates — full smoke test

The skill ships `scripts/dst-log.ts` (dependency-free Bun TS — only `node:fs`/`node:path`).
Operator smoke test:
```bash
D=/tmp/dst-log-smoke; rm -rf "$D"
bun scripts/dst-log.ts on --session smoke --dir "$D"                 # → "enabled: …/smoke.jsonl"
bun scripts/dst-log.ts append --type op --dir "$D" --json '{"op_sequence":"x","write_surface":"y","observation":"z"}'
bun scripts/dst-log.ts append --type friction --dir "$D" --json '{"title":"t"}'   # → exit 4 (missing observation)
bun scripts/dst-log.ts status --dir "$D"                              # → ENABLED + counts
bun scripts/dst-log.ts render --dir "$D" | head                      # → markdown projection
bun scripts/dst-log.ts off --dir "$D"                                # → clears .current
bun scripts/dst-log.ts append --type op --dir "$D" --json '{}'       # → exit 3 (not enabled — .current gone)
# measure-dup is independent of a session (read-only); a missing artifact contributes 0:
T=/tmp/dst-dup-smoke; rm -rf "$T"; mkdir -p "$T"; printf '## UR-001\n## UR-001\n## UR-002\n' > "$T/requests.md"
bun scripts/dst-log.ts measure-dup --task-dir "$T"                   # → distinct 2, total 3, factor 1.50×
```

## Verbatim detail restored from pre-split monolith (TASK-550 zero-loss)

> These blocks were present in the pre-split `SKILL.md` monolith and are preserved here
> verbatim so `plugins/scripts/zero-loss-check.ts` proves zero content loss for this split.
> They are detail-tier (reference) content, loaded on demand — not the always-on body.

- `wishlist` — top operations you wished existed (batch append_ur, put-doc-as-canonical, "which file does the gate read", …); a recurring workflow-change ask here is a route-(c) promotion candidate (see Promotion below).

**DECISION (this task, TASK-536):** route (c) stays **DOC-only** — no scripted `promote`
command is added by this skill. This keeps the deliberate manual-agent-judgment model (the
agent decides which route a captured incident deserves, exactly as it already decides what to
log) and adds zero new script surface to `scripts/dst-log.ts`. A scripted, agent-invoked
`promote` subcommand (parallel to the existing `on`/`append`/`status`/`render`/`debrief`
subcommands — still NOT a runtime hook) remains a legitimate, documented **future** option if
the manual routing step itself becomes a recurring friction.

SKILL.md validation gates (run before release):
