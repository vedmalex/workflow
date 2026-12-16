# Библиотека сущностных машин состояний (Entities)

> Переиспользуемые элементарные SM. Рабочие процессы не копируют их, а ссылаются по формату `ENTITIES#<machine-id>`. Все гарды определены в [GUARDS.md](GUARDS.md).

## artifact-sm

Жизненный цикл проектного артефакта (план, спецификация, отчёт, досье).

```yaml
id: artifact-sm
initial: ABSENT
states:
  ABSENT: {}
  STUB: {}
  DRAFT: {}
  UNDER_REVIEW: {}
  ACCEPTED: {}
events:
  MATERIALIZE: [{ from: ABSENT, to: STUB }]
  WRITE:
    - { from: STUB, to: DRAFT, guard: hasContent }
    - { from: ABSENT, to: DRAFT, guard: hasContent }
    - { from: DRAFT, to: DRAFT }
  SUBMIT_FOR_REVIEW: [{ from: DRAFT, to: UNDER_REVIEW }]
  VERDICT:
    - { from: UNDER_REVIEW, to: ACCEPTED, guard: verdictApproves }
    - { from: UNDER_REVIEW, to: DRAFT, guard: verdictRejects, actions: [countRevise] }
  REOPEN: [{ from: ACCEPTED, to: DRAFT, actions: [countRevise] }]
```

## ur-sm

Жизненный цикл требования пользователя (User Requirement).

```yaml
id: ur-sm
initial: CREATED
states:
  CREATED: {}
  ACKNOWLEDGED: {}
  IN_PROGRESS: {}
  COVERED: {}
  SUSPENDED: {}[]
  CANCELLED: { terminal: true }
events:
  ACKNOWLEDGE: [{ from: CREATED, to: ACKNOWLEDGED }]
  START:
    - { from: ACKNOWLEDGED, to: IN_PROGRESS }
    - { from: SUSPENDED, to: IN_PROGRESS }
  COVER: [{ from: IN_PROGRESS, to: COVERED, guard: hasEvidence }]
  REOPEN: [{ from: COVERED, to: IN_PROGRESS }]
  SUSPEND:
    - { from: ACKNOWLEDGED, to: SUSPENDED, guard: hasReason }
    - { from: IN_PROGRESS, to: SUSPENDED, guard: hasReason }
  CANCEL:
    - { from: CREATED, to: CANCELLED, guard: hasReason }
    - { from: ACKNOWLEDGED, to: CANCELLED, guard: hasReason }
    - { from: IN_PROGRESS, to: CANCELLED, guard: hasReason }
    - { from: SUSPENDED, to: CANCELLED, guard: hasReason }
```

**Проекция в отчёт критика (`urStateToEnvelopeStatus`):** `COVERED → COVERED`, `IN_PROGRESS → PARTIAL`, `CREATED | ACKNOWLEDGED → MISSING`, `SUSPENDED | CANCELLED → null` *(осознанно снятое/приостановленное требование не считается забытым)*.

## plan-item-sm

Жизненный цикл пункта плана или трека с зависимостями (`blockedBy[]`).

```yaml
id: plan-item-sm
initial: PENDING
states:
  PENDING: {}
  BLOCKED: {}
  IN_PROGRESS: {}
  DONE: {}
  CANCELLED: { terminal: true }
events:
  START: [{ from: PENDING, to: IN_PROGRESS, guard: dependenciesClear }]
  BLOCK:
    - { from: PENDING, to: BLOCKED }
    - { from: IN_PROGRESS, to: BLOCKED }
  UNBLOCK: [{ from: BLOCKED, to: PENDING }]
  COMPLETE: [{ from: IN_PROGRESS, to: DONE, guard: hasEvidence }]
  REOPEN: [{ from: DONE, to: IN_PROGRESS }]
  CANCEL:
    - { from: PENDING, to: CANCELLED, guard: hasReason }
    - { from: BLOCKED, to: CANCELLED, guard: hasReason }
    - { from: IN_PROGRESS, to: CANCELLED, guard: hasReason }
```

## task-sm

Жизненный цикл задачи (назначение, передача, закрытие).

```yaml
id: task-sm
initial: PENDING
states:
  PENDING: {}
  ACTIVE: { onEnter: [onClaimed] }
  CLOSED: { terminal: true, onEnter: [onClosed] }
  HANDED_OFF: { terminal: true, onEnter: [onHandedOff] }
events:
  CLAIM: [{ from: PENDING, to: ACTIVE }]
  ADVANCE: [{ from: ACTIVE, to: ACTIVE, actions: [onClaimed] }]
  CLOSE: [{ from: ACTIVE, to: CLOSED }]
  HANDOFF: [{ from: ACTIVE, to: HANDED_OFF }]
```
