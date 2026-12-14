---
name: mb3-dst-log
description: Session-scoped, agent-judged MB3 operational logger (the runtime-capture rib of DST) — records incorrect/anomalous MB3 behavior plus repro context to a durable JSONL session log; NOT a runtime hook. Use when the operator says "mb3-dst-log on/off/status", "enable mb3 logging", "log this mb3 glitch", "track mb3 friction", "collect mb3 stability stats", "promote this to an mb3-sim scenario", or RU "включи логирование mb3", "собирай статистику работы mb3", "залогируй косяк mb3".
---

# Memory Bank DST-Log — Agent-Judged Runtime MB3 Behavior Capture (health + reproduction)

`mb3-dst-log` is a **session-scoped, agent-judgment-driven logger**. Once enabled, the
agent records — *to a durable, daemon-independent JSONL log, via a Bun script* — the MB3
behavior **the agent judges noteworthy**: primarily **incorrect / anomalous / surprising
operation** (a `-32001` land-but-timeout, a CLI fallback, a duplicate, a stale daemon, an
unexpected gate/enforcement outcome), together with the **reproduction context**
(op-sequence, write-surface, D1-D8 mapping, invariant D7, fault D8, seam) needed to turn
that behavior — especially a *bug* — into a seeded, single-process `mb3-sim` replay.

It is the **third rib of MB3's DST discipline**:

| Rib | Skill | Question |
|---|---|---|
| Static review | `mb3-dst` | *Which write-surfaces COULD be deterministically simulated, and what seam-debt blocks it?* |
| Execution | `mb3-sim` | *Does a seeded N-actor simulation REPRODUCE this bug bit-for-bit?* |
| **Runtime capture** | **`mb3-dst-log`** | ***What MB3 behavior did the agent observe as incorrect/noteworthy this session, and what is the exact replayable context to reproduce it?*** |

(`mb3-dst`/`mb3-sim` predate this rib; their mutual "complement" language refers to each
other. This rib is the **field-data feeder** into both — its captured incidents + repro
context become `mb3-sim` scenarios and MB3-improvement issues.)

> **Single source of truth for the rubric.** The D1-D8 rubric, DRS formula, §0 boundary,
> and "observable" predicate live at
> `.llm-wiki/pages/mb3-dst-architectural-review-lens.md` (DST/VOPR context at
> `docs/DST-VOPR.md` + `.llm-wiki/pages/mb3-deterministic-simulation-testing.md`). **This
> skill REFERENCES those; it does NOT duplicate the rubric.** Only the one-line dimension
> key + the capture-record shape are restated here.

## What it logs (and what it deliberately does NOT)

**The agent is the filter.** The signal this skill exists to capture is *incorrect
behavior*, and judging "this was incorrect / surprising / worth reproducing" is
**irreducibly the agent's reasoning** — a mechanical capturer cannot infer it. So the log
is **agent-judged events, not an exhaustive op-trace**:

- **LOG (Section B — frictions/incidents, the primary signal):** any MB3 operation that
  failed, repeated avoidably, timed out (`-32001` land-but-timeout), fell back to CLI,
  produced a surprising/wrong result, or revealed a daemon/transport/capture health
  problem. Plus the agent's reading: health signal + (if reproducible) the repro context.
- **LOG (Section A — repro op-stream, when reproduction matters):** the op-sequence +
  write-surface + invariant + fault + seam context AROUND a logged incident — enough for a
  seeded replay. Captured *because the agent judges it reproducible/instructive*, not for
  every op.
- **DO NOT LOG:** clean, unremarkable, read-only ops (`mb3_task status`, list queries) with
  no friction. Exhaustive every-op capture is explicitly NOT the model — see *Why not a hook*.

### Phase/gate LIVELOCK — a first-class incident to capture (TASK-542)

A persistent phase/gate LIVELOCK (a same-(task, phase) non-PROCEED loop — especially the
**un-completable-ledger** class, e.g. the TASK-540 REFLECT loop) is now a **DETECTED runtime
condition**: the DA-capture dispatch auto-fires a RUNTIME_OWNED `phase_livelock_detected`
advisory event on a positive cross-cycle signal (agent-unforgeable — never gate-altering). When
the orchestrator receives the `buildLivelockEscalationInjection` block, **`mb3-dst-log` is the
routing rib where the incident lands**: CAPTURE it as a Section-B `friction` (the escalation
block even hands you the ready `append --type friction` template — `title: "phase livelock:
<task>/<phase>"`, `tags:["harness"]`), add a Section-A `op` record if the loop is reproducible,
and PROMOTE via route (c) to a `process_improvement`-category ISS carrying the analysis +
proposed process/rubric/skill amendment (the same route that produced TASK-540 from a REFLECT
livelock). This skill RECORDS the incident + proposed improvement; the critic keeps emitting
honest REVISE (it does NOT self-diagnose the loop), and the `mb3 doctor sanction-carry-forward`
verb — not this log — is what actually sanctions a genuinely-stuck HIGH/MEDIUM finding forward.

