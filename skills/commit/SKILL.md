---
name: commit
description: Generate project-specific git commit messages based on staged changes. Use when you need to (1) create a commit message from current worktree changes, (2) split mixed changes into atomic commit proposals, or (3) run autonomous commit flow after the user asks "commit" or "create commit message".
---

# Commit Message & Atomic Commit Generator (`commit`)

Generates concise, accurate commit messages from `git diff` / `git diff --cached` and ensures changes are split into clean atomic commits.

## Workflow
1. **Inspect:** Run `git status` and `git diff --cached` (or `git diff` if nothing is staged).
2. **Safety Check:** Refuse to commit secrets (`.env`, keys, tokens), build artifacts (`target/`, `node_modules/`, `.DS_Store`), or unrelated dirty files.
3. **Atomicity Check:** If staged changes mix unrelated concerns (e.g., feature + refactor + docs), propose splitting them into separate atomic commits.
4. **Format (Conventional Commits):**
   ```text
   <type>(<scope>): <imperative summary>

   <optional body: why, not what>
   ```
   Types: `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`, `ci`.
5. **Execute:** Stage intended files (if `AUTO_STAGE=true` or requested) and run `git commit -m "..."`. Verify `git status` and `git log -1 --oneline` after commit.
