# Commit Message Examples and Anti-Patterns

Detailed examples for each commit type with comprehensive anti-pattern analysis.

---

## Workflow Examples

### Scenario: Single Logical Change (Autonomous)

**User invokes skill:** `/commit`

**Skill executes automatically:**
```bash
# Step 1: Auto-stage
git add .

# Step 2: Analyze
git diff --cached
git branch --show-current

# Step 3: Determine it's a single logical change

# Step 4: Execute commit immediately (no user interaction)
git commit -m "feat #82306 - brands: add filtering by name in dashboard" -m "- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept name query parameter
- Show loading state during search"
```

**Result:** Commit created autonomously, user sees only the success message.

---

### Scenario: Multiple Atomic Changes (User Choice)

**User invokes skill:** `/commit`

**Skill detects mixed changes:**
- Refactoring (file structure changes)
- Feature addition (name filtering)
- Behavior change (sort order)

**Skill directly presents (NO preliminary "Analysis:" section):**
```
I've detected multiple atomic changes. Proposed commit sequence:

---
1. refactor #11111 - brands: align module structure with architecture standards

   Files:
   - src/shared/brands/dto/create-brand.dto.ts → src/shared/brands/dto/crud/create-brand.dto.ts
   - src/shared/brands/dto/update-brand.dto.ts → src/shared/brands/dto/crud/update-brand.dto.ts
   - src/shared/brands/dto/brand-list-response.dto.ts → src/shared/brands/dto/response/brand-list-response.dto.ts
   - src/shared/brands/dto/brand-response.dto.ts → src/shared/brands/dto/response/brand-response.dto.ts
   - src/shared/brands/brand.mapper.ts → src/shared/brands/mappers/brand.mapper.ts
   - src/shared/brands/interfaces/brand.interfaces.ts (new)
   - src/shared/brands/interfaces/index.ts (new)
   - src/shared/brands/mappers/index.ts (new)
   - src/shared/brands/brand.service.ts (import path updates)
   - src/modules/admin/brands/admin-brands.controller.ts (import path updates)
   - test/admin-brands/admin-brands-crud.e2e-spec.ts → test/admin-brands/brands-crud.e2e-spec.ts
   - test/admin-brands/brand-logo-draft-deleted.e2e-spec.ts → test/admin-brands/brands-media.e2e-spec.ts

   Type: REFACTORING (no behavior change)

---
2. feat #11111 - brands: add name search filtering to brands list

   Files:
   - src/shared/brands/dto/brand-filters.dto.ts (new)
   - src/shared/brands/brand.service.ts (add filtering logic)
   - src/modules/admin/brands/admin-brands.controller.ts (add filters param)
   - test/admin-brands/brands-crud.e2e-spec.ts (add filter tests)

   Type: FEATURE

---
3. feat #11111 - brands: change default sort to newest first

   Files:
   - src/shared/brands/brand.service.ts (change sort to createdAt DESC)
   - src/shared/brands/stop-words-collection.service.ts (change sort to createdAt DESC)
   - test/admin-brands/brands-crud.e2e-spec.ts (update sort expectations)

   Type: BEHAVIOR CHANGE

---
Rationale:
- Each commit is independently revertible
- Refactoring has no behavior change
- Feature and behavior change are separate concerns

Type 'all' to combine everything into one single commit or 'manually' to finish the skill task
```

---

#### Path A: User responds 'all'

**User responds:** `all`

**Skill executes single comprehensive commit:**
```bash
git commit -m "refactor #11111 - brands: align module structure with architecture standards" -m "- Extract types and interfaces to centralized interfaces/ directory
- Reorganize DTOs into crud/ and response/ subdirectories
- Move mapper to mappers/ directory with barrel exports
- Add name search filtering capability to brands list endpoint
- Change default sort order from name ASC to createdAt DESC (newest first)
- Update E2E tests to verify new filtering and sorting behavior
- Align with stop-words module reference implementation"
```

**Result:** Single commit covering all changes created.

---

#### Path B: User responds 'manually' or anything else

**User responds:** `manually` or `no` or anything except 'all'

**Skill outputs:**
```
Commit work completed. Please create commits manually.
```

**Result:** Skill task finished. User handles commits manually with full control.

---

