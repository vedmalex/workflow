---
name: dst-log
description: Session-scoped, agent-judged operational logger for DST reproduction — records anomalous/incorrect runtime behavior plus reproduction context to a durable JSONL session log. Use when the operator says "dst-log on/off/status", "enable dst logging", "log this glitch", "track friction", "promote this to a dst-sim scenario", or RU "включи логирование dst", "залогируй косяк".
---

# DST-Log — Agent-Judged Runtime Behavior Capture (`dst-log`)

`dst-log` is a **session-scoped, agent-judgment-driven logger**. Once enabled, the agent records noteworthy runtime anomalies (timeouts, retries, duplicates, stale locks, unexpected state transitions) plus reproduction context to a durable JSONL log so they can be promoted into seeded DST scenarios.

**Why agent-judged (not an auto-hook):** An exhaustive hook on every call creates noise and cannot articulate *why* behavior was wrong or which invariant/fault/seam matters for replay.

## What to Log (and What NOT to Log)
- **LOG (Frictions / Incidents):** Any operation that failed, timed out, fell back unexpectedly, produced a wrong/surprising result, or revealed a transport/concurrency/state bug (logged regardless of surface).
- **LOG (Repro Op-Stream, when reproducible):** Op-sequence, write-surface, violated invariant, injected/observed fault, and seam context — only on concurrent/stateful write-surfaces (event-store append, ID allocation, locks, claim/release, state transitions).
- **DO NOT LOG:** Clean, unremarkable read-only operations with no friction.

## Workflow
1. **Enable / Status:** Confirm session log path (e.g. `results/dst-log-<session>.jsonl`).
2. **Capture (JSONL Hygiene):** Before appending to a non-empty file, ensure it ends with `\n` (prevents line fusion after a truncated write). Append one valid compact JSON object per line:
   ```json
   {"ts":"2026-01-01T00:00:00Z","type":"friction","surface":"registry-lock","summary":"stale lock timeout","repro_context":{"ops":["acquire","crash","acquire"],"invariant":"single-owner","fault":"crash-mid-write","seam":"clock+fs"}}
   ```
3. **Promote (3 Routes):**
   - **(a) Reproducible write-surface bug** → promote to a seeded `dst-sim` scenario.
   - **(b) Recurring defect** → file an issue / bug tracker item with log excerpts.
   - **(c) Systemic workflow friction** → propose a workflow / rubric improvement.

## Related Skills
- `dst-sim` — convert logged incidents into seeded deterministic simulation scenarios.
- `dst-audit` — audit write-surfaces for DST readiness.
