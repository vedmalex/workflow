# Ops Runbook Workflow (`ops-runbook`)

> Пошаговый операционный ранбук со связанной подмашиной чекпоинтов (`ops-runbook#runbook-checkpoint-sm`). Пример связки двух SM через `event_subscriptions` и стратегии `dedicated-file`. Гарды: [GUARDS.md](GUARDS.md).

```yaml
id: ops-runbook
version: "1.0.0"
initial: IDLE
resident: false
state_storage:
  strategy: dedicated-file
  path_pattern: "docs/runbooks/<id>.state.yaml"
  section_marker: "workflow_state"
entities:
  - ref: "ops-runbook#runbook-checkpoint-sm"
states:
  IDLE: { role: coordinator }
  STEP_1: { role: implementer, skills: ["skills/worker-safety/SKILL.md"], onEnter: [onStepEnter] }
  STEP_2: { role: implementer, onEnter: [onStepEnter] }
  STEP_3: { role: implementer, onEnter: [onStepEnter] }
  COMPLETION_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["all-checkpoints-done", "execution-log-written"]
  COMPLETE: { terminal: true, onEnter: [onComplete] }
  FAILED: { terminal: true, onEnter: [onFail] }
events:
  START:
    - { from: IDLE, to: STEP_1, actions: [onStart] }
  ADVANCE:
    - { from: STEP_1, to: STEP_2, guard: hasEvidence }
    - { from: STEP_2, to: STEP_3, guard: hasEvidence }
    - { from: COMPLETION_GATE, to: COMPLETE, guard: gateAutoChecksPass }
    - { from: COMPLETION_GATE, to: COMPLETE, guard: gateWaived }
    - { from: COMPLETION_GATE, to: COMPLETE, guard: gateUserOverridden }
  SUBMIT:
    - { from: STEP_3, to: COMPLETION_GATE, guard: hasEvidence }
  FAIL:
    - { from: STEP_1, to: FAILED, guard: hasReason }
    - { from: STEP_2, to: FAILED, guard: hasReason }
    - { from: STEP_3, to: FAILED, guard: hasReason }
coverage_map:
  STEP_3: ["docs/runbooks/<id>.state.yaml"]
event_subscriptions:
  - { on_transition: "IDLE->STEP_1", target: "ops-runbook#runbook-checkpoint-sm", event: BEGIN }
  - { on_transition: "STEP_1->STEP_2", target: "ops-runbook#runbook-checkpoint-sm", event: BEGIN }
  - { on_transition: "STEP_2->STEP_3", target: "ops-runbook#runbook-checkpoint-sm", event: BEGIN }
```

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> STEP_1 : START
    STEP_1 --> STEP_2 : ADVANCE [hasEvidence]
    STEP_2 --> STEP_3 : ADVANCE [hasEvidence]
    STEP_3 --> COMPLETION_GATE : SUBMIT [hasEvidence]
    COMPLETION_GATE --> COMPLETE : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    STEP_1 --> FAILED : FAIL [hasReason]
    STEP_2 --> FAILED : FAIL [hasReason]
    STEP_3 --> FAILED : FAIL [hasReason]
    COMPLETE --> [*]
    FAILED --> [*]
```

## runbook-checkpoint-sm

Вспомогательная машина жизненного цикла каждого отдельного шага ранбука (ссылка: `ops-runbook#runbook-checkpoint-sm`).

```yaml
id: runbook-checkpoint-sm
initial: PENDING
states:
  PENDING: {}
  IN_PROGRESS: { onEnter: [onStart] }
  DONE: { terminal: true, onEnter: [onDone] }
  FAILED: { terminal: true, onEnter: [onFailed] }
events:
  BEGIN: [{ from: PENDING, to: IN_PROGRESS }]
  COMPLETE: [{ from: IN_PROGRESS, to: DONE, guard: hasEvidence }]
  FAIL: [{ from: IN_PROGRESS, to: FAILED, guard: hasReason }]
```

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> IN_PROGRESS : BEGIN
    IN_PROGRESS --> DONE : COMPLETE [hasEvidence]
    IN_PROGRESS --> FAILED : FAIL [hasReason]
    DONE --> [*]
    FAILED --> [*]
```

## Шаги и протокол

| Шаг | Действие | Условие перехода |
|---|---|---|
| `STEP_1` (Preflight / Isolation) | Проверка доступа, бэкап, изоляция зоны инцидента (`worker-safety`) | Чекпоинт `DONE` + `hasEvidence` |
| `STEP_2` (Mitigation / Change) | Выполнение операционного изменения с фиксацией команд и вывода | Чекпоинт `DONE` + `hasEvidence` |
| `STEP_3` (Verify / Rollback check) | Подтверждение восстановления и запись итогов в `docs/runbooks/<id>.state.yaml` | `SUBMIT [hasEvidence]` → `COMPLETION_GATE` (`auto`) |
