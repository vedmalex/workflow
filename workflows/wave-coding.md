# Wave Coding Workflow (`wave-coding`)

> Канонический процесс многоагентной разработки по волнам в паре с [`wave-workflow`](../skills/wave-workflow/SKILL.md) и [`wave-plan`](../skills/wave-plan/SKILL.md). Гарды: [GUARDS.md](GUARDS.md), сущности: [ENTITIES.md](ENTITIES.md).

```yaml
id: wave-coding
version: "1.0.0"
initial: PREFLIGHT
resident: false
state_storage:
  strategy: inline-frontmatter
  path_pattern: "docs/WAVE<N>_PLAN.md"   # в T0/T1 без файла плана итог фиксируется в DEVLOG.md
  section_marker: "workflow_state"
tiers:
  T0: { skip_states: [PLAN, PLAN_GATE], bypass: [{ from: PREFLIGHT, to: IMPLEMENT, on: ADVANCE }], gate_modes: { DA_GATE: advisory } }
  T1: { skip_states: [PLAN, PLAN_GATE], bypass: [{ from: PREFLIGHT, to: IMPLEMENT, on: ADVANCE }], gate_modes: { DA_GATE: strict } }
  T2: { skip_states: [], gate_modes: { DA_GATE: strict } }
  T3: { skip_states: [], gate_modes: { DA_GATE: strict } }
  T4: { skip_states: [], gate_modes: { PLAN_GATE: strict, DA_GATE: strict } }
  T5: { skip_states: [], gate_modes: { PLAN_GATE: strict, DA_GATE: strict } }
entities:
  - ref: "ENTITIES#artifact-sm"
  - ref: "ENTITIES#ur-sm"
  - ref: "ENTITIES#plan-item-sm"
  - ref: "ENTITIES#task-sm"
states:
  PREFLIGHT: { role: coordinator, artifacts: [] }
  PLAN: { role: planner, artifacts: ["docs/WAVE<N>_PLAN.md"] }
  PLAN_GATE: { onEnter: [resetVerdict], authority: user-approval }
  IMPLEMENT: { role: implementer }
  IMPLEMENT_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["tests-green", "dst-pass-or-na", "zero-warnings"]
  DA_VERIFY: { role: da_lv }
  DA_GATE: { onEnter: [resetVerdict], authority: critic, lens: "Adversarial Verify & Logic Invariants", mode: strict }
  FIX_PLAN: { role: fix_planner }
  INTEGRATE: { role: coordinator, artifacts: ["DEVLOG.md"] }
  INTEGRATE_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["full-regression-pass", "devlog-updated", "temp-cleaned"]
  ARCHIVED: { terminal: true }
events:
  SUBMIT:
    - { from: PLAN, to: PLAN_GATE }
    - { from: IMPLEMENT, to: IMPLEMENT_GATE }
    - { from: DA_VERIFY, to: DA_GATE }
    - { from: INTEGRATE, to: INTEGRATE_GATE }
  ADVANCE:
    - { from: PREFLIGHT, to: PLAN }
    - { from: PLAN_GATE, to: IMPLEMENT, guard: gateWaived }
    - { from: PLAN_GATE, to: IMPLEMENT, guard: gateUserApproved }
    - { from: IMPLEMENT_GATE, to: DA_VERIFY, guard: gateAutoChecksPass }
    - { from: IMPLEMENT_GATE, to: DA_VERIFY, guard: gateWaived }
    - { from: IMPLEMENT_GATE, to: DA_VERIFY, guard: gateUserOverridden }
    - { from: DA_GATE, to: INTEGRATE, guard: gateCriticApproved }
    - { from: DA_GATE, to: INTEGRATE, guard: gateLensCoverage }
    - { from: DA_GATE, to: INTEGRATE, guard: gateWaived }
    - { from: DA_GATE, to: INTEGRATE, guard: gateUserOverridden }
    - { from: DA_GATE, to: INTEGRATE, guard: gateProvisionalCleared }
    - { from: FIX_PLAN, to: IMPLEMENT, guard: hasContent }
    - { from: INTEGRATE_GATE, to: ARCHIVED, guard: gateAutoChecksPass }
    - { from: INTEGRATE_GATE, to: ARCHIVED, guard: gateWaived }
    - { from: INTEGRATE_GATE, to: ARCHIVED, guard: gateUserOverridden }
  REJECT:
    - { from: PLAN_GATE, to: PLAN, guard: gateCriticRejected, actions: [countRevise] }
    - { from: PLAN_GATE, to: PLAN, guard: gateUserRejected, actions: [countRevise] }
    - { from: DA_GATE, to: FIX_PLAN, guard: gateCriticRejected, actions: [countRevise] }
coverage_map:
  PLAN: ["docs/WAVE<N>_PLAN.md"]
  INTEGRATE: ["DEVLOG.md"]
event_subscriptions:
  - { on_transition: "PLAN_GATE->IMPLEMENT", target: "ENTITIES#artifact-sm", event: VERDICT }
  - { on_transition: "INTEGRATE_GATE->ARCHIVED", target: "ENTITIES#task-sm", event: CLOSE }
```

```mermaid
stateDiagram-v2
    [*] --> PREFLIGHT
    PREFLIGHT --> PLAN : ADVANCE
    PREFLIGHT --> IMPLEMENT : ADVANCE (T0/T1 bypass)
    PLAN --> PLAN_GATE : SUBMIT
    PLAN_GATE --> IMPLEMENT : ADVANCE [gateWaived | gateUserApproved]
    PLAN_GATE --> PLAN : REJECT [gateCriticRejected | gateUserRejected]
    IMPLEMENT --> IMPLEMENT_GATE : SUBMIT
    IMPLEMENT_GATE --> DA_VERIFY : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    DA_VERIFY --> DA_GATE : SUBMIT
    DA_GATE --> INTEGRATE : ADVANCE [gateCriticApproved | gateLensCoverage | gateWaived | gateUserOverridden | gateProvisionalCleared]
    DA_GATE --> FIX_PLAN : REJECT [gateCriticRejected]
    FIX_PLAN --> IMPLEMENT : ADVANCE [hasContent]
    INTEGRATE --> INTEGRATE_GATE : SUBMIT
    INTEGRATE_GATE --> ARCHIVED : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    ARCHIVED --> [*]
```

## Фазы и роли

| Фаза | Роль | Скилл / Действие | Выходной гейт |
|---|---|---|---|
| `PREFLIGHT` | Координатор | Проверка `git status`, `HEAD`, baseline-тестов, номера волны `W<N>` и моделей | — |
| `PLAN` | Планировщик | [`wave-plan`](../skills/wave-plan/SKILL.md) + для `T4/T5` предреализационный `adversarial-critic-util` | `PLAN_GATE` (`user-approval`) |
| `IMPLEMENT` | Реализаторы | [`wave-workflow`](../skills/wave-workflow/SKILL.md): треки с Exclusive File Locks, RED→GREEN + DST | `IMPLEMENT_GATE` (`auto`) |
| `DA_VERIFY` | DA/LV | Независимый `adversarial-verify-util` / `logic-verification` (исполнитель ≠ проверяющий) | `DA_GATE` (`critic`) |
| `FIX_PLAN` | Планировщик исправлений | План ремедиации всех замечаний DA/LV по Rule 2 перед повторным фиксом | `hasContent` |
| `INTEGRATE` | Координатор | Полный прогон, [`commit`](../skills/commit/SKILL.md), `DEVLOG.md`, доки, очистка `$TMPDIR` (Rule 7) | `INTEGRATE_GATE` (`auto`) |