## §0 — Over-application Boundary (inherited from the DST rubric — READ FIRST)

The DST-reproduction half (**Section A**) records ONLY operations on a **concurrent
write-surface** (event-store / JSONL append, id allocation, registry-lock, DA-capture,
claim/release, phase/gate transition); decorative/read ops are silent on the DST side.
The HEALTH half (**Section B**) logs any agent-judged friction *regardless of surface* (a
`-32001` on a read is a real health signal even though it is not a write-surface race).
The §0 "observable" predicate (a value matters iff a replay assert reads it, OR it branches
control-flow, OR it enters a hash/ordering input) is defined in the rubric SoT — apply it
when deciding whether a captured field is a real D1/D2/D6/D7 signal or decorative.

## Why NOT a runtime hook (a deliberate non-goal)

A hook captures *raw operations*; it cannot judge *"this was incorrect behavior"* or supply
the *invariant/fault/seam* reasoning that is the entire signal — it would add noise, not save
work. The model is **behavioral, agent-judged capture**, by design. Full rationale →
`references/extended-detail.md`.

## The store + the script (JSONL via `scripts/dst-log.ts`)

The log is **JSONL** (the source of truth — one record per line, machine-parseable so
`mb3-sim` can consume it), written by the dependency-free Bun script
`scripts/dst-log.ts`. A human-readable markdown view is a **render projection** of the JSONL
(JSONL=SoT, MD=projection — the same SoT/projection split MB3's own evidence artifacts use).
The script applies the **ISS-2596 append-guard** (newline-termination) to its own JSONL —
the log is itself a write-surface, so it honors the CD-63 discipline it serves.

```
bun scripts/dst-log.ts on [--session <tag>] [--dir <logdir>]   # enable: create the session JSONL + .current pointer
bun scripts/dst-log.ts append --type op|friction --json '<rec>' # append one agent-judged record (or pipe rec on stdin)
bun scripts/dst-log.ts append --type op --json '<rec>' [--target-project <name> [--target-root <path>] [--target-adapter <name>]]  # OPTIONAL target (see "Target field")
bun scripts/dst-log.ts status [--dir <logdir>]                  # enabled? + path + counts + top recurring friction
bun scripts/dst-log.ts off [--dir <logdir>]                     # write session_end totals + clear the .current pointer
bun scripts/dst-log.ts render [--session <path>] [--out <md>]   # project the JSONL → markdown (the friction-log format)
bun scripts/dst-log.ts debrief --json '<answers>'              # end-of-session SELF-DEBRIEF: record the structured debrief answers (see below)
bun scripts/dst-log.ts measure-dup --task-dir <abs> [--json]   # quantify cross-artifact UR-ID duplication scale (READ-ONLY)
```
Default `--dir` is `.plan/mb3-dst-log/`. Exit codes: 0 ok · 2 bad args · 3 not-enabled · 4 bad record · 6 I/O.

## Duplication-scale measurement (`measure-dup` — read-only, agent-run)

**Purpose:** quantify the cross-artifact **REPETITION** problem (primarily UR-ID re-statement
across `requests.md`/`plan.md`/`tech_spec.md`/`_task.md`/evidence JSONL) and measure the impact
of a single-source change before/after it.

```bash
bun scripts/dst-log.ts measure-dup --task-dir <abs path to a memory-bank/tasks/<taskdir>> [--json]
```

Read-only · dependency-free (`node:fs`/`node:path` only) · deterministic. NOT a hook — an
agent-run measurement command (per *Why not a hook*). Regression guard is a UNIT test
(`__tests__/measure-dup.test.ts`), not a sim, per CD-63 §0 (pure read-surface). Scan targets,
UR-ID fold rules, and report shape (duplication factor, redundant occurrences) →
`references/extended-detail.md`.

## Session debrief (end-of-session self-report)

WHEN the agent judges the work/session COMPLETE (before `off`), it answers a structured debrief —
its lived experience of MB3 this session — recorded as a `session_debrief` record so the answers
travel WITH the collected op/friction logs (surfacing in `render` as Section C). Run `bun
scripts/dst-log.ts debrief --json '<answers>'`; ten keys (`frictions`, `wrong_routes`,
`ergonomics`, `feedback_quality`, `overhead`, `wishlist`, `dst_log_dogfood`, `transport`,
`what_worked_well`, `repro_candidates`) — full key-by-key guidance → `references/extended-detail.md`.
It is the agent's own HONEST reflection — logged, not graded.

**Enabled-marker = the `.current` pointer (NOT file-existence).** `on` writes
`.plan/mb3-dst-log/.current` naming the active session JSONL; `off` REMOVES it. Logging is
ON iff `.current` exists — so `off` is genuinely sticky and a stale prior-session `.md`/
`.jsonl` never auto-resumes logging. `status`/`append`/`off` read `.current`; `append`
errors (exit 3) when disabled.

**One writer per file (concurrency / torn-write discipline).** Each session uses its OWN
JSONL (`<tag>.jsonl`); `--session <tag>` SHOULD be uniquified (e.g. sessionId or pid) so
that under the CD-41 N-process fan-out two agents never append to one file — sidestepping
the concurrent-`.plan/`-append torn-write hazard (ISS-2596 class) this very skill studies.
The default tag is an ISO timestamp; pass an explicit unique tag in multi-process runs.

## Record schemas (JSONL)

**Section A — `type:"op"`** (repro op-stream; required: `op_sequence`, `write_surface`,
`observation`):
```
{ "type":"op", "title", "op_sequence", "write_surface",
  "d_mapping":["D2","D3",…],          // only the dimensions genuinely touched (§0)
  "invariant", "fault", "seam", "observation", "repeat_count"?,
  "target"? }                         // OPTIONAL — see "Target field" below
```
`op_sequence → write_surface → d_mapping → invariant(D7) → fault(D8) → seam → observation`
is the proven friction-log record shape. Example invariants/faults: *"UR-id dense/unique/
contiguous from UR-001"*; *"two concurrent append_ur read the same max-UR → duplicate
UR-0NN (ISS-2559 class)"*; *"da_reviewed cleared exactly once per gate-step"*.

**Section B — `type:"friction"`** (the primary incident; required: `observation`):
```
{ "type":"friction", "title", "tags":["D4","write-surface"] | ["non-DST"] | ["harness"],
  "observation",
  "health_signal": { "transport"?, "daemon_pid"?, "freshness"?, "timing_ms"?, "retries"?, "capture"? },
  "dst_frame",                          // map to a D-dimension + needed sim vector, OR "§0: read-surface → DST silent"
  "repeat_count"?, "mb3_proposal",
  "target"? }                           // OPTIONAL — see "Target field" below
```
The script stamps `ts` and tags `session_start`/`session_end` records automatically.

### Target field (`target` — OPTIONAL, additive, TASK-533 C8 / WP-2)

Both `op` and `friction` records accept an OPTIONAL top-level `target` object:
`{ project: "<required>", root?, adapter? }`. Absent = today's MB3-default shape (pure
additive field, no schema bump). Present = disambiguates a non-MB3 project/consumer for the
general-purpose DST harness (TASK-533). Set via `--json` blob or `--target-project
<name> [--target-root <path>] [--target-adapter <name>]` (blob wins over flags); `project`
required whenever `target` is set, else exit 4. Full field-precedence detail →
`references/extended-detail.md`.

