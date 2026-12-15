---
name: wave-plan
description: Create and gate a concise Wave Plan (docs/WAVE<N>_PLAN.md) before any non-trivial implementation. Use before editing code whenever a task touches >1 file, adds a feature, refactors architecture, or fixes stateful/concurrent bugs.
---

Do not edit production code until the wave plan is written and approved.

1. **Wave ID & Context:** Determine the next wave `W<N>` from `DEVLOG.md` and `docs/`. Review open risks and follow-up/deferred items in `RISK_REGISTER.md` that belong to this scope. Offload multi-file reading to `research` (cheap/free model).
2. **Resolve Ambiguities:** If requirements, architecture, or model choices (Rule 9) are unclear, run a brief `grilling` before drafting.
3. **Write `docs/WAVE<N>_PLAN.md`:** Keep it concise and actionable:
   - **Header:** Status (`Draft` → `DA Critic` → `Approved`), Scope, and any temporary `wave` model overrides.
   - **Goal & Contracts:** What changes and what invariants must hold.
   - **Tracks (`W<N>-A`, `W<N>-B`, …):** Goal, **Exclusive File Locks** (disjoint files; shared entrypoints stay coordinator-only), isolated build/temp dir (Rule 7).
   - **Verification & Risks:** Exact test/lint/DST commands (Rule 8) and any risks/deferred items.
4. **Gate before Step 3:** Run `adversarial-critic-util` on non-trivial plans, then wait for user approval before launching implementation tracks.
