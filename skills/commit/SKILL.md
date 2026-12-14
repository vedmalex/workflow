---
name: commit
description: >
  Generate project-specific git commit messages based on staged changes. Use when
  you need to (1) create a commit message from current worktree changes, (2) split
  mixed changes into atomic commit proposals, or (3) run autonomous commit flow
  after the user asks "commit" or "create commit message", including MB3 git routing.
allowed-tools: Bash(git *)
---

# Commit Message Generator

Generate git commit messages that balance traceability, context, and code review clarity.

## Interaction Model

- Type: non-interactive (default)
- Why this type: Most commit operations should run end-to-end automatically to keep flow fast and consistent.
- Override: pass `INTERACTIVE=true` to force confirmation before committing even for a single atomic change; pass `AUTO_STAGE=false` to respect existing staged set without `git add .`.
- In non-interactive mode: auto-stage, analyze, and commit single atomic changes; ask for "all/manually" only when multiple atomic commits are detected.
- In interactive mode: always present the proposed commit subject/body first and wait for user confirmation before executing `git commit`.

## Decision points

| Situation | Action |
|-----------|--------|
| Single atomic change detected | Generate one commit message and execute `git commit` immediately (unless `INTERACTIVE=true`). |
| Multiple atomic changes detected | Present split plan with full file lists and ask user to choose `'all'` or `'manually'`. |
| Branch has no numeric issue prefix | Omit issue number and keep subject as `tag - module: description`. |
| `AUTO_STAGE=false` provided | Skip `git add .` and analyze only current staged diff (`git diff --cached`). |

## Error handling

- `git add .` fails (when `AUTO_STAGE` is not `false`): stop execution, return stderr, and request the user to fix repository/index state before retry.
- `git diff --cached` is empty: report that nothing is staged and stop without calling `git commit`.
- Branch parsing fails: proceed without issue number instead of failing commit generation.
- `git commit` exits non-zero: return exact git error and do not retry automatically.
- Invalid split response in multi-atomic mode: treat as `manually` and finish with "Commit work completed. Please create commits manually."

## Testing

- Dry-run analysis flow:
  - `git add .`
  - `git diff --cached --name-status`
  - `git branch --show-current`
- Validate split detection on mixed diffs (refactor + feature, feature + behavior change).
- Validate single-atomic path on focused changes (single feature or single fix).
- Verify output message format matches `tag #ISSUE - module: description`.

## Success criteria

Success criteria:
- Atomicity decision is explicit: single commit or split proposal with rationale
- Generated subject follows required format and uses valid tag/module wording
- For split mode, each proposed commit includes complete file path list
- Commit execution happens only in allowed paths (`single atomic`, or `all` override)

## MB3 Integration Contract

- `mb3-git` runs pre-flight and staging policy first, then calls this skill for commit message generation and atomicity checks.
- For MB3 phase-scoped commits, caller should set `AUTO_STAGE=false` to preserve the staged set prepared by `mb3-git`.
- For explicit "commit all changes" requests, caller may keep default `AUTO_STAGE=true`.
- After successful `git commit`, caller (`mb3-git`) records JSONL `commit` event in `tasks-registry.jsonl`.

## Workflow: Autonomous Execution

**When this skill is invoked, execute this sequence automatically:**

1. **Auto-Stage (default)**: If `AUTO_STAGE` is not `false`, execute `git add .` to stage all changes (including untracked files)
   - If `AUTO_STAGE=false`, skip auto-staging and use current index as-is
2. **Analysis**: Analyze `git diff --cached` to determine the nature of changes
3. **Atomicity Check** - Split into separate commits if ANY of these are mixed:
   - **Refactoring** (file moves, renames, structure changes) with **feature additions**
   - **Feature addition** with **behavior changes** (e.g., new filter + changed default sort)
   - **Refactoring** with **bug fixes**
   - **Multiple features** that could be tested/reviewed/reverted independently
   - **File structure changes** with **functional logic changes**
