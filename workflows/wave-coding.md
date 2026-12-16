# Wave Coding Workflow (`wave-coding`)

> Единый источник правды для многоагентной разработки по волнам (исполняется через [`workflow-run`](../skills/workflow-run/SKILL.md)). Гарды: [GUARDS.md](GUARDS.md), сущности: [ENTITIES.md](ENTITIES.md).

```yaml
id: wave-coding
version: "1.0.0"
initial: PREFLIGHT
resident: false
state_storage:
  strategy: inline-frontmatter
  path_pattern: "docs/WAVE<N>_PLAN.md"
  section_marker: "workflow_state"
entities:
  - ref: "ENTITIES#artifact-sm"
  - ref: "ENTITIES#ur-sm"
  - ref: "ENTITIES#plan-item-sm"
  - ref: "ENTITIES#task-sm"
states:
  PREFLIGHT: { role: coordinator, artifacts: [] }
  PLAN:
    role: planner
    skills: ["skills/adversarial-critic-util/SKILL.md"]
    artifacts: ["docs/WAVE<N>_PLAN.md"]
  PLAN_GATE: { onEnter: [resetVerdict], authority: user-approval }
  IMPLEMENT: { role: implementer }
  IMPLEMENT_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["tests-green", "dst-pass-or-na", "zero-warnings"]
  DA_VERIFY:
    role: da_lv
    skills: ["skills/adversarial-verify-util/SKILL.md", "skills/logic-verification/SKILL.md"]
  DA_GATE: { onEnter: [resetVerdict], authority: critic, lens: "Adversarial Verify & Logic Invariants", mode: strict }
  FIX_PLAN: { role: fix_planner }
  INTEGRATE:
    role: coordinator
    skills: ["skills/commit/SKILL.md"]
    artifacts: ["DEVLOG.md"]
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
| `PLAN` | Планировщик | Создание `docs/WAVE<N>_PLAN.md` (см. формат ниже); для значимых планов — [`adversarial-critic-util`](../skills/adversarial-critic-util/SKILL.md) | `PLAN_GATE` (`user-approval`) |
| `IMPLEMENT` | Реализаторы | Параллельные треки (`W<N>-A/B`) с Exclusive File Locks, RED→GREEN + DST | `IMPLEMENT_GATE` (`auto`) |
| `DA_VERIFY` | DA/LV | Независимый [`adversarial-verify-util`](../skills/adversarial-verify-util/SKILL.md) / [`logic-verification`](../skills/logic-verification/SKILL.md) (исполнитель ≠ проверяющий) | `DA_GATE` (`critic`) |
| `FIX_PLAN` | Планировщик исправлений | План ремедиации всех замечаний DA/LV по Rule 2 перед повторным фиксом | `hasContent` |
| `INTEGRATE` | Координатор | Полный прогон, [`commit`](../skills/commit/SKILL.md), `DEVLOG.md`, доки, сброс `wave`/`task` моделей, очистка `$TMPDIR` (Rule 7) | `INTEGRATE_GATE` (`auto`) |

## Правила волны и формат `docs/WAVE<N>_PLAN.md`

- **Plan Gate:** до сохранения и аппрува `docs/WAVE<N>_PLAN.md` запрещено редактировать рабочий код. Перед планом сверьте открытые записи в `RISK_REGISTER.md` и снимите неясности через [`grilling`](../skills/grilling/SKILL.md) / [`research`](../skills/research/SKILL.md).
- **Структура `docs/WAVE<N>_PLAN.md`:** `workflow_state` (`inline-frontmatter`) + **Header** (Status, Scope, `wave`-переопределения моделей) + **Goal & Contracts** + **Tracks (`W<N>-A/B`)** (непересекающиеся Exclusive File Locks, изолированные build/temp-директории в `$TMPDIR`; общие точки интеграции — только у координатора) + **Verification & Risks** (тесты, линтеры, DST по Rule 8).
- **Границы координатора и треков:** субагенты не делают `git commit` и не трогают чужие файлы; координатор не поллит субагентов в цикле (Rule 3) и не пропускает `PLAN_GATE` / `DA_GATE` без явного waiver в `RISK_REGISTER.md`.
