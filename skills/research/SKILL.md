---
name: research
description: Investigate primary sources (codebase, official docs, specs, APIs) via a cheap/background agent and produce a cited Context Pack in Markdown so expensive models need not re-read files. Use for topic research, gathering API/docs facts, or offloading multi-file codebase reading.
---

If running as a top-level coordinator, spin up a **background agent** to do the research so you keep working while it reads. Resolve its model in order: session context → `AGENTS.md` → brief user prompt (prefer cheap/free/router models; inspect runtime model tools first if available, never guess). If you are already a delegated subagent, do the research directly (do not spawn recursive subagents).

Its job (produce a trustworthy **Context Pack** so downstream models need not re-read the same sources):

1. Investigate the question against **primary sources** — official docs, source code, specs, first-party APIs — not a secondary write-up of them. Follow every claim back to the source that owns it.
2. Write the findings to a single Markdown file, citing each claim with exact anchors (`file:line-range`, signatures, or primary URLs) and noting what is out of scope.
3. Save it where the repo already keeps such notes; match the existing convention, and if there is none, put it somewhere sensible and say where.
