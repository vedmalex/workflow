---
workflow_state:
  workflow: wave-coding
  version: "1.0.0"
  state: ARCHIVED
  gate_verdict:
    authority: auto
    verdict: PROCEED
    by: coordinator
    at: "2026-12-16T12:38:00+03:00"
  revise_count: 2
  updated_at: "2026-12-16T12:38:00+03:00"
---

# Wave 2 Plan — Declarative State-Machine Workflows (`v1.2.0`)

> **Status:** Completed — DA/LV PASS (0 open findings), v1.2.0  
> **Baseline:** `main` @ `bc5e6dc` (`v1.1.0`, 13 skills, `RISK_REGISTER.md` = 0 open items)  
> **Context Pack:** [`docs/RESEARCH_WORKFLOW_PLUGINS_SM.md`](RESEARCH_WORKFLOW_PLUGINS_SM.md)  
> **Scope:** `workflows/{GUARDS,ENTITIES,wave-coding,feature-iteration,ops-runbook,dossier}.md`, `skills/{workflow-run,workflow-author,wave-workflow}/SKILL.md`, `WORKFLOW_TEMPLATE.md`, `README.md`, `scripts/package.sh`, `AGENTS.md`, `VERSION` (`1.2.0`), `CHANGELOG.md`, `DEVLOG.md`. Retained wave docs (repo-only, excluded from release tarball): `docs/RESEARCH_WORKFLOW_PLUGINS_SM.md`, `docs/WAVE2_PLAN.md`.  
> **Wave Model Overrides:** None — repo matrix in `AGENTS.md` updated (`Планировщик / Архитектор` → `vedmalex` / `gemini-4-neon` `high`).

---

## 1. Goal & Contracts

Ввести в [`workflow`](../README.md) компактный, бесскриптовый механизм декларативных рабочих процессов на базе машин состояний (SM), вынести волновой режим разработки в подключаемый скилл, включить 4 универсальных примера + реестры в релизный архив и поддержать пользовательские / приватные workflow-репозитории (релиз **`v1.2.0`**).

### 1.A Каноническая схема SM и `state_storage` (Frozen Contract)

Каждый файл `workflows/<id>.md` является единственным источником правды (без отдельного `phase_sequence`) и состоит из трёх частей: (1) блок ```` ```yaml ```` по схеме ниже, (2) диаграмма Mermaid `stateDiagram-v2` (валидные идентификаторы `UPPER_SNAKE_CASE`, без голых дефисов), (3) краткая таблица фаз/ролей/артефактов.

```yaml
id: example-workflow          # для основного YAML-блока workflow совпадает с именем файла <id>.md
version: "1.0.0"
resident: false               # true = долгоживущее досье без обязательного закрытия
state_storage:
  strategy: inline-frontmatter # inline-frontmatter | log-section | dedicated-file
  path_pattern: "docs/WAVE<N>_PLAN.md"  # допустимые переменные: <N>, <id>, <date>
  section_marker: "workflow_state"      # ключ YAML frontmatter или заголовок блока для log-section
tiers:                        # опционально: подмножество активных состояний/гейтов по сложности
  T1: { skip_states: [CREATIVE, TECH_SPEC], gate_modes: { PLAN_GATE: advisory } }
entities:                     # ссылки на переиспользуемые сущностные SM (без копирования!)
  - ref: "ENTITIES#artifact-sm"   # формат: <file-stem>#<machine-id> → секция `## <machine-id>` в workflows/<file-stem>.md
  - ref: "ENTITIES#plan-item-sm"
states:
  PLAN: { role: planner, artifacts: ["docs/WAVE<N>_PLAN.md"] }
  PLAN_GATE: { onEnter: [resetVerdict], authority: user-approval, checks: [] }
  IMPLEMENT: { role: implementer }
  ARCHIVED: { terminal: true }