## Bug Fix Examples

### Example 1: Race Condition Fix

**Good:**
```
fix #91204 - auth: prevent race condition during token refresh

- Add mutex lock around token refresh logic
- Ensure only one refresh request executes at a time
- Clear pending refresh flag after completion

Race condition occurred when multiple requests triggered refresh
simultaneously, causing duplicate token requests and occasional 401 errors.
```

**Why it works:**
- Subject clearly states what was broken
- Bullets show the implementation approach
- Paragraph explains root cause and impact
- Future maintainer understands "why" this code exists

---

### Example 2: Validation Bug

**Good:**
```
fix #88123 - brands: reject invalid brand names in API

- Add validation for minimum 2 character length
- Return 400 with descriptive error message
- Add validation tests for edge cases

Previously accepted single-character names which broke search indexing.
```

**Why it works:**
- Clear what was wrong ("accepted invalid names")
- Shows what validation was added
- Explains downstream impact (search indexing)

---

## Feature Examples

### Example 1: New Functionality

**Good:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter
- Show loading state during search requests
```

**Why it works:**
- Clear user capability ("filtering by name")
- Implementation details without being verbose
- Each bullet is a logical component of the feature

---

### Example 2: UI Enhancement

**Good:**
```
feat #77451 - ui/dashboard: add export to CSV functionality

- Add export button to data table toolbar
- Generate CSV with current filtered data
- Trigger browser download with filename based on date
- Disable button when no data available
```

**Why it works:**
- User-facing capability front and center
- Logical flow of the feature
- Handles edge case (no data)

---

## Refactoring Examples

### Example 1: Extract Logic

**Good:**
```
refactor - api: extract validation logic to middleware

- Create reusable validation middleware for common schemas
- Move validation from controllers to middleware layer
- Update route definitions to use validation middleware

No behavior change. Reduces duplication across 8 controllers
and makes validation rules easier to maintain.
```

**Why it works:**
- Clear "no behavior change" statement
- Explains benefit (reduce duplication)
- Quantifies impact (8 controllers)

---

### Example 2: Simplify Structure

**Good:**
```
refactor - auth: simplify token refresh logic

- Remove redundant null checks (already handled by guard)
- Extract refresh logic to separate method
- Consolidate error handling in single try-catch

Reduces cyclomatic complexity from 12 to 6, making logic easier to follow.
```

**Why it works:**
- Specific improvements listed
- Measurable benefit (complexity metric)
- Clear motivation (easier to follow)

---

## Small Change Examples

### Example 1: Typo Fix

**Good:**
```
fix: correct typo in error message
```

**Why it works:**
- Self-explanatory, no body needed
- Subject tells the whole story

---

### Example 2: Dependency Update

**Good:**
```
chore: update typescript to 5.3.2
```

**Why it works:**
- Simple, clear, no explanation needed

---

## Comprehensive Anti-Patterns

### ❌ Anti-Pattern 1: Generic Descriptions

**Bad:**
```
feat #82306 - brands: update code
fix: fix bug in auth
chore: changes
```

**Why bad:**
- Doesn't answer "what changed"
- Could apply to any commit
- Forces reader to look at diff to understand anything

**Better:**
```
feat #82306 - brands: add filtering by name in dashboard
fix: prevent race condition during token refresh
chore: upgrade dependencies to resolve security vulnerabilities
```

**Principle violated:** Function over implementation - must describe what's accomplished

---

### ❌ Anti-Pattern 2: Listing Files Instead of Logic

**Bad:**
```
feat #82306 - brands: add filtering

- Update BrandsController.ts
- Update BrandsService.ts
- Update brands.routes.ts
- Update brands.module.ts
- Update BrandsDTO.ts
```

**Why bad:**
- Describes implementation detail (which files touched)
- Doesn't explain what was accomplished logically
- Useless for reviewers (they can see files in diff)
- Doesn't help future maintainers understand purpose

**Better:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter
- Show loading state during search
```

**Principle violated:** Function over implementation - describe what changed logically, not which files

---

### ❌ Anti-Pattern 3: Multiple Unrelated Changes

**Bad:**
```
feat #82306 - brands: add filtering and fix auth bug

- Add name filtering to brands list
- Implement search debouncing
- Fix token refresh race condition
- Update auth middleware
- Upgrade axios to 1.6.0
- Fix typo in README
```

