---
name: commit
description: Generate project-specific conventional commit messages and create clean atomic git commits. Use when you need to (1) commit current worktree changes autonomously so parallel/subsequent agents do not overwrite them, (2) split mixed changes into atomic commits, or (3) draft a commit message only when explicitly asked for message-only output.
---

# Commit Message & Atomic Commit (`commit`)

Generates accurate Conventional Commit messages from `git diff` / `git diff --cached` and executes clean atomic commits so completed work is preserved and cannot be overwritten.

## Modes
- **Default (`commit`):** Stage intended files, split mixed concerns into atomic commits if needed, execute `git commit`, and verify `git status` + `git log -1 --oneline`.
- **Message-only:** When the user explicitly asks *only* to draft/suggest a commit message (without committing), output the proposed message and do **not** run `git add` or `git commit`.

## Workflow
1. **Inspect:** Run `git status` and `git diff --cached` (plus `git diff` if unstaged changes exist).
2. **Safety Check:** Refuse to commit secrets (`.env`, keys, tokens), build artifacts (`target/`, `node_modules/`, `.DS_Store`), or unrelated dirty files.
3. **Atomicity Check:** If changes mix unrelated concerns (e.g., feature + refactor + docs), split them into separate atomic commits.
4. **Format (Conventional Commits):**
   ```text
   <type>(<scope>): <imperative summary>

   <optional body: why, not what>
   ```
   Types: `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`, `ci`.
5. **Execute (default mode):** Stage the scoped files, run `git commit -m "..."`, and verify `git status` and `git log -1 --oneline`.
