# Resident Dossier Workflow (`dossier`)

> Минимальный не-кодовый резидентный (`resident: true`) процесс-досье: один объект = одна долгоживущая карточка (клиент, исследование, тема, контрагент). Пример стек-агностичного процесса с хранением состояния прямо в файле досье. Гарды: [GUARDS.md](GUARDS.md), сущности: [ENTITIES.md](ENTITIES.md).

```yaml
id: dossier
version: "1.0.0"
initial: INTAKE
resident: true
state_storage:
  strategy: inline-frontmatter
  path_pattern: "docs/dossiers/<id>.md"
  section_marker: "workflow_state"
entities:
  - ref: "ENTITIES#artifact-sm"
  - ref: "ENTITIES#task-sm"
states:
  INTAKE: { role: coordinator, artifacts: ["docs/dossiers/<id>.md"] }
  INTAKE_GATE:
    onEnter: [resetVerdict]
    authority: auto
    checks: ["artifact-present:dossier_profile"]
  ACTIVE: { role: coordinator, artifacts: ["docs/dossiers/<id>.md"] }
  ACTIVE_GATE: { onEnter: [resetVerdict], authority: user-approval }
  ARCHIVED: { terminal: false }
events:
  SUBMIT:
    - { from: INTAKE, to: INTAKE_GATE }
    - { from: ACTIVE, to: ACTIVE_GATE }
  ADVANCE:
    - { from: INTAKE_GATE, to: ACTIVE, guard: gateAutoChecksPass }
    - { from: INTAKE_GATE, to: ACTIVE, guard: gateWaived }
    - { from: INTAKE_GATE, to: ACTIVE, guard: gateUserOverridden }
    - { from: ACTIVE_GATE, to: ARCHIVED, guard: gateWaived }
    - { from: ACTIVE_GATE, to: ARCHIVED, guard: gateUserApproved }
  REJECT:
    - { from: ACTIVE_GATE, to: ACTIVE, guard: gateUserRejected, actions: [countRevise] }
  REOPEN:
    - { from: ARCHIVED, to: ACTIVE, actions: [countRevise] }
coverage_map:
  INTAKE: ["docs/dossiers/<id>.md"]
  ACTIVE: ["docs/dossiers/<id>.md"]
event_subscriptions:
  - { on_transition: "ACTIVE_GATE->ARCHIVED", target: "ENTITIES#task-sm", event: CLOSE }
```

```mermaid
stateDiagram-v2
    [*] --> INTAKE
    INTAKE --> INTAKE_GATE : SUBMIT
    INTAKE_GATE --> ACTIVE : ADVANCE [gateAutoChecksPass | gateWaived | gateUserOverridden]
    ACTIVE --> ACTIVE_GATE : SUBMIT
    ACTIVE_GATE --> ARCHIVED : ADVANCE [gateWaived | gateUserApproved]
    ACTIVE_GATE --> ACTIVE : REJECT [gateUserRejected]
    ARCHIVED --> ACTIVE : REOPEN
```

## Фазы и артефакты

| Фаза | Роль | Что делаем | Выходной гейт |
|---|---|---|---|
| `INTAKE` | Координатор | Создаём `docs/dossiers/<id>.md` с базовым профилем объекта и целями работы | `INTAKE_GATE` (`auto`) |
| `ACTIVE` | Координатор | Ведём регулярные сессии, заметки, решения и ссылки в том же досье без лишних файлов | `ACTIVE_GATE` (`user-approval`) |
| `ARCHIVED` | Координатор | Досье закрыто по явному решению человека; при новом обращении возвращается через `REOPEN` | — |