4. **Logical Decision**:
   - **Single atomic change**: Generate the commit message and execute `git commit` immediately. **Do not ask for permission or provide explanations**.
   - **Multiple atomic changes detected**:
     1. **Generate** complete commit subject lines for each proposed commit following the standard format: `tag #ISSUE - module: description`
     2. **List ALL file paths** affected by each commit (NOT summaries like "DTO moves" or placeholders like "[list]")
     3. Present the proposed sequence with generated subjects and complete file lists (NO preliminary "Analysis:" section)
     4. **Crucial**: At the end of the proposal, ask: **"Type 'all' to combine everything into one single commit or 'manually' to finish the skill task"**
     5. **Handling user response**:
        - If user responds **'all'**: Discard the split plan. Generate a single comprehensive commit message (following format but covering all changes) and execute `git commit` for everything.
        - If user responds **'manually' or anything else**: Stop work. Output: "Commit work completed. Please create commits manually."

**Key behaviors**:
- For single atomic changes: **fully autonomous** - no user interaction required
- For multiple atomic changes: Present split proposal → User chooses 'all' (one commit) or 'manually' (finish task)

**Atomicity principle**: Each commit should represent ONE reversible change. Ask: "Could I revert this commit without affecting unrelated functionality?"

---

## Philosophy: Balanced Commit Messages

A good commit message serves three purposes:
1. **Traceability**: Link to issue tracker
2. **Understanding**: Explain "why" for future maintainers
3. **Review clarity**: Help reviewers understand scope

**Before generating, ask:**
- What is the **single logical change** this commit makes?
- Why was this change **necessary**?
- Would a reviewer understand the **scope** without opening files?

**Core principles:**
1. **Logical cohesion over file count**: One conceptual change, even if many files
2. **Function over implementation**: Describe what's accomplished, not which files changed
3. **Context scales with impact**: Bigger changes need more "why", small fixes can be brief

---

## Context Commands

**Execute these automatically during workflow:**

```bash
# Step 1: Auto-stage all changes (default mode only)
# Skip this command when AUTO_STAGE=false
git add .

# Step 2: Get current branch for issue number extraction
git branch --show-current

# Step 3: Analyze staged changes
git diff --cached
```

---

## Format

**Subject**: `tag #ISSUENUMBER - module: what this commit does`

**Tags**: `feat`, `fix`, `refactor`, `chore`, `test`, `doc`, `schema`

**Issue number**: Extract leading digits from branch (e.g., `82306-brands` → `#82306`). Omit if no digits.

**Module**: Use project terminology (e.g., `auth`, `brands`, `api`)

**Description**: Imperative verb phrase ("add", "fix", "refactor")

**Body**:
- Blank line after subject
- Bulleted list: `- <logical change>` (one per bullet, max 72 chars)
- Optional paragraph for "why" or trade-offs
- NO period at end of bullets
- NO duplicate bullets

---

## Atomicity Decision Tree

**Use this decision tree to determine if changes should be split:**

```
Is there a refactoring (file moves, renames, structure changes)?
├─ YES → Is there also new functionality or behavior change?
│         └─ YES → SPLIT: 1) Refactoring commit, 2) Feature/behavior commit
│         └─ NO → Single commit OK
│
└─ NO → Are there multiple features that could be tested independently?
          ├─ YES → SPLIT: One commit per feature
          │
          └─ NO → Is there a feature AND a behavior change?
                    ├─ YES → SPLIT: 1) Feature commit, 2) Behavior change commit
                    └─ NO → Single atomic commit OK
```

**Quick atomicity tests:**
1. **Revertibility**: "Could I revert X without affecting Y?"
2. **Independence**: "Can X be tested/reviewed without Y?"
3. **Domain**: "Are X and Y in the same logical domain?"

If ANY test fails → SPLIT into multiple commits.

**Common split patterns:**
- **Refactor + Feature** → 2 commits
- **Feature A + Feature B** → 2 commits
- **Feature + Behavior change** → 2 commits
- **Feature + Bug fix** → 2 commits
- **Structure + Logic** → 2 commits

---

## Context-Adaptive Guidelines

### Bug Fixes (`fix`)
Emphasize: What broke, root cause, how fix addresses it

### Features (`feat`)
Emphasize: User capability enabled, key implementation choices

### Refactoring (`refactor`)
Emphasize: What changed, behavior preservation, benefits

### Small Changes
Keep brief - subject only if self-explanatory

**See references/commit-examples.md for detailed examples of each type**

---