events:
  SUBMIT:
    - { from: PLAN, to: PLAN_GATE }
  ADVANCE:                    # порядок сверху вниз (first-match, lazy guards)
    - { from: PLAN_GATE, to: IMPLEMENT, guard: gateWaived }
    - { from: PLAN_GATE, to: IMPLEMENT, guard: gateUserApproved }
  REJECT:
    - { from: PLAN_GATE, to: PLAN, guard: gateUserRejected, actions: [countRevise] }
coverage_map:                 # обязательные артефакты для затронутых состояний
  PLAN: ["docs/WAVE<N>_PLAN.md"]
event_subscriptions:          # опционально: декларативный каскад в сущностную/связанную SM
  - { on_transition: "PLAN_GATE->IMPLEMENT", target: "ENTITIES#artifact-sm", event: VERDICT }
```

- **Каноническое разрешение ссылок на машины (`entities[].ref` и `event_subscriptions[].target`):**
  - Формат ссылки: `<file-stem>#<machine-id>` (например, `ENTITIES#artifact-sm`, `ENTITIES#plan-item-sm`, или `ops-runbook#runbook-checkpoint-sm` для связанной подмашины в том же файле).
  - Правило идентификатора `id`: основной (верхний) YAML-блок файла workflow имеет `id: <file-stem>`; каждая секция библиотеки (`workflows/ENTITIES.md`) или вспомогательной подмашины (`## <machine-id>` внутри файла workflow) имеет собственный YAML-блок с `id: <machine-id>`, совпадающим с заголовком секции.
  - Ссылка `<file-stem>#<machine-id>` разрешается строго в секцию `## <machine-id>` файла `workflows/<file-stem>.md` с совпадающим `id: <machine-id>`. Если файл, секция или `id` не совпадают — fail-closed ошибка валидации.

- **Разрешение `path_pattern` и запись снимка (`state_storage`):**
  - Переменные (`<N>` — номер волны, `<id>` — slug/ID задачи, `<date>` — `YYYY-MM-DD`) фиксируются при старте задачи и больше не меняются.
  - **`inline-frontmatter`:** снимок хранится в YAML-блоке (ключ `workflow_state`) в шапке основного артефакта задачи (`path_pattern`). При переходе агент обновляет только этот YAML-блок, не трогая тело документа.
  - **`log-section`:** снимок хранится в выделенном блоке `<!-- workflow_state:start --> ... <!-- workflow_state:end -->` в указанном журнале (`path_pattern`).
  - **`dedicated-file`:** снимок хранится целиком в файле `path_pattern` (напр., `docs/runbooks/<id>.state.yaml`).
  - **Единый формат снимка (обязательные поля):**
    ```yaml
    workflow: <id>
    version: "<semver>"
    tier: <tier|default>
    state: <CURRENT_STATE>
    gate_verdict: null        # { authority, verdict, by, reason?, at } — сбрасывается при onEnter: resetVerdict
    revise_count: 0
    updated_at: "<ISO-8601>"
    ```

### 1.B Гарды, Fail-Closed и `overrides`

1. **Ноль новых скриптов:** единственная правка в `scripts/` — добавить `workflows` в [`scripts/package.sh`](../scripts/package.sh).
2. **Централизованный реестр гардов (`workflows/GUARDS.md`):** единственное место документации 17 канонических гардов (`gateAutoChecksPass`, `gateCriticApproved`, `gateCriticRejected`, `gateLensCoverage`, `gateUserApproved`, `gateUserRejected`, `gateWaived`, `gateUserOverridden`, `gateProvisionalCleared`, `hasContent`, `hasEvidence`, `hasReason`, `dependenciesClear`, `hasDispatchId`, `hasResult`, `verdictApproves`, `verdictRejects`) с полями: `власть`, `что проверяет`, `входные данные`, `при отказе`. Каждый `guard` в `workflows/*.md` обязан быть описан в `workflows/GUARDS.md`.
3. **Strict Fail-Closed & Freshness Anchor:**
   - Отсутствующее условие, пустой `checks[]` на `auto`-гейте, просроченный/отсутствующий вердикт или `user-approval` без `by` (и `reason` при отказе) **всегда блокируют переход**.
   - Каждая фаза с гейтом раскладывается на `<PHASE>` и `<PHASE>_GATE` с `onEnter: [resetVerdict]`.
   - Приоритет слотов `ADVANCE` (сверху вниз, first-match):
     - `auto`: `gateAutoChecksPass` → `gateWaived` → `gateUserOverridden`
     - `critic`: `gateCriticApproved` (XOR `gateLensCoverage`) → `gateWaived` → `gateUserOverridden` → `gateProvisionalCleared`
     - `user-approval`: `gateWaived` → `gateUserApproved`
