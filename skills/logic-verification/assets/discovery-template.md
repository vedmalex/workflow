# Lens Discovery Map

**Scope**: `{scope.target}`  
**Discovery Mode**: `{discovery.mode}` (auto | only | off)  

---

## 1. Inventory & Boundaries (§18.2)

- **Entry points / APIs**: `...`
- **State variables & lifecycles**: `...`
- **External side effects & dependencies**: DB writes, network RPCs, message queues, caches.
- **Trust boundaries & actors**: public callers, authenticated tenants, background workers.
- **Clocks, timers & randomness**: wall clocks, TTL, random seeds.
- **Error paths & recovery boundaries**: exception handlers, rollbacks, retry loops.

---

## 2. Lens Cards

### Lens: `{id}` (`catalog` | `custom:<slug>`)
- **Title**: `{title}`
- **Applicability**: `grounded` | `tentative` | `rejected`
- **Evidence / Source Refs**: `file:line` (mandatory for grounded)
- **Target Scope**: `{scope}`
- **Property Question**: What invariant or property must hold here?
- **Related Contracts**: `C-01`, `C-02`
- **Assumptions**:
  - `A-01`: monotonic clock [source: system contract / unknown]
- **Perturbations to Test**:
  - Zero / one / many inputs
  - Reordering of events / concurrent execution
  - Network timeout during partial execution
- **Oracle**: Specification oracle / independent reference model
- **Candidate Methods**: DBC, STATE, PROP
- **Candidate Mechanisms**: `schedule-exploration`, `fault-crash-restart`
- **Selection Decision**: `selected` | `deferred` | `rejected`
- **Reason**: `{reason}`
- **Open Questions / Blockers**: `{open_questions}`

---

## 3. Lens Interactions (§18.2, §18.4)

### Interaction: `{lens_1}` × `{lens_2}`
- **Shared Source / Path**: `path/to/code:L10-L40`
- **Question**: How does perturbation in `{lens_1}` affect the invariants of `{lens_2}`?
- **Scenario**: Specific event sequence sharing state or boundary.
- **Contracts**: `C-01`
- **Selection**: `selected` | `deferred`
- **Reason**: `{reason}`

---

## 4. Discovery Summary & Budget Reconciliation

- **Total Grounded Lenses**: `{count}`
- **Selected Lenses**: `{selected_list}` (capped by DEPTH: quick <= 2, standard <= 4)
- **Selected Interactions**: `{interaction_list}` (capped by DEPTH: quick <= 1, standard <= 2)
- **Deferred Properties**: `{deferred_list}`
- **Execution Policy**: `{execution_policy}`