## Workflow

1. **Enable once:** `bun scripts/dst-log.ts on [--session <unique-tag>]`. (Best-effort
   standing instruction: while `.current` exists, the agent SHOULD append per noteworthy
   event for the rest of the session — there is no runtime enforcement; reliability is
   behavioral. The *Why not a hook* rationale is why that is the right trade.)
2. **Per noteworthy MB3 op:** the agent judges — was it incorrect / surprising / friction?
   → append a `friction` record. Is it on a write-surface AND reproducible/instructive? →
   also append an `op` record with the repro context. Clean unremarkable op → log nothing.
3. **Dedup:** on an exact repeat, bump `repeat_count` (re-append with the higher count or
   note `×N`) rather than spamming new records (cf. the friction-log `append_ur ×17`).
4. **`promote`** a captured incident (see below) when it warrants a regression guard or a
   tracked defect.
5. **`off`** at session end (or when done) → writes totals + clears `.current`.

## Promotion (field-data → DST loop)

When a logged incident warrants action, the agent promotes it manually (the log records; the
agent acts) via one of three routes: **(a)** a Section-A fault with seam+invariant → a
scenario+invariant stub in the `mb3-sim` library (`plugins/_shared/runtime/sim/`) — per CD-63,
this is how field-observed simulatable behavior changes get their regression guard; **(b)** a
recurring Section-B friction → an MB3 issue via `mb3_issue note` (category `mb3_stability`);
**(c)** a workflow-change ask (`mb3_proposal`, `wishlist` item, recurring process friction) →
`mb3_issue request`/`feature`, or a dedicated process-improvement task — distinct from (b):
(b) is for defects, (c) is for "the process itself should work differently."