4. **Контракт `overrides` (разрешение и конфликты):**
   - Upstream-файлы в `workflows/` не редактируются напрямую. Локальные правки задаются либо в производном файле `workflows/<local>.md` (с полем `extends: <upstream-id>`), либо в секции `overrides` в `AGENTS.md`.
   - Каждая запись `override` обязана указать: `target_workflow`, `target_kind` (`state | gate | transition | role`), `target_id`, `mode` (`replace | extend | disable | prepend | append`), опционально `precedence` (целое число, выше побеждает).
   - **Порядок приоритета (от высшего к низшему):** явный запрос пользователя (`task`) → `workflows/<local>.md` (`extends`) → `AGENTS.md` (`overrides[]`) → upstream `workflows/<id>.md`.
   - **Правило коллизий (fail-closed):** если два источника одного уровня переопределяют один и тот же `(target_workflow, target_kind, target_id)` без различимого `precedence` — агент **блокирует запуск и спрашивает пользователя** (никаких молчаливых перезаписей).

### 1.C Скиллы, `WORKFLOW_TEMPLATE.md` и приватные репо

1. **Три новых независимых скилла (13 → 16):**
   - `skills/workflow-run/SKILL.md` — запуск и ведение любого SM-процесса (чтение/запись снимка по `state_storage`, разрешение `overrides`, fail-closed гарды, восстановление после компакции/рестарта).
   - `skills/workflow-author/SKILL.md` — создание, валидация графа/гардов и перенос SM-процессов без скриптов (в т.ч. миграция личных процессов в приватный репо).
   - `skills/wave-workflow/SKILL.md` — вынесенный волновой режим многоагентной разработки (Step 1–5, треки `W<N>-A/B`, Exclusive File Locks, RED→GREEN+DST, замкнутый DA/LV-цикл) в паре с `workflows/wave-coding.md` и `skills/wave-plan/SKILL.md`.
2. **Обратная совместимость `WORKFLOW_TEMPLATE.md` (`v1.1.0 → v1.2.0`):**
   - В `WORKFLOW_TEMPLATE.md` сохраняются: Ролевая модель и политика моделей (`repo → wave → task`, Rule 9), Rules 1–9, Plan Gate, структура проекта (добавляется `workflows/`), каталог 16 скиллов и Self-Update Protocol.
   - Раздел 3 описывает подключение SM-процессов из `workflows/` и явно указывает `skills/wave-workflow/SKILL.md` + `workflows/wave-coding.md` как стандартный волновой цикл (сохраняя преемственность Step 1–5 для всех проектов на `v1.1.0`).
3. **Self-Update Protocol и приватные репозитории (коллизии и доверие):**
   - Раздел 6 `WORKFLOW_TEMPLATE.md` поддерживает базовый `Workflow: <url> | version: <ver>` и опциональные `Custom Workflows: <private-git-url> | ref: <tag|commit|branch>` (рекомендуется неизменяемый `tag` или SHA коммита; для ветки — обязательный просмотр `diff -u` перед применением).
   - Клонирование выполняется строго через `git -c core.hooksPath=/dev/null clone` в `$TMPDIR` (Rule 7).
   - **Разрешение коллизий файлов:** если файл присутствует одновременно локально и в обновляемом источнике (или конфликтует между базовым и приватным источником) с разным содержимым — **никогда не перезаписывать молча**: показать `diff -u`, предложить перенести проектные правки в `AGENTS.md` (`overrides`) либо явно выбрать версию с подтверждением пользователя. Файлы, отсутствующие в источнике, локально не удаляются.
   - В `README.md` добавляется компактный гайд «Свои workflow и приватный репозиторий». Личные доменные процессы из `agent-skills` в публичный репо не включаются.

