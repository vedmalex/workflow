# Context Pack: Workflow Plugins как машины состояний (из `~/work/agent-skills`)

> **Цель документа:** собрать полную, проверенную по первоисточникам фактуру из `~/work/agent-skills/plugins/workflow-plugins/` и `.plan/workflow-spec/`, достаточную для переиспользования описаний рабочих процессов в виде машин состояний в репозитории [`workflow`](/Users/vedmalex/work/workflow) **без создания исполняемых скриптов и рантайма**.
>
> **Источники:**
> - [`workflow-plugins/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/README.md)
> - [`.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md)
> - [`.plan/workflow-spec/СЛОВАРЬ.md`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/СЛОВАРЬ.md)
> - [`.plan/workflow-spec/statemachine-beta5-переход.md`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/statemachine-beta5-переход.md)
> - [`plugins/_shared/runtime/plugin-contracts/manifest.ts`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-contracts/manifest.ts)
> - [`plugins/_shared/runtime/plugin-loader/types.ts`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-loader/types.ts)
> - [`plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts)
> - [`plugins/workflow-plugins/core-workflow/machines/route-contract.ts`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-contract.ts)
> - Все 9 workflow-плагинов (`plugin.json`, `README.md`, `machines/*.config.ts`), `workflow-builder`, `state-machine-ui/schemas/state-machine.schema.json`, `MB3-WORKFLOW-TOPOLOGY.md`, `MB3-ROUTING-REFERENCE.md`.

---

## 1. Суть идеи, уроки и что забираем без скриптов

### 1.1 Первоначальный замысел (из первоисточников)

По [`СЛОВАРЬ.md:251-270`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/СЛОВАРЬ.md#L251-L270) и [`ЗАМЫСЕЛ-против-ФАКТА.md:113-158`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md#L113-L158):
- **State machine (SM)** — событийный statechart, состояние которого **сериализуется и восстанавливается из файла** (строка или JSON/YAML), благодаря чему сессию можно продолжать без потери контекста.
- **Workflow** — маршрут задачи, описанный машиной состояний (а не двумя конкурирующими механизмами).
- **Гейт = гард на переходе машины** ([`СЛОВАРЬ.md:314-351`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/СЛОВАРЬ.md#L314-L351)): пока гард не выполняется, событие продвижения не меняет состояние — «гейт блокирует» выражается самой машиной, а не внешней проверкой.
- **Один источник правды**: структура процесса, таблица переходов и диаграмма (Mermaid statechart) выводятся из одного описания ([`route-contract.ts:1-46`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-contract.ts#L1-L46)).

### 1.2 Главные грабли `agent-skills`, которые НЕ переносим

1. **Два параллельных способа описания маршрута** (`phase_sequence + gate_policy` у 6 плагинов vs ручные SM у 2 плагинов) + незамкнутый `smConfig`, из-за чего манифест расходился с рантаймом ([`ЗАМЫСЕЛ-против-ФАКТА.md:70-82,156-185`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md#L70-L82)).
2. **Две конфликтующие схемы `plugin.json`** (`PluginManifest` vs `WorkflowPluginManifest`, разные допустимые `authority` гейтов — [`mb3-workflow-builder/SKILL.md:23,106-110,542-567`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/workflow-builder/templates/mb3-workflow-builder/SKILL.md#L542-L567)).
3. **Копирование чужих машин в свой манифест** («наследование» вместо владения/видимости): `coding-workflow` держал 11 побайтовых копий машин `core-workflow` без собственных файлов — исправлено 2026-07-27 правилом «в `machines[]` только то, чем владеешь; видимость через `depends_on`» ([`ЗАМЫСЕЛ-против-ФАКТА.md:268-324`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md#L268-L324)).
4. **Неявные `auto`-гейты без `checks[]`** — в рантайме такой гейт молча пропускал всё ([`route-from-manifest.ts:329-337`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L329-L337)); для бесскриптовой модели правило нужно сделать строгим (**fail-closed**: нет условия ⇒ гард не пропускает, как в [`sm-route-workflow/machines/route-sm.config.ts:127-133`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/machines/route-sm.config.ts#L127-L133)).
5. **Опечатки и рассинхрон в `README.md` vs `plugin.json`** (например, `consultation-workflow` README пишет «один гейт», а в `plugin.json` два; `living-task` README пишет `depends_on: []`, а в `plugin.json` есть `core-workflow`).

### 1.3 Сильные архитектурные паттерны, которые забираем к нам

| Паттерн | Первоисточник | Как работает без скриптов (в Markdown/YAML + скиллы) |
|---|---|---|
| **Разложение фазы на `<PHASE>` + `<PHASE>_GATE`** | [`sm-route-workflow/machines/route-sm.config.ts:11-26`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/machines/route-sm.config.ts#L11-L26), [`route-from-manifest.ts:16-26,382-488`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L382-L488) | Фаза без гейта: `PHASE --ADVANCE--> NEXT`. Фаза с гейтом: `PHASE --SUBMIT--> PHASE_GATE --ADVANCE [guard]--> NEXT (или __EXIT__)`, плюс `REJECT [guard] --> PHASE`. |
| **Три власти гейта (gate authority)** | [`workflow-plugins/README.md:115-153`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/README.md#L115-L153), [`route-from-manifest.ts:65-69,144-182`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L144-L182) | `auto` (проверка наличия артефакта/чеков), `critic` (независимый DA/LV с вердиктом `PROCEED/REVISE/BLOCK`), `user-approval` (явный аппрув человека с атрибуцией и причиной отказа). Необратимые шаги — только `user-approval`. |
| **Freshness anchor (`onEnter: resetVerdict`)** | [`route-sm.config.ts:184-191`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/machines/route-sm.config.ts#L184-L191), [`route-from-manifest.ts:368-371,425-428`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L368-L371) | При входе в `*_GATE` прошлый вердикт/аппрув сбрасывается: старый `PROCEED` с прошлой итерации не может закрыть новый гейт. |
| **Документация живёт на гарде (`GUARD_DOCS`)** | [`route-contract.ts:26-46,193-319`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-contract.ts#L193-L319) | Условие описывается один раз в общем реестре гардов (`что проверяет`, `входные данные`, `при отказе`, `власть`), а процессы ссылаются на имя гарда без копипасты. |
| **Универсальные пути закрытия гейта (priority order)** | [`route-from-manifest.ts:77-81,144-182`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L144-L182), [`statemachine-beta5-переход.md:21-25`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/statemachine-beta5-переход.md#L21-L25) | Упорядоченный список переходов (first-match + lazy guards): основной гард власти → `gateWaived` → `gateUserOverridden` → `gateProvisionalCleared` (для critic). |
| **Владение / Видимость / Использование + явные `overrides`** | [`СЛОВАРЬ.md:62-160`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/СЛОВАРЬ.md#L62-L160), [`manifest.ts:472-539`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-contracts/manifest.ts#L472-L539) | Процесс не копирует чужие SM, а ссылается на них (`owner/machine-id`); модификация базового маршрута — декларативным блоком `overrides` (`replace`, `extend`, `disable`, `prepend`, `append`). |
| **Разделение маршрута и жизненных циклов сущностей** | [`ЗАМЫСЕЛ-против-ФАКТА.md:330-343`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md#L330-L343), [`core-workflow/machines/`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines) | Маршрут (`route-sm`) ведёт фазы задачи; отдельные элементарные SM описывают статусы артефакта (`artifact-sm`), требования (`ur-sm`), пункта плана (`plan-item-sm`), вызова агента (`skill-invocation-sm`), задачи (`task-sm`). |
| **Дополнительные оси конфигурации маршрута** | [`manifest.ts:1014-1080`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-contracts/manifest.ts#L1014-L1080), [`types.ts:131-197`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-loader/types.ts#L131-L197) | `resident` (долгоживущее досье без закрытия), `tier_profiles` (срез фаз и QA по сложности), `mode_by_tier` (`strict`/`advisory`), `phase_preconditions` (обязательные входы фазы), `coverage_map` (обязательные артефакты по затронутым фазам), `reauthor_policy` (стратегия ремедиации). |

---

## 2. Каталог всех 9 workflow-процессов

### 2.1 Сводная матрица

| # | Плагин (`plugin_id`) | Задание маршрута | Фаз | Состояний в выведенной SM* | Гейты по властям | `resident` | `depends_on` | Назначение |
|---|---|---|--:|--:|---|:-:|---|---|
| 1 | `core-workflow` | Тиры + `workflow-route` + 18 SM | — | — | 2 × `mb3-critic` (без `phase`) | нет | `mb3-runtime` | Ядро: библиотека SM, агентов, артефактов, профилей |
| 2 | `coding-workflow` | `phase_sequence` + `tier_profiles` + `overrides` | 9 | 16 (22 ребра) | 7 × `mb3-critic` (6 strict, REFLECT advisory) | нет | `core-workflow` | Канонический цикл разработки кода (`VAN → ARCHIVE`) |
| 3 | `living-task` | `phase_sequence` | 9 | 16 (21 ребро) | 6 × `mb3-critic` + 1 × `user-approval` (`CODE_REVIEW`) | **да** | `core-workflow` | Долгоживущая задача develop-as-you-go |
| 4 | `feature-iteration` | `phase_sequence` | 4 | 7 (6 рёбер) | 2 × `auto` + 1 × `user-approval` | **да** | `[]` | Быстрая итерация по фиче/UI без критика |
| 5 | `sm-route-workflow` | **Чистая SM** (`route-sm`, без `phase_sequence`) | 4 | 7 | 1 × `auto` + 1 × `mb3-critic` + 1 × `user-approval` + `REOPEN` | нет | `core-workflow` | Эталон маршрута, выраженного одной SM с гардами |
| 6 | `consultation-workflow` | `phase_sequence` | 3 | 5 (4 ребра) | 1 × `auto` + 1 × `user-approval` | **да** | `[]` | Досье клиента (задача = клиент, 25 скиллов) |
| 7 | `gv-lesson-prep` | `phase_sequence` + `tier_profiles` | 11 | 20 (19 рёбер) | 6 × `auto` (advisory) + 3 × `user-approval` (strict) | нет | `core-workflow` | Конвейер подготовки учебной лекции |
| 8 | `curator-telegram` | `phase_sequence` | 6 | 11 (10 рёбер) | 4 × `auto` + 1 × `user-approval` (`PUBLISH`) | нет | `core-workflow` | Ведение учебной Telegram-группы |
| 9 | `ops-runbook` | **Чистые SM** (`runbook-sm` + `runbook-checkpoint-sm`) | 3 шага | 6 + 4 | 1 × `auto` completion gate (без `phase`) | нет | `[]` | Пошаговый операционный ранбук / инциденты |

*\* Число состояний/рёбер выведенной SM взято из [`ЗАМЫСЕЛ-против-ФАКТА.md:403-411`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/ЗАМЫСЕЛ-против-ФАКТА.md#L403-L411).*

### 2.2 Детальный разбор каждого процесса

#### 1. `core-workflow`
- **Источники:** [`core-workflow/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/plugin.json), [`core-workflow/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/README.md).
- **Маршрут:** `phase_sequence` отсутствует (`README.md:9-11`); содержит генератор `workflow-route` (`route-from-manifest.ts`, `plugin.json:168`) и `tier_subset: [T0..T5]` (`plugin.json:7`).
- **Машины (`plugin.json:8-177`):** 18 top-level машин (подробно в Разделе 3): 4 сущностные (`artifact-sm`, `ur-sm`, `plan-item-sm`, `skill-invocation-sm`), 3 оркестрационные (`task-sm`, `roadmap-sm`, `lock-sm`), `workflow-route`, `pretool-enforcement-chain` и 9 хук-машин.
- **Подписки (`plugin.json:178-199`):** `task-sm/task_closed → roadmap-sm`, `task-sm/task_started → roadmap-sm`, `hook-session-start/session_ready → roadmap-sm`, `hook-stop/session_checkpoint_written → hook-session-start`.
- **Базовые гейты (`plugin.json:200-313`):** 2 шаблонных критик-гейта (`da-gate-plan-exit` max 3 итерации, `da-gate-implement-exit` max 2 итерации) с полной `kind_to_decision_map` (9 типов находок → `must_block_phase | accept_as_dar | accept_as_iss_debt | accept_as_text_clarification`), `verdict_matrix_per_phase` (`PROCEED` при `max_severity_allowed: LOW`, `ur_coverage_required: [COVERED]`, `block_criteria`) и `lens_spec` (`focus_areas`, `out_of_scope_areas`, `defer_to_future_phase`).
- **`task_kinds` (`plugin.json:1777+`, `README.md:135-148`):** `architecture-design` (T4), `audit` (T2), `roadmap-orchestration` (T3), `general-core` (T2).
- **Профили (`plugin.json:1333-1345`):** `feature_profiles`: `strict` vs `tolerant` (`enforcement`, `provenance`, `cache_sidecars`).
- **Агенты (`plugin.json:339+`):** 17 ролей (`mb3-router`, `mb3-planner`, `mb3-implementer`, `mb3-tester`, `mb3-reviewer`, `mb3-committer`, `mb3-docs-writer`, `mb3-phase-engine`, `mb3-critic`, `mb3-commit`, `mb3-architect`, `mb3-verifier`, `mb3-interviewer`, `mb3-orchestration-intake`, `mb3-smart-executor`, плюс 2 cache-sidecar).

#### 2. `coding-workflow`
- **Источники:** [`coding-workflow/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/coding-workflow/plugin.json), [`coding-workflow/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/coding-workflow/README.md), [`MB3-WORKFLOW-TOPOLOGY.md`](/Users/vedmalex/work/agent-skills/plugins/MB3-WORKFLOW-TOPOLOGY.md).
- **`phase_sequence` (`plugin.json:285-295`):** `VAN → CREATIVE → PLAN → TECH_SPEC → IMPLEMENT → QA → CODE_REVIEW → REFLECT → ARCHIVE`.
- **`tier_profiles` (`plugin.json:296-340`, `MB3-WORKFLOW-TOPOLOGY.md:25-34`):**
  - `T0:trace-only`: `[VAN, IMPLEMENT, ARCHIVE]`, QA `MINIMAL`
  - `T1:patch`: `[VAN, IMPLEMENT, QA, ARCHIVE]`, QA `FAST`
  - `T2:quick`: `[VAN, IMPLEMENT, QA, REFLECT, ARCHIVE]`, QA `FAST`
  - `T3:moderate`: `[VAN, PLAN, IMPLEMENT, QA, REFLECT, ARCHIVE]`, QA `STANDARD`
  - `T4:standard` / `T5:epic`: все 9 фаз, QA `MAX` (для `T5` требуются дочерние задачи)
- **Гейты (`plugin.json:31-283`):** все 7 — `authority: mb3-critic`, `reauthor_policy: {strategy: adaptive, fan_out_threshold: 2, concurrency: 2, worker_model_tier: standard, planner_agent: mb3-planner, aggregator_agent: auto}`:
  1. `CREATIVE`: `Design Integrity`, strict (T1/T2 advisory), blocks=true, `min_tier: T1:patch`
  2. `PLAN`: `Completeness`, strict (T1/T2 advisory), blocks=true, max 3 iter, `lens_ids: [plan-integrity-lens]`
  3. `TECH_SPEC`: `Justification`, strict, blocks=true, `min_tier: T4:standard`
  4. `IMPLEMENT`: `Plan Fidelity`, strict (T1/T2 advisory), blocks=true, max 2 iter, `lens_ids: [code-quality-lens, test-coverage-lens]`
  5. `QA`: `Coverage`, strict (T1/T2 advisory), blocks=true, `min_tier: T1:patch`
  6. `CODE_REVIEW`: `Sustainability`, strict, blocks=true, `min_tier: T4:standard`
  7. `REFLECT`: `Honesty (lessons only)`, **advisory**, `blocks_on_failure: false`, `required: false`, `min_tier: T4:standard` *(важный эмпирический урок TASK-642: строгий критик на REFLECT сжигал 7.5% токенов и пересуживал уже принятую работу)*.
- **`overrides` (`plugin.json:719-784`):** пример расширения фаз по `task_kind` — `feature-add-tech-spec-phase` вставляет `TECH_SPEC` после `PLAN` для `task_kinds: ["feature"]`; пример замены воркера фазы — `coding-implement-worker-example`.
- **Линзы критика (`plugin.json:683-718`):** `plan-integrity-lens`, `code-quality-lens` (`lenses/code-quality.md`), `test-coverage-lens`.
- **Машины:** `machines: []` (`plugin.json:8`); использует машины `core-workflow` через `depends_on`. *Замечание:* `event_subscriptions` (`plugin.json:9-30`) всё ещё дублируют 4 подписки `core-workflow`.

#### 3. `living-task`
- **Источники:** [`living-task/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/living-task/plugin.json), [`living-task/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/living-task/README.md).
- **Свойства:** `resident: true` (`:7`), `interaction_mode: "interactive"` (`:8`), `depends_on: [core-workflow]` (`:189-194`; в `README.md:107` ошибочно указано `[]`), `task_kinds: [living-task-lane]` (`:171-188`).
- **Маршрут (`:115-141`):** те же 9 фаз, что у `coding-workflow` (`T4:standard`, `qa_level: STANDARD`), но **главное отличие** — гейт на выходе `CODE_REVIEW` заменён на `living-task-done-approval` (`authority: user-approval`, `mode: strict`, `blocks: true`, `:19-114`): задача не закрывается без явного «готово» человека.
- **`coverage_map` (`:142-170`):** `plan.md` (`PLAN`), `tech_spec.md` (`TECH_SPEC`), `implementation.md` (`IMPLEMENT`), `qa.md` (`QA`), `route-journey` (`CODE_REVIEW`, без файла).

#### 4. `feature-iteration`
- **Источники:** [`feature-iteration/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/feature-iteration/plugin.json), [`feature-iteration/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/feature-iteration/README.md).
- **Свойства:** `resident: true` (`:7`), `interaction_mode: "interactive"` (`:8`), `depends_on: []` (`:86`), `task_kinds: [feature-iteration-lane]` (`:65-85`).
- **Маршрут (`:44-50`):** `INTAKE → ITERATE → DONE_REVIEW → ARCHIVE` (`T2:feature`, `qa_level: STANDARD`).
- **Гейты (`:13-40`):** ни одного критик-гейта:
  - `INTAKE`: `auto`, blocks=true, `checks: ["artifact-present:feature_brief"]`
  - `ITERATE`: `auto`, blocks=true, `checks: ["artifact-present:iteration_log"]`
  - `DONE_REVIEW`: `user-approval`, strict, blocks=true
- **`coverage_map` (`:51-64`):** `feature_brief.md` (`INTAKE`), `iteration_log.md` (`ITERATE`).

#### 5. `sm-route-workflow` (эталон маршрута одной SM)
- **Источники:** [`sm-route-workflow/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/plugin.json), [`sm-route-workflow/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/README.md), [`sm-route-workflow/machines/route-sm.config.ts`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/sm-route-workflow/machines/route-sm.config.ts).
- **Свойства:** `phase_sequence` отсутствует полностью; `depends_on: [core-workflow]` (`:8-14`); владеет `route-sm` (`:15-25`).
- **Маршрут (состояния и рёбра):**
  ```
  INTAKE ──SUBMIT──▸ INTAKE_GATE ──ADVANCE [gateAutoChecksPass]──▸ BUILD
  BUILD  ──SUBMIT──▸ BUILD_GATE  ──ADVANCE [gateCriticApproved]──▸ REVIEW
                                 ──REJECT  [gateCriticRejected]──▸ BUILD   (/ countRevise)
  REVIEW ──SUBMIT──▸ REVIEW_GATE ──ADVANCE [gateUserApproved]────▸ CLOSED
                                 ──REJECT  [gateUserRejected]────▸ REVIEW  (/ countRevise)
  CLOSED ──REOPEN──▸ BUILD (/ countRevise)
  ```
- **Ключевое нововведение (`plugin.json:26-62`):** каждый гейт в `gate_policy` явно связан с гардом машины полями `guard` и `guard_machine` (`gateAutoChecksPass`, `gateCriticApproved`, `gateUserApproved`).
- **Межмашинные подписки (`:63-74`):** `route-sm/artifact_accepted → artifact-sm`, `artifact-sm/artifact_draft_ready → route-sm`.

#### 6. `consultation-workflow`
- **Источники:** [`consultation-workflow/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/consultation-workflow/plugin.json), [`consultation-workflow/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/consultation-workflow/README.md).
- **Свойства:** `resident: true` (`:7`), `depends_on: []` (`:240`), 25 доменных скиллов (`consult-client` + 24 `jyoti-*`, `:69-195`), `tooling` (MCP + CLI fallback `jyoti`, `:232-239`).
- **Маршрут (`:33-39`):** `INTAKE → ACTIVE → ARCHIVE` (`T2:client`).
- **Гейты (`:12-32`):**
  - `INTAKE`: `auto`, blocks=true, `checks: ["artifact-present:client_profile"]` *(в `README.md:83-106` ошибочно написано «ровно один гейт», хотя на диаграмме `README.md:19-38` и в `plugin.json` их два)*.
  - `ACTIVE`: `user-approval`, strict, blocks=true.
- **`coverage_map` (`:40-68`):** `client_profile.md` (`INTAKE`), `consultation_log.md`, `consultant_notes.md`, `documents.md`, `client_context.md` (`ACTIVE`).

#### 7. `gv-lesson-prep`
- **Источники:** [`gv-lesson-prep/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/gv-lesson-prep/plugin.json), [`gv-lesson-prep/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/gv-lesson-prep/README.md).
- **Свойства:** `depends_on: [core-workflow]` (`:10`), 8 публичных скиллов (`:218-259`), кастомный check `gv-citation-enrich-complete` (`:260-269`).
- **Маршрут (`:11-61`):** 11 фаз: `INTAKE → SOURCE-EXTRACT → TRANSCRIPT-STRUCTURE → PRINT-ASSEMBLY → PROOFREAD → CITATION-ENRICH → HOMEWORK → INFOGRAPHIC-DESC → LECTURE-SPLIT → CURATOR-PACKAGE → ARCHIVE`.
  - `tier_profiles`: `T1:lesson-prep` (сокращённый: `INTAKE, PRINT-ASSEMBLY, HOMEWORK, ARCHIVE`, FAST); `T2:lesson` / `T3:full-lecture` (все 11 фаз, STANDARD).
- **Гейты (`:62-168`):** 6 × `auto` (`blocks: false`, `advisory`, проверки `artifact-present:*` и `gv-citation-enrich-complete`) + 3 × `user-approval` (`blocks: true`, `strict` на `PROOFREAD`, `INFOGRAPHIC-DESC`, `CURATOR-PACKAGE`).
- **`coverage_map` (`:169-217`):** 9 ролей-артефактов (по одному `.md` файлу на каждую промежуточную фазу; `INTAKE` и `ARCHIVE` без ролей).
- **Примечание из `README.md:159-168`:** предусловия входа в фазу (`phase_preconditions`) жили в скилле-интейке; в контракте позже добавлен декларативный `phase_preconditions[]` ([`manifest.ts:1076-1080`](/Users/vedmalex/work/agent-skills/plugins/_shared/runtime/plugin-contracts/manifest.ts#L1076-L1080)).

#### 8. `curator-telegram`
- **Источники:** [`curator-telegram/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/curator-telegram/plugin.json), [`curator-telegram/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/curator-telegram/README.md).
- **Свойства:** `depends_on: [core-workflow]` (`:142`), `skills`: `curator-telegram-intake`, `bs-group-router` (`:111-122`), `tooling` (`telegram-mtproto` + CLI fallback, `:123-141`).
- **Маршрут (`:10-30`):** `INTAKE → GROUP-SETUP → SESSION-CAPTURE → DIALOGUE-STRUCTURE → PUBLISH → ARCHIVE` (`T2:curator`).
- **Гейты (`:31-90`):** 4 × `auto` (`blocks: false`, `strict`: `GROUP-SETUP`, `SESSION-CAPTURE`, `DIALOGUE-STRUCTURE` с `artifact-present:*`, и `ARCHIVE` без `checks`) + 1 × `user-approval` (`blocks: true`, `strict` на `PUBLISH`).
- **`coverage_map` (`:91-110`):** 4 файла (`group_setup.md`, `session_capture.md`, `dialogue_structure.md`, `publish.md`).
- **Урок для Mermaid (`ЗАМЫСЕЛ-против-ФАКТА.md:423-427`):** дефисы в именах фаз (`GROUP-SETUP`, `SOURCE-EXTRACT`) ломают идентификаторы Mermaid — при рендере нужен алиас `state "GROUP-SETUP" as GROUP_SETUP` или `SNAKE_CASE`.

#### 9. `ops-runbook`
- **Источники:** [`ops-runbook/plugin.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/ops-runbook/plugin.json), [`ops-runbook/README.md`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/ops-runbook/README.md), [`ops-runbook/machines/`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/ops-runbook/machines).
- **Свойства:** без `phase_sequence`, `depends_on: []` (`:94`), `task_kinds: [ops-runbook-task]` (`:60-93`, 22 ключевых слова ops/incident/k8s).
- **Машины (`:7-38`):** 2 связанные SM — `runbook-sm` (шаги `IDLE → STEP_1 → STEP_2 → STEP_3 → COMPLETE | FAILED`) и `runbook-checkpoint-sm` (чекпоинт каждого шага `PENDING → IN_PROGRESS → DONE | FAILED`), связанные подписками `checkpoint_done → runbook-sm` и `checkpoint_failed → runbook-sm`.
- **Гейт (`:39-51`):** 1 `ops-runbook-completion-gate` (`auto`, `blocks: false`, без `phase`/`checks`).
- **Артефакт (`:52-59`):** `runbook-execution-log` (JSONL, `[runbookId, step, status, ts]`).

---

## 3. Библиотека элементарных машин состояний (без TS-бойлерплейта)

Все 9 прикладных машин — **плоские (top-level flat)**, без вложенных регионов и `onExit`; используют только `states`, `onEnter`, `events`, `from → to`, `guard` и `onTransition`.

### 3.1 Оркестрационные машины (`core-workflow`)

| Машина (якорь) | `initial` | Состояния (`*` = терминальное) | Переходы `EVENT: from → to [guard] / action` | Контекст и взаимодействия |
|---|---|---|---|---|
| **`task-sm`** ([`task-sm.config.ts:88-120`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/task-sm.config.ts#L88-L120)) | `PENDING` | `PENDING`, `ACTIVE` (`onEnter: onClaimed`), `CLOSED*` (`onClosed`), `HANDED_OFF*` (`onHandedOff`) | `CLAIM: PENDING → ACTIVE`<br>`CLOSE: ACTIVE → CLOSED`<br>`HANDOFF: ACTIVE → HANDED_OFF`<br>`ADVANCE: ACTIVE → ACTIVE / onClaimed` | `taskId, agentId, phase, claimedAt, closedAt, handoffTarget`. Эмитит: `task_started`, `task_closed`, `task_handed_off`. |
| **`roadmap-sm`** ([`roadmap-sm.config.ts:92-148`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/roadmap-sm.config.ts#L92-L148)) | `IDLE` | `IDLE`, `ACTIVE`, `PHASE_COMPLETE` (`onPhaseComplete`), `ARCHIVED` (`onArchived`) | `START_PHASE: IDLE\|PHASE_COMPLETE → ACTIVE / onActivated`<br>`TASK_CLOSED: ACTIVE → ACTIVE / onTaskClosed`<br>`PHASE_COMPLETED: ACTIVE → PHASE_COMPLETE`<br>`ARCHIVE: PHASE_COMPLETE\|ACTIVE → ARCHIVED`<br>`RESET: ARCHIVED → IDLE` | `currentPhase, totalTasksInPhase, closedTasksInPhase`. Слушает `task_closed`; эмитит `roadmap_phase_complete`, `roadmap_archived`. |
| **`lock-sm`** ([`lock-sm.config.ts:125-158`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/lock-sm.config.ts#L125-L158)) | `IDLE` | `IDLE`, `LOCKED` (`onLocked`), `EXPIRED` (`onExpired`) | `ACQUIRE: IDLE → LOCKED`<br>`RELEASE: LOCKED → IDLE / onReleased`<br>`REFRESH: LOCKED → LOCKED / onRefreshed`<br>`EXPIRE: LOCKED → EXPIRED`<br>`ACQUIRE_FROM_EXPIRED: EXPIRED → LOCKED` | `lockId, agentId, ttlMs`. В бесскриптовой модели соответствует Exclusive File Lock трека. |

### 3.2 Сущностные машины (`core-workflow`)

| Машина (якорь) | `initial` | Состояния (`*` = терминальное) | Переходы `EVENT: from → to [guard] / action` | Контекст и чистая логика гардов |
|---|---|---|---|---|
| **`artifact-sm`** ([`artifact-sm.config.ts:110-167`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/artifact-sm.config.ts#L110-L167)) | `ABSENT` | `ABSENT`, `STUB`, `DRAFT`, `UNDER_REVIEW`, `ACCEPTED` | `MATERIALIZE: ABSENT → STUB`<br>`WRITE: STUB\|ABSENT → DRAFT [hasContent]`<br>`WRITE: DRAFT → DRAFT`<br>`SUBMIT_FOR_REVIEW: DRAFT → UNDER_REVIEW`<br>`VERDICT: UNDER_REVIEW → ACCEPTED [verdictApproves]`<br>`VERDICT: UNDER_REVIEW → DRAFT [verdictRejects] / countRevise`<br>`REOPEN: ACCEPTED → DRAFT / countRevise` | `name, taskId, sourceKind, eventCount, lastVerdict, reviseCount`.<br>`hasContent`: `eventCount > 0` (артефакт не пустой).<br>`verdictApproves`: `verdict == PROCEED`.<br>`verdictRejects`: `verdict ∈ {REVISE, BLOCK}`. |
| **`ur-sm`** ([`ur-sm.config.ts:96-153`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/ur-sm.config.ts#L96-L153)) | `CREATED` | `CREATED`, `ACKNOWLEDGED`, `IN_PROGRESS`, `COVERED`, `SUSPENDED`, `CANCELLED*` | `ACKNOWLEDGE: CREATED → ACKNOWLEDGED`<br>`START: ACKNOWLEDGED\|SUSPENDED → IN_PROGRESS`<br>`COVER: IN_PROGRESS → COVERED [hasEvidence]`<br>`REOPEN: COVERED → IN_PROGRESS`<br>`SUSPEND: ACKNOWLEDGED\|IN_PROGRESS → SUSPENDED [hasReason]`<br>`CANCEL: CREATED\|ACKNOWLEDGED\|IN_PROGRESS\|SUSPENDED → CANCELLED [hasReason]` | `urId, taskId, evidence, reason`.<br>`hasEvidence` / `hasReason`: непустая строка.<br>Проекция в отчёт критика (`urStateToEnvelopeStatus:76-91`): `COVERED→COVERED`, `IN_PROGRESS→PARTIAL`, `CREATED\|ACKNOWLEDGED→MISSING`, `SUSPENDED\|CANCELLED→null` (не считается забытым!). |
| **`plan-item-sm`** ([`plan-item-sm.config.ts:75-120`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/plan-item-sm.config.ts#L75-L120)) | `PENDING` | `PENDING`, `BLOCKED`, `IN_PROGRESS`, `DONE`, `CANCELLED*` | `START: PENDING → IN_PROGRESS [dependenciesClear]`<br>`BLOCK: PENDING\|IN_PROGRESS → BLOCKED`<br>`UNBLOCK: BLOCKED → PENDING`<br>`COMPLETE: IN_PROGRESS → DONE [hasEvidence]`<br>`REOPEN: DONE → IN_PROGRESS`<br>`CANCEL: PENDING\|BLOCKED\|IN_PROGRESS → CANCELLED [hasReason]` | `itemId, taskId, blockedBy[], evidence, reason`.<br>`dependenciesClear`: `blockedBy` пуст.<br>`hasEvidence` / `hasReason`: непустая строка. |
| **`skill-invocation-sm`** ([`skill-invocation-sm.config.ts:87-138`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/skill-invocation-sm.config.ts#L87-L138)) | `DECLARED` | `DECLARED`, `LOADED`, `RUNNING`, `RETURNED`, `UNAVAILABLE`, `FAILED` | `LOAD: DECLARED\|UNAVAILABLE → LOADED`<br>`MARK_UNAVAILABLE: DECLARED → UNAVAILABLE [hasReason]`<br>`DISPATCH: LOADED → RUNNING [hasDispatchId]`<br>`RETURN: RUNNING → RETURNED [hasResult]`<br>`FAIL: RUNNING → FAILED`<br>`RESET: RETURNED\|FAILED → LOADED` | `invocableId, kind (skill\|agent), ownerPluginId, dispatchId, result, reason`.<br>Гарды: непустые `dispatchId`, `result`, `reason`. |

### 3.3 Машины ранбука (`ops-runbook`)

| Машина (якорь) | `initial` | Состояния (`*` = терминальное) | Переходы | Контекст |
|---|---|---|---|---|
| **`runbook-sm`** ([`runbook-sm.config.ts:85-129`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/ops-runbook/machines/runbook-sm.config.ts#L85-L129)) | `IDLE` | `IDLE`, `STEP_1`, `STEP_2`, `STEP_3`, `COMPLETE*`, `FAILED*` | `START: IDLE → STEP_1 / onStart`<br>`ADVANCE: STEP_1 → STEP_2 → STEP_3 → COMPLETE`<br>`FAIL: STEP_1\|STEP_2\|STEP_3 → FAILED` | `runbookId, currentStep, startedAt, completedAt, failed, failureReason`. |
| **`runbook-checkpoint-sm`** ([`runbook-checkpoint-sm.config.ts:72-96`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/ops-runbook/machines/runbook-checkpoint-sm.config.ts#L72-L96)) | `PENDING` | `PENDING`, `IN_PROGRESS`, `DONE*`, `FAILED*` | `BEGIN: PENDING → IN_PROGRESS`<br>`COMPLETE: IN_PROGRESS → DONE`<br>`FAIL: IN_PROGRESS → FAILED` | `checkpointId, stepNumber, startedAt, completedAt`. Шлёт `checkpoint_done` / `checkpoint_failed` в `runbook-sm`. |

### 3.4 Хук-машины и `pretool-enforcement-chain` (кратко, вне основного переноса)

В `core-workflow/machines/` также есть 8 `hook-*.config.ts` (`permission-request`, `pre-compact`, `post-compact`, `post-tool`, `session-start`, `stop`, `subagent-stop`, `user-prompt-submit`) и 9-шаговая цепочка `pretool-enforcement-chain` (`IDLE → P_DAFAB → … → P_ARTIFACTDIRECT → ALLOWED | BLOCKED`). Они привязаны к IDE-хукам и MCP-рантайму MB3 и **не нужны** при бесскриптовом переносе; из них полезна только одна концептуальная идея — **fail-closed вычисление гардов** (отсутствующее или неподтверждённое условие всегда трактуется как `BLOCK`, а не `PASS`).

---

## 4. Канонический словарь примитивов для описания процессов БЕЗ скриптов

### 4.1 Единый реестр гардов (`GUARD_DOCS`)

Переносим готовую семантику из [`route-contract.ts:204-319`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-contract.ts#L204-L319) и [`route-from-manifest.ts:144-182`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L144-L182):

| Гард | Власть | Что проверяет | Входные данные (контекст / payload) | При отказе (fail-closed) |
|---|---|---|---|---|
| `gateAutoChecksPass` | `auto` | Все объявленные `checks[]` фазы пройдены (напр. артефакт существует и не пуст) | список пройденных проверок + артефакты фазы | Остаёмся в `*_GATE`. *(У нас: пустой `checks[]` на `auto` запрещён / fail-closed)* |
| `gateCriticApproved` | `critic` | Независимый DA/LV выдал `PROCEED` (у нас: `PASS`, 0 открытых замечаний по Rule 2) | конверт / отчёт ревью текущей итерации | Остаёмся в `*_GATE`; при входе в гейт старый вердикт сброшен (`resetVerdict`) |
| `gateCriticRejected` | `critic` | Вердикт критика `REVISE` или `BLOCK` (у нас: `CONCERNS` / `FAIL`) | конверт / отчёт ревью | `REJECT` не срабатывает; при отсутствии вердикта не проходит ни `ADVANCE`, ни `REJECT` |
| `gateLensCoverage` | `critic` | Покрыты все обязательные линзы гейта (взаимоисключающ с одиночным `gateCriticApproved`) | статусы по списку `lenses[]` | Остаёмся в `*_GATE` до прохождения всех линз |
| `gateUserApproved` | `user-approval` | Пользователь явно одобрил переход, с атрибуцией (`by`) | `{approved: true, by}` | Остаёмся в `*_GATE`; молчаливое/неатрибутированное одобрение не засчитывается |
| `gateUserRejected` | `user-approval` | Пользователь отказал, указав автора и причину (`by`, `reason`) | `{approved: false, by, reason}` | Возврат на доработку без причины не выполняется |
| `gateWaived` | `universal` | Пользователь явно оформил waiver (снятие гейта) с фиксацией в журнале/реестре рисков | `waived: true` + запись причины | Слот неактивен, решение за основным гардом |
| `gateUserOverridden` | `universal` | Break-glass override пользователя с атрибуцией `by` | `{by, reason}` | Слот неактивен |
| `gateProvisionalCleared` | `universal` | Временное закрытие `critic`-гейта при недоступности критика (требует ревалидации до архива) | `{verdict: PROCEED}` | Слот неактивен |
| `hasContent` | `structural` | Артефакт содержит реальный контент (не пустая заглушка) | файл/секции артефакта | Остаётся в `STUB` |
| `hasEvidence` | `structural` | Есть проверяемая ссылка на факт (тест, diff, коммит, раздел) | `evidence` | Требование / пункт плана не переводится в `COVERED` / `DONE` |
| `hasReason` | `structural` | Указана непустая причина снятия / приостановки / недоступности | `reason` | Нельзя отменить/приостановить молча |
| `dependenciesClear` | `structural` | Все блокирующие пункты (`blockedBy`) закрыты | `blockedBy[]` | Пункт плана не стартует |
| `hasDispatchId` / `hasResult` | `structural` | Вызов субагента зарегистрирован / вернул результат | `dispatchId` / `result` | Вызов не стартует / не считается завершённым |
| `verdictApproves` / `verdictRejects` | `critic` | Вердикт по конкретному артефакту `PROCEED` vs `REVISE\|BLOCK` | `artifact.lastVerdict` | Артефакт остаётся в `UNDER_REVIEW` |

### 4.2 Правила выведения маршрута и порядка приоритетов (биекция SM ↔ фазы)

По [`route-from-manifest.ts:144-182,382-488`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-from-manifest.ts#L382-L488), [`route-contract.ts:101-175`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/core-workflow/machines/route-contract.ts#L101-L175) и [`statemachine-beta5-переход.md:21-35`](/Users/vedmalex/work/agent-skills/.plan/workflow-spec/statemachine-beta5-переход.md#L21-L35):
1. **Биективность:** либо процесс описывается **прямо как SM** (предпочтительно — как `sm-route-workflow`), либо из компактного списка фаз + гейтов детерминированно разворачивается в ту же SM:
   - Фаза без гейта → состояние `PHASE` и переход `ADVANCE: PHASE → NEXT_PHASE`.
   - Фаза с гейтом → состояния `PHASE` и `PHASE_GATE (onEnter: resetVerdict)`, переход `SUBMIT: PHASE → PHASE_GATE`, упорядоченный список переходов `ADVANCE: PHASE_GATE → NEXT_PHASE (или __EXIT__) [guard]` и (для `critic` / `user-approval`) переход `REJECT: PHASE_GATE → PHASE [rejectGuard] / countRevise`.
2. **Порядок выбора перехода (приоритет):** переходы из одного состояния по одному событию проверяются сверху вниз (document order, lazy evaluation — первый истинный гард побеждает):
   - `auto`: `gateAutoChecksPass` → `gateWaived` → `gateUserOverridden`
   - `critic`: `gateCriticApproved` (XOR `gateLensCoverage`) → `gateWaived` → `gateUserOverridden` → `gateProvisionalCleared`
   - `user-approval`: `gateWaived` → `gateUserApproved`
3. **Универсальная JSON/YAML-схема SM** (из [`state-machine.schema.json`](/Users/vedmalex/work/agent-skills/plugins/workflow-plugins/state-machine-ui/schemas/state-machine.schema.json) + `manifest.ts`):
   - Обязательные поля машины: `machine_id`, `initial`, `states` (каждое состояние: `type ∈ {atomic, compound, parallel, final}`, `description`, `entry`/`exit`, `on: { EVENT: [{ target, guard, actions, description }] }`).
   - Опциональные поля процесса (из `manifest.ts:940-1131`): `version`, `resident`, `depends_on`, `tier_profiles`, `phase_preconditions`, `coverage_map`, `gate_policy` (с `authority`, `lens`, `mode`, `mode_by_tier`, `reauthor_policy`, `max_correction_iterations`), `event_subscriptions`, `overrides`, `task_kinds`.

### 4.3 Как заменить рантайм и скрипты декларативным исполнением в `workflow`

| Механизм в `agent-skills` (скрипты / TS) | Бесскриптовый эквивалент в `/Users/vedmalex/work/workflow` |
|---|---|
| `plugin.json` + `machines/*.config.ts` | Один декларативный файл процесса (`workflows/<name>.md` с YAML-блоком SM + Mermaid-диаграммой, либо `workflows/<name>.yaml` + описание). Никакого дублирования `phase_sequence` и SM. |
| `mb3-runtime` (`createMachine`, `fireEvent`) | Координатор-агент, следующий правилам скилла (или `WORKFLOW_TEMPLATE.md`): читает текущий снимок состояния, проверяет допустимость события и гарда по таблице переходов, обновляет снимок. |
| `live-jsonl-adapter.ts` (сериализация/восстановление) | Текстовый снимок состояния в Markdown/YAML (например, YAML-блок состояния в шапке `docs/WAVE<N>_PLAN.md` или `docs/STATE.yaml` + запись переходов в `DEVLOG.md`): `{workflow, tier, state, gate_verdict, artifacts, revise_count, updated_at}`. |
| `route-from-manifest.ts` + `route-contract.ts` (генерация таблиц и диаграмм) | Шаблон процесса сразу содержит канонический statechart (Mermaid `stateDiagram-v2`) и таблицу переходов; проверка согласованности (все гарды есть в общем реестре, нет висячих состояний) делается при DA/LV-аудите. |
| `pretool-enforcement-chain` / `manifest-validator.ts` | Правила Plan Gate + Rules 1–9 + независимый DA/LV (`adversarial-critic-util`, `adversarial-verify-util`, `logic-verification`), работающие по принципу fail-closed. |
| `mb3-router` (`mb3-workflow-router-contract.md:5-42`) | Таблица выбора процесса и тира (intent → workflow + tier + профиль) прямо в `AGENTS.md` или маршрутизаторе; при неясности — [`grilling`](/Users/vedmalex/work/workflow/skills/grilling/SKILL.md) (аналог `intake → interview`). |
| `overrides[]` (`manifest.ts:472-539`) | Секция локальных переопределений в `AGENTS.md` проекта (добавить/убрать состояние, сменить authority гейта, привязать роль/модель из матрицы `repo → wave → task`). |
| `event_subscriptions[]` | Декларативная таблица «при переходе X в машине A обновить состояние сущности B» (например, `PLAN_GATE → IMPLEMENT` переводит артефакт `WAVE<N>_PLAN.md` в `ACCEPTED` и пункты плана в `PENDING`). |

---

## 5. Сопоставление с текущим `/Users/vedmalex/work/workflow` и открытые решения

### 5.1 Как наш текущий `Wave Lifecycle` выражается в этой модели

Текущий цикл из [`WORKFLOW_TEMPLATE.md:44-63`](/Users/vedmalex/work/workflow/WORKFLOW_TEMPLATE.md#L44-L63) — это готовая машина состояний `wave-coding-sm` с 3 властями гейтов:

```mermaid
stateDiagram-v2
    [*] --> PREFLIGHT
    PREFLIGHT --> PLAN : ADVANCE [baselineCaptured]
    PLAN --> PLAN_GATE : SUBMIT
    PLAN_GATE --> IMPLEMENT : ADVANCE [gateUserApproved]
    PLAN_GATE --> PLAN : REJECT [gateCriticRejected / gateUserRejected]
    IMPLEMENT --> IMPLEMENT_GATE : SUBMIT
    IMPLEMENT_GATE --> DA_VERIFY : ADVANCE [gateAutoChecksPass]
    DA_VERIFY --> DA_GATE : SUBMIT
    DA_GATE --> INTEGRATE : ADVANCE [gateCriticApproved]
    DA_GATE --> FIX_PLAN : REJECT [gateCriticRejected]
    FIX_PLAN --> IMPLEMENT : ADVANCE [fixPlanReady]
    INTEGRATE --> ARCHIVED : ADVANCE [gateAutoChecksPass]
    ARCHIVED --> [*]
```

- `PLAN_GATE` сочетает `critic` (опционально `adversarial-critic-util` для значимых планов) + `user-approval` (Plan Gate).
- `IMPLEMENT_GATE` = `auto` (тесты GREEN + DST по Rule 8 + 0 warnings).
- `DA_GATE` = `critic` (`adversarial-verify-util` / `logic-verification`, строго `PASS` и 0 открытых замечаний по Rule 2, иначе цикл `FIX_PLAN → IMPLEMENT → DA_VERIFY`).
- `INTEGRATE → ARCHIVED` = `auto` (полный прогон + коммит + `DEVLOG.md` + очистка `$TMPDIR` по Rule 7).

### 5.2 Что вне скоупа (Out of Scope)

- TypeScript/Bun рантайм `mb3-runtime`, сборщики (`build*.ts`), MCP/CLI роутинг и `symmetric_transports`.
- 4 capability-плагина (`workflow-builder`, `state-machine-ui` кодогенератор XState, `testing-support`, `test-fixture-plugin`).
- 8 IDE-специфичных `hook-*.config.ts` и `pretool-enforcement-chain`.
- Содержимое доменных скиллов (`jyoti-*`, `gv-*`, `typeresearcher`) — для переноса процессов нужны только их контракты фаз, гейтов и артефактов.

### 5.3 Открытые развилки для следующего шага (решение пользователя)

1. **Формат хранения процессов у нас:**
   - **A:** Markdown-файлы `workflows/<id>.md` (YAML frontmatter / блок схемы SM + Mermaid `stateDiagram-v2` + таблица гардов и артефактов) — удобно читать и людям, и агентам, 0 парсеров.
   - **B:** Чистые YAML/JSON-спецификации `workflows/<id>.yaml` + общий реестр `workflows/guards.yaml` + общий скилл-интерпретатор.
2. **Сериализация состояния активной задачи/волны:**
   - В шапке `docs/WAVE<N>_PLAN.md` (для волн) / в отдельном `docs/STATE.md` (для `resident`-процессов) / прямо в `DEVLOG.md`.
3. **Набор процессов для первого переноса:**
   - Ядро (`wave-coding` SM + общий реестр гардов + 3–4 сущностные SM: `artifact-sm`, `ur-sm`, `plan-item-sm`) + какие из прикладных маршрутов забираем первыми (`feature-iteration`, `living-task`, `ops-runbook`, `consultation-workflow`, `gv-lesson-prep`, `curator-telegram`)?
4. **Механизм исполнения агентом:**
   - Вынести правила чтения/переходов SM в отдельный скилл (например, `skills/workflow-sm/SKILL.md`) или встроить в `WORKFLOW_TEMPLATE.md`?