**Why bad:**
- Violates "one logical change" principle
- Makes code review harder (reviewer must context-switch)
- Makes git history confusing
- Makes reverting difficult (can't revert feature without reverting bugfix)

**Atomicity test fails:**
- "Could I revert the filtering without reverting the auth fix?" → No
- "Are these changes in the same domain?" → No (brands vs auth vs deps vs docs)

**Better - Split into separate atomic commits:**
```
feat #82306 - brands: add filtering by name in dashboard
fix #91204 - auth: prevent race condition during token refresh
chore: upgrade axios to 1.6.0 for security patch
docs: fix typo in README installation section
```

**Principle violated:** Logical cohesion - one conceptual change per commit

**Atomicity rule:** Each commit should be independently revertible without affecting unrelated functionality

---

### ❌ Anti-Pattern 4: Missing Context for "Why"

**Bad:**
```
refactor - api: extract validation logic

- Move validation to middleware
```

**Why bad:**
- Doesn't explain motivation
- Reader wonders: "Why was this done?"
- No benefit stated
- Could seem like unnecessary churn

**Better:**
```
refactor - api: extract validation logic to middleware

- Create reusable validation middleware for common schemas
- Move validation from controllers to middleware layer
- Update route definitions to use validation middleware

No behavior change. Reduces duplication across 8 controllers
and centralizes validation rules for easier maintenance.
```

**Principle violated:** Context scales with impact - refactorings need "why"

---

### ❌ Anti-Pattern 5: Duplicate or Redundant Bullets

**Bad:**
```
feat #82306 - auth: improve login validation

- Add email validation
- Add validation for email format
- Validate email on submit
- Check if email is valid
- Add email format checking
```

**Why bad:**
- Same change described multiple times
- Wastes reader's time
- Suggests unclear thinking
- Makes body longer without adding information

**Better:**
```
feat #82306 - auth: improve login validation

- Add client-side email format validation
- Show inline error message for invalid input
- Disable submit button while request is pending
```

**Principle violated:** One logical change per bullet - consolidate related changes

---

### ❌ Anti-Pattern 6: Wrong Verb Tense/Mood

**Bad:**
```
feat #82306 - brands: added filtering functionality
fix: fixed the race condition issue
refactor: refactored validation logic
```

**Why bad:**
- Past tense ("added", "fixed") describes history
- Git commit is a directive: "apply this change"
- Inconsistent with conventional commit style

**Better:**
```
feat #82306 - brands: add filtering by name
fix: prevent race condition during token refresh
refactor: extract validation logic to middleware
```

**Format rule:** Imperative mood - complete "This commit will..."

---

### ❌ Anti-Pattern 7: Overly Technical Implementation Details

**Bad:**
```
feat #82306 - brands: add filtering

- Modify BrandsController.getAll() to accept QueryDTO
- Add @Query() decorator to method parameter
- Call brandsService.findWithFilter(query.name)
- Use TypeORM's .where('brand.name LIKE :name')
- Map entities to DTOs using plainToClass()
```

**Why bad:**
- Too deep into implementation
- Doesn't convey user-facing capability
- Reads like code comments, not commit message
- Useful in code, not in git log

**Better:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter
- Show loading state during search
```

**Balance:** Describe functional changes at appropriate abstraction level

---

### ❌ Anti-Pattern 8: No Subject-Body Separation

**Bad:**
```
feat #82306 - brands: add filtering by name in dashboard. Added search input to brands list header. Implemented debounced search with 300ms delay. Updated API endpoint to accept name query parameter.
```

**Why bad:**
- Violates format conventions
- Hard to read (no structure)
- Git tools expect subject line separation
- Loses benefits of bulleted structure

**Better:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter
```

**Format rule:** Blank line after subject, then bulleted body

---

### ❌ Anti-Pattern 9: Mixing Refactoring with Features

**Bad:**
```
refactor #11111 - brands: align module structure with architecture standards

- Extract types and interfaces to centralized interfaces/ directory
- Reorganize DTOs into crud/ and response/ subdirectories
- Move mapper to mappers/ directory with barrel exports
- Add name search filtering capability to brands list endpoint
- Change default sort order from name ASC to createdAt DESC (newest first)
- Update E2E tests to verify new filtering and sorting behavior
- Align with stop-words module reference implementation
```

**Why bad:**
- Mixes **refactoring** (file moves) with **feature addition** (name filtering) with **behavior change** (sort order)
- Impossible to revert one change without affecting others
- Reviewer must context-switch between structure changes and logic changes
- Breaks "one logical change" principle
- If sort order change causes issues, can't revert without losing refactoring work

**Atomicity test fails:**
- "Could I revert the refactoring without affecting the filter?" → No
- "Could I revert the sort change without losing the filter?" → No
- "Are these changes independently testable?" → No

**Better - Split into 3 atomic commits:**

**Commit 1: Refactoring (no behavior change)**
```
refactor #11111 - brands: align module structure with architecture standards

- Extract types and interfaces to centralized interfaces/ directory
- Reorganize DTOs into crud/ and response/ subdirectories
- Move mapper to mappers/ directory with barrel exports
- Add barrel exports for clean imports

No behavior change. Aligns with stop-words module reference implementation.
Makes future features easier to add with consistent structure.
```

**Commit 2: Feature addition**
```
feat #11111 - brands: add name search filtering to brands list

- Add name query parameter to GET /brands endpoint
- Implement case-insensitive substring matching
- Update BrandFilterDto with optional name field
- Add E2E tests for name filtering
```

**Commit 3: Behavior change**
```
feat #11111 - brands: change default sort to newest first

- Change default sort order from name ASC to createdAt DESC
- Show most recently created brands at the top
- Update E2E tests to verify new default sort behavior

Users expect to see newest brands first for better discoverability.
```

**Why better:**
- Each commit is independently revertible
- Refactoring commit proves no behavior change
- Feature can be tested/reviewed separately
- Sort order change has clear justification
- Git history accurately reflects evolution

**Principle:** Never mix file structure changes with functional logic changes

---

### ❌ Anti-Pattern 10: Generic Descriptions and Missing File Paths

**Bad - Generic descriptions:**
```
Proposed commit sequence:

1. Commit 1: Refactoring - File structure reorganization
   Files: [list]
   Type: REFACTORING

2. Commit 2: Feature - Add name search filtering
   Files: [list]
   Type: FEATURE
```

**Why bad:**
- Uses generic descriptions instead of actual commit subjects
- "[list]" is placeholder, not actual file paths
- User can't see what files will be in each commit
- Doesn't follow the project's commit format

**Bad - Vague file descriptions:**
```
Proposed commit sequence:

1. refactor #11111 - brands: align module structure
   Files: DTO moves (crud/, response/), mapper move, test renames
   Type: REFACTORING
```

**Why bad:**
- Summarizes file changes instead of listing actual paths
- User can't verify which specific files go into each commit
- Makes it impossible to manually recreate the commits

**Good - Complete format:**
```
Proposed commit sequence:

---
1. refactor #11111 - brands: align module structure with architecture standards

   Files:
   - src/shared/brands/dto/create-brand.dto.ts → src/shared/brands/dto/crud/create-brand.dto.ts
   - src/shared/brands/dto/update-brand.dto.ts → src/shared/brands/dto/crud/update-brand.dto.ts
   - src/shared/brands/brand.mapper.ts → src/shared/brands/mappers/brand.mapper.ts
   - src/shared/brands/interfaces/brand.interfaces.ts (new)
   - src/shared/brands/brand.service.ts (import updates)

   Type: REFACTORING

---
2. feat #11111 - brands: add name search filtering to brands list

   Files:
   - src/shared/brands/dto/brand-filters.dto.ts (new)
   - src/shared/brands/brand.service.ts (filter logic)
   - src/modules/admin/brands/admin-brands.controller.ts (filters param)
   - test/admin-brands/brands-crud.e2e-spec.ts (filter tests)

   Type: FEATURE
```

**Why better:**
- Shows actual commit subjects following project format
- Lists ALL file paths explicitly
- Shows file moves with `→` arrow notation
- Indicates new files with `(new)` suffix
- User can verify and manually recreate commits if needed

**Rules:**
1. Always generate actual commit subjects in split proposals
2. Always list complete file paths (not summaries)
3. Use `---` separators between commits
4. Show file moves as `old/path → new/path`

---

### ❌ Anti-Pattern 11: Adding Co-Authored-By or Metadata

**Bad:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>
```

**Why bad:**
- Pollutes commit history with unnecessary metadata
- Not part of project's commit message convention
- Adds no value for reviewers or maintainers
- Makes git log harder to read

**Better:**
```
feat #82306 - brands: add filtering by name in dashboard

- Add search input to brands list header
- Implement debounced search with 300ms delay
- Update API endpoint to accept `name` query parameter
```

**CRITICAL RULE:** NEVER add Co-Authored-By or any attribution metadata to commits

---

## Context-Specific Patterns

### Pattern: Bug Fix Needs Root Cause

**Inadequate:**
```
fix #88991 - auth: fix login issue

- Update token refresh logic
```

**Better:**
```
fix #88991 - auth: prevent infinite redirect loop on expired token

- Check token expiry before redirect
- Clear invalid token from storage
- Add logging for debug visibility

Users with expired tokens were caught in redirect loop between
login and dashboard. Now properly clears invalid state.
```

**Why:** Bugs need context - what broke, why, how fix addresses it

---

### Pattern: Feature Needs User Capability

**Inadequate:**
```
feat #77001 - api: add new endpoint

- Create POST /api/users/bulk
- Add validation
- Add tests
```

**Better:**
```
feat #77001 - users: enable bulk user import from CSV

- Add POST /api/users/bulk endpoint accepting multipart/form-data
- Validate CSV format and required fields
- Process uploads in background job for large files
- Return job ID for progress tracking
```

**Why:** Features should emphasize user-facing capability, not just technical implementation

---

### Pattern: Large Refactoring Needs Scope

**Inadequate:**
```
refactor - codebase: improve code quality

- Refactor multiple files
- Update logic
- Fix issues
```

**Better:**
```
refactor - api: standardize error handling across all controllers

- Create centralized error handler middleware
- Convert all controllers to use consistent error format
- Replace try-catch blocks with error handler
- Update error response DTOs to include error codes

No behavior change. Affects 24 controllers. Makes error responses
consistent for frontend consumption and easier to debug.
```

**Why:** Large changes need scope definition and impact quantification

---

## Real-World Scenario Examples

### Scenario: Hotfix in Production

**Context:** Production bug, urgent fix, minimal testing time

**Good:**
```
fix #URGENT - payments: prevent double-charge on retry

- Add idempotency check using transaction ID
- Return existing charge if already processed
- Add transaction ID to payment logs

Critical bug: users retrying failed payments were charged twice.
Idempotency key prevents duplicate charges on retry.
```

**Why:** Urgency + impact in body, clear fix in bullets

---

### Scenario: Long-Running Feature Branch Merge

**Context:** Merging feature branch with many commits

**Good:**
```
feat #82306 - brands: complete brand management overhaul

- Add filtering, sorting, and pagination to brands list
- Implement bulk edit and delete operations
- Add brand import/export (CSV, JSON)
- Create comprehensive E2E test suite
- Update API documentation

This merge brings all brand management features from the
feature/82306-brands-overhaul branch into main. Includes
15 commits squashed for cleaner history.
```

**Why:** Summary of entire feature set, context about branch merge

---

### Scenario: Reverting Previous Commit

**Good:**
```
revert: revert "feat #82306 - brands: add filtering"

This reverts commit abc123def456.

Reverting due to performance regression: filtering on large datasets
causes 10s+ load times. Will re-implement with database indexing.
```

**Why:** Clear what's reverted, reason for revert, plan forward

---

## Summary: Quality Checklist

Before committing, verify:

- [ ] **Subject**: `tag #ISSUE - module: imperative verb phrase`
- [ ] **Specificity**: Describes what changed, not generic
- [ ] **Logic not files**: Functional changes, not file list
- [ ] **Single purpose**: One logical change
- [ ] **No duplicates**: Each bullet is unique
- [ ] **Context**: "Why" included for non-obvious changes
- [ ] **Variation**: Adapted to change type (bug/feat/refactor)
- [ ] **Format**: Blank line after subject, bullets, optional paragraph

If all checked, commit message is publication-ready.