---

## 2. Tracks, Dependencies & Exclusive File Locks

Граф зависимостей: **`W2-A` → (`W2-B` ∥ `W2-C`) → `W2-D` → `W2-E1` (packaging/meta) → Step 4 DA/LV → `W2-E2` (DEVLOG/commit)**.

| Track | Роль / Модель (`AGENTS.md`) | Зависит от | Exclusive File Locks | Цель |
|---|---|---|---|---|
| **`W2-A`** | Реализатор (`vedmalex` / `gemini-4-neon` `high`) | — | `workflows/GUARDS.md`, `workflows/ENTITIES.md` | Создать реестр 17 гардов и библиотеку 4 сущностных SM (`artifact-sm`, `ur-sm`, `plan-item-sm`, `task-sm` + `urStateToEnvelopeStatus`) строго по §1.A–1.B. |
| **`W2-B`** | Реализатор (`vedmalex` / `gemini-4-neon` `high`) | **`W2-A`** | `workflows/wave-coding.md`, `workflows/feature-iteration.md`, `workflows/ops-runbook.md`, `workflows/dossier.md` | Создать 4 эталонных SM-процесса, ссылаясь на конкретные имена из `W2-A` (`GUARDS.md`, `ENTITIES.md`) и соблюдая 3 стратегии `state_storage`. |
| **`W2-C`** | Реализатор (`vedmalex` / `gemini-4-neon` `high`) | **`W2-A`** | `skills/workflow-run/SKILL.md`, `skills/workflow-author/SKILL.md`, `skills/wave-workflow/SKILL.md` | Создать 3 независимых скилла с точными ссылками на схему §1.A, `GUARDS.md`, `ENTITIES.md`, `overrides` и правила fail-closed. |
| **`W2-D`** | Документация (`pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214`) | **`W2-B`, `W2-C`** | `WORKFLOW_TEMPLATE.md`, `README.md` | Обновить `WORKFLOW_TEMPLATE.md` (модульное ядро + 16 скиллов + `workflows/` + multi-source Self-Update) и `README.md` (обзор SM, гайд по приватным репо). |
| **`W2-E1`** | Координатор | **`W2-D`** (до Step 4 DA/LV) | `scripts/package.sh`, `AGENTS.md`, `VERSION`, `CHANGELOG.md` | В `scripts/package.sh` добавить `workflows` в список аргументов `tar` (после `skills`), обновить `AGENTS.md` (`16` скиллов, `workflows/`, Quality Gates, `version: 1.2.0`), поднять `VERSION` до `1.2.0`, оформить `CHANGELOG.md`; затем прогнать все Quality Gates §3 до запуска DA/LV. |
| **`W2-E2`** | Координатор | **DA/LV `PASS`** | `DEVLOG.md`, `RISK_REGISTER.md` | После чистого DA/LV `PASS`: запись в `DEVLOG.md` (и `RISK_REGISTER.md`, если нужно), финальная очистка `$TMPDIR` (Rule 7) и атомарный коммит. |

- **Temp-директория (Rule 7):** `${TMPDIR:-/tmp}/workflow_w2_pkg_check` (создаётся для сборки и распаковки архива, удаляется до закрытия волны).

---

## 3. Acceptance, Compactness Budget & Verification