## Top Anti-Patterns

❌ **Generic descriptions**: "update code", "fix bug"
→ Be specific: "add name filtering", "prevent race condition"

❌ **List files, not logic**: "Update BrandsController.ts"
→ Describe function: "Add name filtering to brands endpoint"

❌ **CRITICAL: Mixing refactoring with features**: Structure changes + new functionality in one commit
→ **Split**: 1) refactor commit (file moves/renames), 2) feature commit (new functionality)

❌ **Mixing features with behavior changes**: New filter + changed default sort order
→ **Split**: 1) add filter feature, 2) change default sort behavior

❌ **Multiple unrelated changes**: Feature + bugfix + deps in one commit
→ Split into focused commits

❌ **Missing "why"**: "Move validation to middleware" (no context)
→ Add reason: "Reduces duplication across 8 controllers"

**See references/commit-examples.md for more anti-patterns with examples**

---

## Variation Guidelines

Adapt to context:
- **Bugfixes**: More "why" (root cause)
- **Features**: Clear capability description
- **Large changes**: More bullets + context
- **Small fixes**: Brief, subject-only
- **Refactorings**: Explicit "No behavior change" statement

**Critical**: When in doubt about atomicity, **prefer splitting** over combining.

Avoid identical structure for every commit.

---

## Execution Format

**For single atomic change (autonomous):**

Execute the commit immediately without user interaction:

```bash
git commit -m "subject" -m "body"
```

**For multiple atomic changes:**

Present the proposed sequence to the user:

```
I've detected multiple atomic changes. Proposed commit sequence:

---
1. [Generated commit subject: tag #ISSUE - module: description]

   Files:
   - path/to/file1.ts
   - path/to/file2.ts
   - path/to/file3.ts

   Type: [REFACTORING/FEATURE/BEHAVIOR CHANGE/etc]

---
2. [Generated commit subject: tag #ISSUE - module: description]

   Files:
   - path/to/fileA.ts
   - path/to/fileB.ts

   Type: [REFACTORING/FEATURE/BEHAVIOR CHANGE/etc]

---
Rationale: [Why split is necessary - revertibility, independence, domain separation]

Type 'all' to combine everything into one single commit or 'manually' to finish the skill task
```

**CRITICAL formatting rules:**
- Show actual generated subject line (e.g., "refactor #82306 - brands: align module structure"), NOT generic descriptions
- **List ALL affected file paths** as bulleted items under "Files:" for each commit
- Use `---` separators between commits for clarity
- DO NOT show preliminary "Analysis:" section - go directly to "Proposed commit sequence"

**User response handling:**
- **'all'**: Execute single comprehensive commit covering all changes
- **'manually' or anything else**: Stop and output: "Commit work completed. Please create commits manually."

**CRITICAL: Commit message rules:**
- ❌ Thinking/chain-of-thought explanations
- ❌ Any attribution or metadata tags

**The commit message body must NEVER contain:**
- Any metadata or attribution

---

## Remember

**Execution modes:**
- Single atomic change → Autonomous (no questions)
- Multiple atomic changes → Present split with **actual generated commit subjects** → User chooses 'all' or 'manually'

**Split proposal requirements:**
- Show actual commit subjects (e.g., "refactor #82306 - brands: align module structure"), NOT generic descriptions
- List ALL file paths explicitly, NOT summaries (e.g., "DTO moves") or placeholders (e.g., "[list]")
- NO preliminary "Analysis:" section - go directly to "Proposed commit sequence:"

Write for three audiences: issue trackers, future maintainers, code reviewers.

Best commit messages make `git log` a valuable debugging tool, not just timestamps.

**NEVER include Co-Authored-By or any metadata tags in commit messages.**

## When NOT to use

- For safe Git workflow policy, branch strategy, and rollback procedures — use `mb3-git` instead.
- For creating or improving skill documentation structure — use `skill-enhancer` instead.
- For frontmatter/spec validation of this skill — use `skill-validator` instead.

## Related Skills

- `mb3-git` — governs repository-safe git modes, commit policies, and revert rules.
- `skill-enhancer` — audits and patches SKILL.md body sections and interaction model quality.
- `skill-validator` — validates QA gates, frontmatter constraints, and structural compliance.