**DECISION (TASK-536):** route (c) stays **DOC-only** — no scripted `promote` command exists;
the agent decides which route a captured incident deserves, exactly as it decides what to log.
Full route rationale → `references/extended-detail.md`.

## Boundary Contract — Non-goals (the boundary the skill MUST honor)

- Does NOT run simulations / fault injection — that is `mb3-sim`. The log only *records*;
  `promote` is the explicit bridge.
- Does NOT audit static posture / emit a DRS — that is `mb3-dst`.
- Does NOT gate phase exits, emit DA verdicts, or assign tiers.
- Does NOT route through the MB3 daemon to write — the log is plain `.plan/` JSONL
  (daemon-independent BY DESIGN: it must be intact even when MB3 is down — which is exactly
  when its data matters most).
- Does NOT install a runtime hook (a deliberate non-goal — see *Why not a hook*).
- Does NOT exhaustively capture every op — it captures **agent-judged** incidents + repro
  context.
- Does NOT duplicate the D1-D8 rubric — references the SoT page.

## Integration With Other Skills

| Skill | Direction | Contract |
|---|---|---|
| `mb3-dst` | sibling rib (static) | `mb3-dst` says which surfaces *could* be simulated; `mb3-dst-log` records which behaviors *actually went wrong* + the repro context — concrete evidence for an audit finding. |
| `mb3-sim` | this log → harness | The field-data feeder: `promote` turns a captured incident's op-stream+fault+invariant into an `mb3-sim` scenario stub. `mb3-sim` RUNS it. |
| `mb3-doctor` | complement | On a captured daemon/transport failure, `mb3-doctor` diagnoses MB3 system health; `mb3-dst-log` records the incident + repro context. |
| `mb3-critic` | this log → critic | A recurring friction or unverified invariant in the log is input the operator may bring to a review. The log emits NO DA verdict. |
| rubric SoT | references | The D1-D8 key, §0 boundary, and "observable" predicate come from the wiki SoT page; never restated in full here. |

## When NOT to Use

- You want a **static posture audit** (DRS, seam-debt backlog) — that is `mb3-dst` AUDIT.
- You want to **run** a seeded simulation — that is `mb3-sim`.
- You are NOT running MB3 operations this session — there is nothing live to observe.
- A clean read query with no friction — per §0 the log stays silent; do not force an entry.
- You want **exhaustive raw op telemetry** — that is explicitly not this skill (see *Why not
  a hook*); it would be a separate mechanical artifact.

## Testing / Validation Gates

The skill ships `scripts/dst-log.ts` (dependency-free Bun TS — only `node:fs`/`node:path`).
Full operator smoke-test transcript (on/append/status/render/off + measure-dup) →
`references/extended-detail.md`. SKILL.md validation gates (run before release):
1. `bun run check-symlinks` (from `plugins/`) — the 2-hop symlink + single-copy invariant.
2. `bun run knip:plugin-validate` — frontmatter (name + description ≥30 chars) + ≤500 LOC + manifest path.
3. `bun run knip:plugin-orphans` — no ghost manifest entry / orphan dir.
4. `skill-validator` / `skill-critic` / `skill-enhancer` — run on this SKILL.md.
5. `mb3-critic` DA review at IMPLEMENT exit → `PROCEED` (CD-40 S3 matrix).

## CD Awareness

When a captured incident's `invariant`/`fault` is really a coding-discipline question (e.g.
"is this a CD-63 DST-coverage gap?"), fetch the rule's rationale directly: `mb3 cd get <id>`
(or MCP `mb3_cd`) — daemon-independent, on-demand. SoT is the managed `CLAUDE.md`/`AGENTS.md`
"Coding Discipline (shared CDs)" section; this is a pointer, not a restatement.

## Related Skills

- `mb3-dst` — static DST-readiness audit/design lens (sibling rib).
- `mb3-sim` — runnable seeded fault-injection harness (consumes this log via `promote`).
- `mb3-doctor` — MB3 system health diagnosis.
- `mb3-critic` — authoritative DA gate (consumes recurring frictions as input).