### Бюджет компактности (защита от раздувания контекста)
- `skills/{workflow-run,workflow-author,wave-workflow}/SKILL.md`: **≤ 80 строк** каждый.
- `workflows/{wave-coding,feature-iteration,ops-runbook,dossier}.md`: **≤ 120 строк** каждый.
- `workflows/GUARDS.md`: **≤ 90 строк**; `workflows/ENTITIES.md`: **≤ 140 строк**.
- `WORKFLOW_TEMPLATE.md`: **≤ 135 строк** (сопоставимо с текущими 116 строками).

### Quality Gates (Step 3 и Step 5)
1. **Синтаксис скриптов:** `bash -n scripts/package.sh scripts/release.sh` → `exit 0`.
2. **Упаковка и проверка распакованного архива (Rule 7):**
   - `./scripts/package.sh "${TMPDIR:-/tmp}/workflow_w2_pkg_check"`
   - `tar -tzf "${TMPDIR:-/tmp}/workflow_w2_pkg_check/workflow-v1.2.0.tar.gz"` содержит `VERSION`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, все 16 `skills/*/SKILL.md` и все 6 `workflows/*.md` (и 0 `.DS_Store`, `._*`, `docs/`, личных процессов).
   - `cd "${TMPDIR:-/tmp}/workflow_w2_pkg_check" && shasum -a 256 -c SHA256SUMS` → `OK`.
   - Распаковать архив в `${TMPDIR:-/tmp}/workflow_w2_pkg_check/unpacked` и проверить, что **все относительные markdown-ссылки внутри распакованного архива** (`WORKFLOW_TEMPLATE.md`, `workflows/*.md`, `skills/*/SKILL.md`) ведут на реально существующие внутри архива файлы (0 битых ссылок на `docs/` или невошедшие файлы).
   - Удалить `${TMPDIR:-/tmp}/workflow_w2_pkg_check` и проверить `df -h`.
3. **Symlinks & SM-инварианты:**
   - `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills` (все 16 скиллов доступны).
   - Каждый `guard` из всех `workflows/*.md` присутствует в `workflows/GUARDS.md` (0 недокументированных гардов).
   - Все `*_GATE` состояния содержат `onEnter: [resetVerdict]`; ни один `auto`-гейт не имеет пустого `checks[]`.
   - Все диаграммы Mermaid `stateDiagram-v2` валидны (без голых дефисов) и соответствуют своему `yaml`-блоку.
4. **Обратная совместимость `v1.1.0 → v1.2.0`:**
   - Чек-лист сверки: в `WORKFLOW_TEMPLATE.md` на месте Rules 1–9, ролевая/модельная политика (Rule 9), Plan Gate, и все ссылки на волновой цикл Step 1–5 явно разрешаются в `skills/wave-workflow/SKILL.md` + `workflows/wave-coding.md`.
   - Согласованы версия `1.2.0`, счётчики (`16` скиллов, `6` файлов в `workflows/`) в `VERSION`, `CHANGELOG.md`, `AGENTS.md`, `README.md`, `WORKFLOW_TEMPLATE.md`.
5. **DST (Rule 8):** `DST: N/A (markdown/docs & packaging scripts only)`.
6. **Независимый DA/LV (`codex` / `gpt-6-luna`, `high`):**
   - Pre-code `adversarial-critic-util` → `PASS` (0 открытых замечаний) до аппрува пользователя.
   - Post-code `adversarial-verify-util` + `logic-verification` → `PASS` (0 открытых замечаний по Rule 2).

### Risks & Mitigations
- **Риск 1 — Несовместимость при обновлении с `v1.1.0`:** митигировано явным чек-листом совместимости в §3.4 и сохранением Rules 1–9 / Plan Gate в `WORKFLOW_TEMPLATE.md`.
- **Риск 2 — Битые ссылки внутри релизного архива:** митигировано обязательной проверкой ссылок из распакованного архива в `$TMPDIR` (§3.2).
- **Риск 3 — Коллизии и небезопасные хуки при обновлении из приватных репо:** митигировано `git -c core.hooksPath=/dev/null`, запретом молчаливых перезаписей (`diff -u` + подтверждение) и явным приоритетом `overrides` (§1.B, §1.C).
