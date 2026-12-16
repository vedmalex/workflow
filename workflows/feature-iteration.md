# Feature Iteration Workflow (`feature-iteration`)

> Быстрая резидентная (`resident: true`) итерация по фиче или UI без тяжёлого цикла критика: механические проверки артефактов + финальное одобрение пользователя. Гарды: [GUARDS.md](GUARDS.md), сущности: [ENTITIES.md](ENTITIES.md).

```yaml
id: feature-iteration
version: "1.0.0"
initial: INTAKE
resident: true
state_storage:
  strategy: log-section
  path_pattern: "docs/features/<id>/iteration_log.md"
  section_marker: "workflow_state"
entities:
  - ref: "ENTITIES#artifact-sm"
  - ref: "ENTITIES#task-sm"
states:
  INTAKE: { role: coordinator, artifacts: ["docs/features/<id>/feature_brief.md"] }
  INTAKE_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["artifact-present:feature_brief"]
  ITERATE: { role: implementer, artifacts: ["docs/features/<id>/iteration_log.md"] }
  ITERATE_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["artifact-present:iteration_log"]
  DONE_REVIEW: { role: coordinator }
  DONE_REVIEW_GATE: { onEnter: [resetVerdict], authority: user-approval }
  ARCHIVED: { terminal: false }
events:
  SUBMIT:
    - { from: INTAKE, to: INTAKE_GATE }
    - { from: ITERATE, to: ITERATE_GATE }
    - { from: DONE_REVIEW, to: DONE_REVIEW_GATE }
  ADVANCE:
    - { from: INTAKE_GATE, to: ITERATE, guard: gateAutoChecksPass }
    - { from: INTAKE_GATE, to: ITERATE, guard: gateWaived }
    - { from: INTAKE_GATE, to: ITERATE, guard: gateUserOverridden }
    - { from: ITERATE_GATE, to: DONE_REVIEW, guard: gateAutoChecksPass }
    - { from: ITERATE_GATE, to: DONE_REVIEW, guard: gateWaived }
    - { from: ITERATE_GATE, to: DONE_REVIEW, guard: gateUserOverridden }
    - { from: DONE_REVIEW_GATE, to: ARCHIVED, guard: gateWaived }
    - { from: DONE_REVIEW_GATE, to: ARCHIVED, guard: gateUserApproved }
  REJECT:
    - { from: DONE_REVIEW_GATE, to: ITERATE, guard: gateUserRejected, actions: [countRevise] }
  REOPEN:
    - { from: ARCHIVED, to: ITERATE, actions: [countRevise] }
coverage_map:
  INTAKE: ["docs/features/<id>/feature_brief.md"]
  ITERATE: ["docs/features/<id>/iteration_log.md"]
event_subscriptions:
  - { on_transition: "DONE_REVIEW_GATE->ARCHIVED", target: "ENTITIES#task-sm", event: CLOSE }
```

```mermaid
stateDiagram-v2
    [*] --> INTAKE
    INTAKE --> INTAKE_GATE : SUBMIT
    INTAKE_GATE --> ITERATE : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    ITERATE --> ITERATE_GATE : SUBMIT
    ITERATE_GATE --> DONE_REVIEW : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    DONE_REVIEW --> DONE_REVIEW_GATE : SUBMIT
    DONE_REVIEW_GATE --> ARCHIVED : ADVANCE [gateWaived | gateUserApproved]
    DONE_REVIEW_GATE --> ITERATE : REJECT [gateUserRejected]
    ARCHIVED --> ITERATE : REOPEN
```

## Фазы и артефакты

| Фаза | Роль | Что делаем | Выходной гейт |
|---|---|---|---|
| `INTAKE` | Координатор | Фиксируем краткий бриф фичи и критерии готовности в `feature_brief.md` | `INTAKE_GATE` (`auto`) |
| `ITERATE` | Реализатор | Делаем серию быстрых правок и фиксируем шаги/проверки в `iteration_log.md` | `ITERATE_GATE` (`auto`) |
| `DONE_REVIEW` | Координатор | Показываем результат пользователю для решения «готово / доработать» | `DONE_REVIEW_GATE` (`user-approval`) |
| `ARCHIVED` | Координатор | Фича принята; благодаря `resident: true` может быть переоткрыта событием `REOPEN` | — |
