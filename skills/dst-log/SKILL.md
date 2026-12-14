---
name: dst-log
description: Session-scoped, agent-judged operational logger for DST reproduction — records anomalous/incorrect runtime behavior plus reproduction context to a durable JSONL session log. Use when the operator says "dst-log on/off/status", "enable dst logging", "log this glitch", "track friction", "promote this to a dst-sim scenario", or RU "включи логирование dst", "залогируй косяк".
---

# DST-Log — Agent-Judged Runtime Behavior Capture (`dst-log`)

`dst-log` is a **session-scoped, agent-judgment-driven logger**. Once enabled, the agent records noteworthy runtime anomalies (timeouts, retries, duplicates, stale locks, unexpected state transitions) plus reproduction context to a durable JSONL log so they can be promoted into seeded `dst-sim` scenarios.

**Why agent-judged (not an auto-hook):** An exhaustive hook on every call creates noise and cannot articulate *why* behavior was wrong or which invariant/fault/seam matters for replay.

## What to Log (and What NOT to Log)
- **LOG (Frictions / Incidents):** Any operation that failed, timed out, fell back unexpectedly, produced a wrong/surprising result, or revealed a transport/concurrency/state bug (logged regardless of surface).
- **LOG (Repro Op-Stream, when reproducible):** Op-sequence, write-surface, D1–D8 mapping, invariant (D7), fault (D8), and seam context around the incident — **only on concurrent write-surfaces** (§0 boundary).
- **DO NOT LOG:** Clean, unremarkable read-only operations with no friction.

## Workflow
1. **Enable / Status:** Confirm session log path (e.g. `results/dst-log-<session>.jsonl`).
2. **Capture (JSONL Hygiene):** Before appending to a non-empty file, ensure it ends with `\n` (prevents line fusion after a truncated write). Append one compact JSON object per line:
   `{ "ts": "<ISO-8601>", "type": "friction" | "op", "surface": "<name>", "summary": "<what happened>", "repro_context": { "ops": [], "invariant": "...", "fault": "...", "seam": "..." } }`.
3. **Promote (3 Routes):**
   - **(a) Reproducible write-surface bug** → promote to a seeded `dst-sim` scenario (Actors + Invariants + Faults).
   - **(b) Recurring defect** → file an issue / bug tracker item with log excerpts.
   - **(c) Systemic workflow friction** → propose a workflow / rubric improvement.
