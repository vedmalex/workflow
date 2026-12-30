# Multi-Agent Wave Workflow & Independent Skills

Переиспользуемый, стек-агностичный шаблон мультиагентной разработки ([`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md)), набор из **16 базовых скиллов** в [`skills/`](skills/), **опциональных (on-demand) скиллов** в [`optional-skills/`](optional-skills/) и **бесскриптовые декларативные рабочие процессы на машинах состояний** в [`workflows/`](workflows/) (**`v1.3.1`**). Проект **не принуждается** к одному жёсткому циклу: любые процессы (включая волновую разработку `workflows/wave-coding.md`) описываются как SM в `workflows/` и исполняются через `workflow-run`.

Возможности репозитория: версионированные релизы (`VERSION` + GitHub Releases), автообновление проектов по простой команде (включая приватные workflow-репозитории), 3-уровневая настройка моделей через [`grilling`](skills/grilling/SKILL.md) и подключение личных/командных процессов без скриптов.

---

## Состав репозитория

- [`VERSION`](VERSION) — текущая SemVer-версия релиза (`1.3.1`).
- [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md) — канонический стандарт рабочего потока: роли и 3-уровневая политика моделей, Rules 1–9, Plan Gate, декларативные SM-процессы (`workflows/`), каталог 16 базовых и опциональных скиллов, структура проекта и Self-Update Protocol с правилами коллизий.
- [`skills/`](skills/) — 16 базовых независимых markdown-скиллов:
  - базовые (12): `adversarial-critic-util`, `adversarial-verify-util`, `commit`, `dst-audit`, `dst-log`, `dst-sim`, `grilling`, `language-runtime-verification`, `logic-verification`, `performance-optimization-util`, `research`, `worker-safety`;
  - SM-процессы и UI/Workflow QA (4): `workflow-run`, `workflow-author`, `actor-workflow-da`, `ui-workflow-qa`.
- [`optional-skills/`](optional-skills/) — опциональные (on-demand) скиллы (`inference-optimisation`, `training-optimisation`): не грузятся в системный контекст по умолчанию, но доступны агентам по каталогу в `WORKFLOW_TEMPLATE.md`, через `states.<PHASE>.skills` или через symlink в `skills/`.
- [`workflows/`](workflows/) — бесскриптовые декларативные SM-процессы (6 файлов): реестры `GUARDS.md`, `ENTITIES.md` и 4 встроенных примера `wave-coding.md`, `feature-iteration.md`, `ops-runbook.md`, `dossier.md`.
- [`CHANGELOG.md`](CHANGELOG.md) — журнал версий и изменений.
- [`scripts/package.sh`](scripts/package.sh), [`scripts/release.sh`](scripts/release.sh) и [`.github/workflows/release.yml`](.github/workflows/release.yml) — упаковка и автоматическая публикация GitHub Release (`workflow-v<VERSION>.tar.gz`, `VERSION`, `SHA256SUMS`) при пуше новой версии в `main`. В архив входят `VERSION`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, `skills/` и `workflows/`.

---

## 1. Инициализация нового проекта

**Суть инициализации:** агент забирает актуальный релиз workflow, раскладывает `WORKFLOW_TEMPLATE.md`, `skills/` и `workflows/` с относительными symlinks, собирает информацию о целевом проекте и формирует `AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md`.

### Вариант A: Инициализация одной командой агенту (из последнего GitHub Release)

Передайте агенту в корне целевого проекта:

```text
Инициализируй этот проект по шаблону workflow из https://github.com/vedmalex/workflow (последний релиз):
1. Во временной папке в $TMPDIR скачай последний релиз (workflow-v<VERSION>.tar.gz и VERSION из GitHub Releases vedmalex/workflow, либо склонируй репозиторий, если релиз недоступен), скопируй WORKFLOW_TEMPLATE.md, skills/ и workflows/ в корень проекта, подключи относительные symlinks (.agents/skills, .claude/skills, .codex/skills -> ../skills) и удали временную папку.
2. Собери всю актуальную информацию о проекте (стек, структура, спецификации/доки, команды сборки/тестов/линтеров, текущий git HEAD и baseline тестов).
3. Сформируй AGENTS.md: зафиксируй строку `Workflow: https://github.com/vedmalex/workflow | version: <VERSION>` (с правилом: при команде «обнови workflow» выполнять Раздел 6 WORKFLOW_TEMPLATE.md), миссию, ссылки на спецификации, Quality Gates, обязательный Plan Gate по `workflows/wave-coding.md` (`docs/WAVE<N>_PLAN.md` до реализации), приоритет локальных скиллов/процессов и согласуй со мной через grilling матрицу моделей уровня репозитория (repo), предварительно опросив доступные модели среды.
4. Создай DEVLOG.md (стартовая запись с baseline: ветка, HEAD, результаты базовых тестов) и RISK_REGISTER.md (единый реестр рисков, out-of-path замечаний и отложенных задач).
5. Определи, нужен ли проекту специализированный DST-харнесс под целевой язык (Rule 8 и skills/dst-sim/SKILL.md), и зафиксируй план его создания или подключения.
```

### Вариант B: Ручное копирование из локального клона + промпт

```bash
# В корне целевого проекта (если репозиторий workflow склонирован рядом, например ../workflow)
cp ../workflow/WORKFLOW_TEMPLATE.md ./WORKFLOW_TEMPLATE.md
cp -R ../workflow/skills ./skills
cp -R ../workflow/workflows ./workflows

mkdir -p .agents .claude .codex
ln -s ../skills .agents/skills
ln -s ../skills .claude/skills
ln -s ../skills .codex/skills
```

После копирования передайте агенту шаги 2–5 из промпта выше (указав версию из `../workflow/VERSION`).

### Результат инициализации

В корне целевого проекта появляются и согласованы между собой:
- `WORKFLOW_TEMPLATE.md`, `skills/` (+ symlinks `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`) и `workflows/`;
- `AGENTS.md` — миссия, строка `Workflow: https://github.com/vedmalex/workflow | version: <VERSION>` (и опционально `Custom Workflows: ...`), роли, матрица моделей уровня `repo`, Quality Gates и ссылки на спецификации;
- `DEVLOG.md` — стартовый baseline;
- `RISK_REGISTER.md` — реестр рисков и вынесенных follow-up задач.

---

## 2. Обновление workflow и применение новых правил

Протокол обновления встроен прямо в Раздел 6 [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md) — отдельный скилл не нужен. В инициализированном проекте достаточно написать агенту короткую команду.

### Промпты для всех вариантов обновления workflow

#### Вариант 1: Быстрая команда на обновление (для уже инициализированного проекта)

```text
Обнови workflow с репозитория по Разделу 6 WORKFLOW_TEMPLATE.md и примени все новые правила к проекту.
```

#### Вариант 2: Только проверить наличие новой версии (без изменений в проекте)

```text
Проверь обновления workflow по Разделу 6 WORKFLOW_TEMPLATE.md: сравни текущую версию в AGENTS.md с последним релизом в репозитории, покажи изменения из CHANGELOG.md и diff WORKFLOW_TEMPLATE.md. В проекте ничего не меняй.
```

#### Вариант 3: Обновить старый (legacy) проект, где в `AGENTS.md` ещё нет строки `Workflow:`

```text
Обнови workflow в этом проекте из последнего релиза https://github.com/vedmalex/workflow:
1. Во временной папке в $TMPDIR скачай последний релиз (workflow-v<VERSION>.tar.gz + VERSION), сравни WORKFLOW_TEMPLATE.md, skills/ и workflows/, обнови WORKFLOW_TEMPLATE.md и upstream-скиллы/процессы (сохранив кастомные скиллы и процессы проекта) и проверь относительные symlinks (.agents/skills, .claude/skills, .codex/skills -> ../skills).
2. Добавь в AGENTS.md строку `Workflow: https://github.com/vedmalex/workflow | version: <VERSION>` и примени все новые правила из WORKFLOW_TEMPLATE.md и CHANGELOG.md, не затирая проектную специфику и текущую матрицу моделей.
3. Удали временную папку в $TMPDIR, запиши обновление в DEVLOG.md и покажи отчёт о применённых правилах.
```

#### Вариант 4: Обновить на конкретную версию (`vX.Y.Z`) или ветку/репозиторий

```text
Обнови workflow в этом проекте до версии <vX.Y.Z> (или из <git-URL>, ветка <ref>) по Разделу 6 WORKFLOW_TEMPLATE.md, примени новые правила к AGENTS.md и проектным файлам и обнови версию в AGENTS.md.
```

#### Вариант 5: Обновить проект, в котором вручную правили `WORKFLOW_TEMPLATE.md`

```text
Обнови workflow по Разделу 6 WORKFLOW_TEMPLATE.md: сначала выдели локальные проектные правки из WORKFLOW_TEMPLATE.md и перенеси их в AGENTS.md, затем обнови WORKFLOW_TEMPLATE.md, скиллы и workflows из последнего релиза и примени новые правила.
```

#### Вариант 6: Обновить приватные/кастомные workflow (см. Раздел 4)

```text
Обнови приватные workflow из репозитория, указанного в `Custom Workflows:` в AGENTS.md, по Разделу 6 WORKFLOW_TEMPLATE.md (клонирование строго через `git -c core.hooksPath=/dev/null clone` в $TMPDIR): покажи `diff -u` по коллизиям, ничего не перезаписывай молча и не удаляй локальные файлы.
```

---

## 3. Декларативные workflow (SM) и два скилла

В `v1.2.0` процессы описываются как **декларативные машины состояний** в `workflows/<id>.md`: единый источник правды — YAML-спецификация + краткая таблица фаз (визуальные диаграммы Mermaid строятся по запросу или выносятся в отдельную документацию `docs/`, не дублируя описание внутри `workflows/`). **Ноль скриптов**, состояние хранится в `state_storage` (`inline-frontmatter`, `log-section` или `dedicated-file`) без лишних артефактов, гарды — fail-closed.

**Как работают два скилла:**

- [`workflow-run`](skills/workflow-run/SKILL.md) — исполняет любой SM-процесс (включая [`workflows/wave-coding.md`](workflows/wave-coding.md)): разрешает `overrides`, загружает и атомарно обновляет снимок состояния по `state_storage`, применяет гарды из `GUARDS.md` (блокирует переход при отсутствующем/просроченном вердикте, пустом `checks[]`, отсутствии `by`/`reason`) и восстанавливается после компакции/рестарта.
- [`workflow-author`](skills/workflow-author/SKILL.md) — создаёт, валидирует и мигрирует процессы без скриптов: YAML-схема, разбиение гейтов на `<PHASE>`/`<PHASE>_GATE` с `onEnter: [resetVerdict]`, ссылки на `ENTITIES.md`, `overrides`/`extends` для кастомизации upstream (и построение Mermaid-диаграммы по запросу).

### Файлы `workflows/` (6)

| Файл | Назначение |
|---|---|
| [`GUARDS.md`](workflows/GUARDS.md) | Централизованный реестр 17 канонических гардов: власть, что проверяет, входные данные, поведение при отказе (fail-closed). |
| [`ENTITIES.md`](workflows/ENTITIES.md) | Переиспользуемые сущностные SM (`artifact-sm`, `ur-sm`, `plan-item-sm`, `task-sm` + `urStateToEnvelopeStatus`), подключаемые по ссылке `<file-stem>#<machine-id>`. |
| [`wave-coding.md`](workflows/wave-coding.md) | Самодостаточный волновой процесс (Plan Gate, формат `WAVE<N>_PLAN.md`, File Locks, RED→GREEN+DST, DA/LV): `PREFLIGHT → PLAN → PLAN_GATE → IMPLEMENT → DA_VERIFY → FIX_PLAN → INTEGRATE → ARCHIVED`, `inline-frontmatter`. |
| [`feature-iteration.md`](workflows/feature-iteration.md) | Резидентная (`resident: true`) быстрая итерация по фиче/UI без тяжёлого критика: `log-section` в `docs/features/<id>/iteration_log.md`. |
| [`ops-runbook.md`](workflows/ops-runbook.md) | Пошаговый операционный ранбук с подмашиной чекпоинтов (`ops-runbook#runbook-checkpoint-sm`), каскадом `event_subscriptions` и `dedicated-file`. |
| [`dossier.md`](workflows/dossier.md) | Резидентное стек-агностичное досье (один объект = одна долгоживущая карточка), состояние в `inline-frontmatter` файла досье. |

### Примеры промптов

**Запустить/продолжить декларативный процесс:**

```text
Запусти workflow feature-iteration для <фича> (скилл workflow-run): загрузи/создай снимок состояния по state_storage, проверь гарды и веди процесс по переходам, не пропуская *_GATE.
```

**Создать новый workflow без скриптов:**

```text
Создай новый декларативный workflow `workflows/<id>.md` через скилл workflow-author: YAML по канонической схеме + таблица фаз (без дублирующего Mermaid), используй гарды из workflows/GUARDS.md (новые сначала опиши там), state_storage без лишних артефактов и пройди fail-closed чек-лист валидации.
```

---

## 4. Свои workflow и приватный репозиторий

Личные и командные процессы (доменные досье, ранбуки, внутренние регламенты) не добавляются в публичный шаблон — они живут в `workflows/` проекта либо в отдельном **приватном git-репозитории**.

### 4.1. Создать или мигрировать личный процесс

1. Опишите процесс через [`workflow-author`](skills/workflow-author/SKILL.md): один файл `workflows/<id>.md` (YAML + таблица фаз, **без скриптов** и дублирующих диаграмм), целевой размер ≤ 120 строк.
2. Задайте `state_storage` без новых артефактов, где возможно (`inline-frontmatter` в основном документе или `log-section` в существующем журнале; `dedicated-file` — только когда отдельный state-файл уместен).
3. Используйте только гарды из [`workflows/GUARDS.md`](workflows/GUARDS.md) (новый переиспользуемый гард сначала документируется там); каждый `*_GATE` — с `onEnter: [resetVerdict]`, каждый `auto`-гейт — с непустым `checks[]`.
4. Привязывайте нужные скиллы явно в `states.<PHASE>.skills` (пути от корня репо) вместо мягких `Related Skills`. Узкие фазовые/доменные скиллы (напр. десятки скиллов одного личного процесса) лучше хранить **вне `skills/`** (например, в `workflows/skills/<name>/SKILL.md`), чтобы они не попадали в системный промпт через symlinks и не тратили контекст до входа в нужную фазу.
5. Кастомизируя upstream-процесс, не редактируйте его напрямую: создайте `workflows/<local>.md` с `extends: <upstream-id>` или секцию `overrides[]` в `AGENTS.md`; при неоднозначной коллизии запуск блокируется (fail-closed).
6. Пройдите чек-лист валидации `workflow-author` (достижимость состояний, наличие гардов, разрешение ссылок `<file-stem>#<machine-id>`, идентификаторы `UPPER_SNAKE_CASE`, валидные относительные ссылки и `states.*.skills`).

### 4.2. Приватный workflow-репозиторий (минимальная структура)

```text
my-workflows/                  # приватный git-репозиторий (доступ по вашим правам)
├── VERSION                    # SemVer вашего набора процессов, напр. 1.0.0
├── workflows/                 # ваши SM-процессы (<id>.md) и скрытые фазовые скиллы
│   ├── my-process.md
│   └── skills/                # опционально: фазовые скиллы (0 токенов вне фазы, путь в states.*.skills)
│       └── my-phase-skill/SKILL.md
└── skills/                    # опционально: только автономные скиллы-точки входа (подключатся через symlinks)
    └── my-entry-skill/SKILL.md
```

- `WORKFLOW_TEMPLATE.md` в приватный репозиторий класть не нужно — он обновляется из публичного `workflow`.
- Процессы приватного репо могут ссылаться на `ENTITIES#*` и гарды публичного `GUARDS.md`; при конфликте имён файлов действует правило коллизий (Раздел 4.4).

### 4.3. Подключение в любом проекте

Добавьте в `AGENTS.md` проекта (рядом с базовой строкой `Workflow:`):

```text
Workflow: https://github.com/vedmalex/workflow | version: 1.2.0
Custom Workflows: git@github.com:<you>/my-workflows.git | ref: v1.0.0
```

- `ref:` — рекомендуется **неизменяемый** `tag` или SHA коммита; для ветки (`ref: main`) обязателен просмотр `diff -u` перед применением.
- Доступ к приватному репо — только вашими существующими git-правами (SSH/токен в среде); секреты в `AGENTS.md` не записываются.
- Процессы из приватного репо запускаются так же, через [`workflow-run`](skills/workflow-run/SKILL.md); приоритет источников: явный запрос пользователя → локальный `workflows/<local>.md` (`extends`) → `AGENTS.md` (`overrides[]`) → upstream → приватный репо (коллизии одного уровня блокируются).

### 4.4. Обновление приватного репозитория (Self-Update Protocol)

1. Координатор читает `Workflow:` и `Custom Workflows:` из `AGENTS.md` и клонирует приватный репозиторий **строго** через `git -c core.hooksPath=/dev/null clone` в `mktemp -d "${TMPDIR:-/tmp}/workflow_update_XXXXXX"` (Rule 7).
2. Синхронизирует `workflows/` (и `skills/`, если есть) **без удаления** локальных/кастомных файлов и без записи временных файлов в рабочую директорию.
3. **Коллизии (fail-closed):** если файл есть и локально, и в источнике (или между upstream и приватным репо) с разным содержимым — **никогда не перезаписывать молча**: показать `diff -u`, перенести проектные правки в `AGENTS.md` (`overrides`) либо заменить только после явного подтверждения пользователя.
4. После применения — удалить временную папку в `$TMPDIR`, записать `v<OLD> → v<NEW>` в `DEVLOG.md`, при запросе сделать атомарный коммит (`commit`). Отдельных скриптов не требуется.

---

## 5. Настройка выбора моделей (`repo` / `wave` / `task`)

Выбор моделей работает по 3-уровневой иерархии (высший приоритет побеждает):

1. **Задача / трек (`task`)** — точечное переопределение на конкретную задачу/трек в запросе или при делегировании (не затрагивает остальные треки и DA/LV, если не указано явно).
2. **Текущая волна (`wave`)** — временное переопределение ролей/скиллов в контексте координатора и заголовке плана волны (сбрасывается при закрытии волны на Step 5).
3. **Репозиторий (`repo`)** — постоянная матрица моделей в `AGENTS.md` (единый источник правды).
4. **Fallback (Rule 9 — без самовольных запусков)** — если модель не задана явно или есть сомнение, какой тир выбрать (простую или сильную), агент **обязан спросить пользователя** (сначала опросив доступные провайдеры/модели среды, напр. `orchestrator_capabilities`, и предложив варианты через короткий [`grilling`](skills/grilling/SKILL.md)).

### Промпты для всех вариантов настройки моделей

#### Вариант 1: Посмотреть текущие активные настройки моделей (все уровни)

```text
Покажи текущую эффективную матрицу моделей для всех ролей и скиллов: что задано на уровне репозитория (AGENTS.md), какие есть переопределения для текущей волны (wave) и для активных задач (task).
```

#### Вариант 2: Подобрать или пересмотреть матрицу моделей для репозитория (`repo`) через `grilling`

```text
Давай пересмотрим матрицу моделей уровня репозитория (repo) через grilling:
1. Сначала опроси доступные в текущей среде провайдеры и модели.
2. Предложи оптимальный пресет по ролям (Координатор, Планировщик, Исследователь, Реализатор, Документация, DA/LV, Планировщик исправлений) по тирам из WORKFLOW_TEMPLATE.md и проведи короткий grilling.
3. После согласования обнови таблицу моделей в AGENTS.md.
```

#### Вариант 3: Точечно поменять модель для роли или скилла на уровне репозитория (`repo`)

```text
Поменяй модель уровня репозитория (repo) в AGENTS.md для роли <роль, напр. DA/LV или Реализатор> (или для скилла <скилл, напр. research>) на <модель> [провайдер: <провайдер>, опции: <напр. reasoningEffort=high>].
```

#### Вариант 4: Подобрать модели на текущую волну (`wave`) через `grilling`

```text
Перед стартом волны W<N> давай настроим модели только для текущей волны (скоуп wave) через grilling: опроси доступные модели среды, предложи пресет под сложность этой волны (экономичный / усиленный), зафиксируй выбранные переопределения в контексте и плане волны W<N>, не меняя AGENTS.md. При закрытии волны сбрось их обратно к настройкам репозитория.
```

#### Вариант 5: Напрямую переопределить модель(и) на текущую волну (`wave`)

```text
На время текущей волны W<N> (скоуп wave) переопредели модель для роли <роль, напр. Реализатор> на <модель> [провайдер: <провайдер>, опции: <...>].
Настройки репозитория в AGENTS.md не меняй; при закрытии волны вернись к дефолтам из AGENTS.md.
```

#### Вариант 6: Переопределить модель для конкретной задачи / трека (`task`)

```text
Для задачи / трека <W<N>-A или описание задачи> (скоуп task) используй модель <модель> [провайдер: <провайдер>, опции: <...>].
Для остальных треков и для независимой проверки DA/LV оставь текущие настройки волны / репозитория.
```

#### Вариант 7: Подобрать модель для конкретной задачи (`task`) через `grilling`

```text
Для этой задачи (скоуп task) помоги выбрать модель через короткий grilling: опроси доступные модели среды, предложи 2–3 варианта под сложность задачи с рекомендацией и примени выбранный только к этой задаче, не меняя настройки волны и AGENTS.md.
```

#### Вариант 8: Сбросить временные переопределения (`wave` и/или `task`)

```text
Сбрось временные переопределения моделей для <текущей волны (wave) | задачи <ID> (task) | всех временных уровней (wave + task)> и вернись к матрице моделей репозитория из AGENTS.md.
```

---

## 6. Каталог скиллов (14)

| Скилл | Когда применять | Назначение |
|---|---|---|
| [`research`](skills/research/SKILL.md) | Сбор контекста (простая модель) | Исследование первоисточников, API и кодовой базы с выдачей Context Pack. |
| [`workflow-run`](skills/workflow-run/SKILL.md) | Любой SM-процесс (`workflows/`) | Запуск/возобновление процесса: снимок по `state_storage`, `overrides`, fail-closed гарды. |
| [`workflow-author`](skills/workflow-author/SKILL.md) | Авторство / миграция процесса | Создание и валидация SM-процесса (YAML, гарды, `state_storage`) без скриптов; диаграммы по запросу. |
| [`grilling`](skills/grilling/SKILL.md) | Уточнение требований / моделей | Интерактивное интервью-дерево решений. |
| [`adversarial-critic-util`](skills/adversarial-critic-util/SKILL.md) | До кода (планы, RFC, дизайн) | «Адвокат дьявола» по планам и архитектуре. |
| [`adversarial-verify-util`](skills/adversarial-verify-util/SKILL.md) | После кода (проверка фиксов) | Независимая фальсификация заявлений о фиксах против `HEAD`. |
| [`logic-verification`](skills/logic-verification/SKILL.md) | Глубокий аудит логики и diff | Формальная проверка контрактов, инвариантов и угроз (9 методов). |
| [`language-runtime-verification`](skills/language-runtime-verification/SKILL.md) | Только компиляторы и рантаймы | Поведенческая проверка языков, JIT и VM через контрпримеры. |
| [`dst-audit`](skills/dst-audit/SKILL.md) | Проектирование / аудит DST | Аудит DST-готовности (`AUDIT`) и проектирование DST-aware фич (`DESIGN`). |
| [`dst-sim`](skills/dst-sim/SKILL.md) | Симуляция конкурентности | Спецификация и запуск DST-харнесса с воспроизведением по `DST_SEED`. |
| [`dst-log`](skills/dst-log/SKILL.md) | Фиксация багов для DST | Сессионное логирование аномалий для переноса в `dst-sim`. |
| [`performance-optimization-util`](skills/performance-optimization-util/SKILL.md) | Скорость, память, энергия | Профилирование и оптимизация горячих путей и фонового энергопотребления. |
| [`worker-safety`](skills/worker-safety/SKILL.md) | Рискованные операции (Rule 5) | Границы безопасности хоста, сети, bulk-удалений и временных директорий. |
| [`commit`](skills/commit/SKILL.md) | Завершение волны (Step 5) | Conventional commit messages и чистые атомарные коммиты. |

---

## 7. Выпуск новой версии workflow (для мейнтейнера)

При пуше новой версии `VERSION` в `main` GitHub Actions ([`.github/workflows/release.yml`](.github/workflows/release.yml)) автоматически собирает архив через [`scripts/package.sh`](scripts/package.sh) и публикует GitHub Release `v<VERSION>` с 3 файлами:
- `workflow-v<VERSION>.tar.gz` (`VERSION`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, `skills/`, `workflows/`);
- `VERSION`;
- `SHA256SUMS`.

Локальный цикл релиза:

```bash
# 1. Поднять версию (patch / minor / major / явная X.Y.Z) и проверить сборку в dist/
./scripts/release.sh patch

# 2. Добавить секцию `## v<VERSION> (YYYY-MM-DD)` в CHANGELOG.md

# 3. Закоммитить и запушить — GitHub Actions сам опубликует релиз v<VERSION>
git add VERSION CHANGELOG.md
git commit -m "chore(release): v$(cat VERSION)"
git push
```

Подробные правила работы по волнам, верификации (DA/LV), DST и гигиены системного temp описаны в [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md).
