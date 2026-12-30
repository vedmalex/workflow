# Changelog

Все значимые изменения шаблона рабочего потока (`WORKFLOW_TEMPLATE.md`), декларативных процессов (`workflows/`) и скиллов (`skills/`) фиксируются в этом файле.

---

## v1.3.1 (2026-12-30)

### Added
- **Механизм опциональных (on-demand) скиллов (`optional-skills/`):** специализированные скиллы хранятся вне `skills/`, не тратят системный контекст в обычных проектах и обнаруживаются агентами по таблице в [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md) (on-demand чтение `optional-skills/<name>/SKILL.md`, привязка в `states.<PHASE>.skills` или symlink в `skills/`).
- **Два опциональных ML-скилла в `optional-skills/`:**
  - [`inference-optimisation`](optional-skills/inference-optimisation/SKILL.md) — hill-climbing скорости локальных LLM-серверов (`vLLM`, `SGLang`, `llama.cpp`, `MLX`, `TensorRT-LLM`).
  - [`training-optimisation`](optional-skills/training-optimisation/SKILL.md) — оптимизация обучения и дообучения PyTorch (CUDA/Colab/MPS).
- **Упаковка релиза (`scripts/package.sh`):** каталог `optional-skills/` включён в `workflow-v<VERSION>.tar.gz`.

---

## v1.3.0 (2026-12-30)

### Added
- **Два новых универсальных скилла (`14` → `16`):**
  - [`actor-workflow-da`](skills/actor-workflow-da/SKILL.md) — ролевой DA-аудит декларативных SM-процессов от лица каждого канонического актора (роли и статусы) с обязательной кросс-верификацией на второй/третьей независимой модели.
  - [`ui-workflow-qa`](skills/ui-workflow-qa/SKILL.md) — стек-агностичное двухъярусное UI QA против `workflows/` и `UI_ACTIONS.md` (Web/Playwright, Flutter/Marionette, Mobile/agent-device, Desktop): детерминированный Level 1 (CI Gate) + живой агентный Level 2 по семантическому дереву элементов.
- **Универсальный чек-лист оптимизации скорости и памяти:** [`skills/performance-optimization-util/GENERAL_SPEED_CHECKLIST.md`](skills/performance-optimization-util/GENERAL_SPEED_CHECKLIST.md) (честное профилирование без Debug-искажений, проверка `rc`/вывода/`MaxRSS`, топ-7 типовых узких мест и ускорение сборки/тестов), подключён в [`skills/performance-optimization-util/SKILL.md`](skills/performance-optimization-util/SKILL.md).

---

## v1.2.1 (2026-12-16)

### Added
- **Опция режима делегирования координатора (`WORKFLOW_TEMPLATE.md`):** добавлена настройка режима делегирования координатора (по умолчанию `ON`).

---

## v1.2.0 (2026-12-16)

### Added
- **Декларативные рабочие процессы как машины состояний без скриптов (`workflows/`):**
  - [`workflows/GUARDS.md`](workflows/GUARDS.md) — единый реестр 17 канонических гардов (`auto`, `critic`, `user-approval`, `universal`, `structural`), strict fail-closed правила, freshness anchor (`onEnter: [resetVerdict]`) и порядок приоритета слотов.
  - [`workflows/ENTITIES.md`](workflows/ENTITIES.md) — переиспользуемая библиотека 4 сущностных SM (`artifact-sm`, `ur-sm` с проекцией `urStateToEnvelopeStatus`, `plan-item-sm`, `task-sm`), адресуемых по формату `<file-stem>#<machine-id>`.
  - 4 эталонных процесса в релизном архиве (единый источник правды — YAML + таблица фаз без дублирующих диаграмм Mermaid): [`wave-coding`](workflows/wave-coding.md) (волновой цикл, `inline-frontmatter`), [`feature-iteration`](workflows/feature-iteration.md) (`resident: true`, `log-section`), [`ops-runbook`](workflows/ops-runbook.md) (связка 2 SM, `dedicated-file`), [`dossier`](workflows/dossier.md) (не-кодовое `resident: true` досье, `inline-frontmatter`).
- **Явная привязка фазовых скиллов и скрытые фазовые скиллы:** поле `states.<PHASE>.skills` (пути от корня репо) обязывает [`workflow-run`](skills/workflow-run/SKILL.md) загружать нужные `SKILL.md` при входе в фазу; узкие доменные скиллы можно хранить вне `skills/` (напр., `workflows/skills/`), чтобы они не тратили системный контекст до входа в фазу.
- **Два новых независимых скилла (`12` базовых + `2` = `14`):**
  - [`workflow-run`](skills/workflow-run/SKILL.md) — запуск, ведение и восстановление любого SM-процесса с чтением/записью снимка по `state_storage`, загрузкой `states.<PHASE>.skills`, разрешением `overrides` и fail-closed проверкой гардов.
  - [`workflow-author`](skills/workflow-author/SKILL.md) — проектирование, валидация и перенос SM-процессов без скриптов (в т.ч. для приватных workflow-репозиториев); визуальные Mermaid-диаграммы строятся по запросу или в отдельной документации `docs/`.
- **Поддержка своих и приватных workflow-репозиториев:** в [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md) (§6) добавлена синхронизация дополнительных источников (`Custom Workflows: <private-git-url> | ref: <tag|commit|branch>`) через `git -c core.hooksPath=/dev/null clone` в `$TMPDIR` с fail-closed обработкой коллизий (`diff -u` / `overrides`); в `README.md` добавлен практический гайд «Свои workflow и приватный репозиторий».

### Changed
- **Модульный `WORKFLOW_TEMPLATE.md`:** шаблон облегчён до универсального ядра (Rules 1–9, ролевая/модельная политика, Plan Gate, подключение `workflows/`, каталог 14 скиллов, структура с `workflows/`), а весь цикл волны и формат `docs/WAVE<N>_PLAN.md` консолидированы в единый источник правды — [`workflows/wave-coding.md`](workflows/wave-coding.md).
- **Упаковка релиза (`scripts/package.sh`):** каталог `workflows/` включён в `workflow-v1.2.0.tar.gz` рядом с `skills/`.

### Removed
- Удалён отдельный скилл `wave-plan` (введённый в `v1.1.0`), чтобы не дублировать артефакты: правила Plan Gate, формат `docs/WAVE<N>_PLAN.md` и инварианты волновой разработки перенесены прямо в [`workflows/wave-coding.md`](workflows/wave-coding.md).

---

## v1.1.0 (2026-12-15)

### Added
- **Скилл `wave-plan`:** лаконичный скилл создания и гейтинга плана волны (`docs/WAVE<N>_PLAN.md`) до начала реализации (номер волны, контекст из `RISK_REGISTER.md`, треки, Exclusive File Locks, DA-критика через `adversarial-critic-util` и аппрув). *(Консолидирован в `workflows/wave-coding.md` в `v1.2.0`.)*
- **Plan Gate в `WORKFLOW_TEMPLATE.md` (и упоминание в промпте `README.md`):** в `WORKFLOW_TEMPLATE.md` зафиксирован явный порог входа в волну (задача сложнее тривиальной / `>1` файла / новая фича / рефакторинг / стейтфул-баг) и запрет на правку рабочего кода до сохранения и согласования `docs/WAVE<N>_PLAN.md`; в промпт инициализации `README.md` добавлено обязательное подключение Plan Gate в `AGENTS.md`.
- **Self-Adoption репозитория `workflow`:** добавлены [`AGENTS.md`](AGENTS.md), [`DEVLOG.md`](DEVLOG.md), [`RISK_REGISTER.md`](RISK_REGISTER.md), [`docs/WAVE1_PLAN.md`](docs/WAVE1_PLAN.md) и относительные symlinks (`.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`).

### Changed
- **Структура проекта и каталог скиллов (`WORKFLOW_TEMPLATE.md`, `README.md`):** счётчик скиллов обновлён (`12` → `13`), в дерево `docs/` явно добавлен `WAVE<N>_PLAN.md`, `RISK_REGISTER.md` закреплён как единый реестр рисков, follow-up и отложенных задач (без дублирования), а в промпт инициализации `AGENTS.md` добавлен обязательный Plan Gate.

---

## v1.0.0 (2026-12-15)

### Added
- **Версионирование и автосборка релизов:** добавлены файл [`VERSION`](VERSION) (`1.0.0`), скрипты упаковки и бампа версии ([`scripts/package.sh`](scripts/package.sh), [`scripts/release.sh`](scripts/release.sh)) и GitHub Actions workflow ([`.github/workflows/release.yml`](.github/workflows/release.yml)), публикующий при пуше нового `VERSION` в `main` GitHub Release с `workflow-v<VERSION>.tar.gz`, `VERSION` и `SHA256SUMS`.
- **Протокол автообновления в `WORKFLOW_TEMPLATE.md` (Раздел 6):** проекты обновляются напрямую по простой команде («проверь обновления workflow» / «обнови workflow») без лишних служебных скиллов — с проверкой версии, загрузкой релиза в `$TMPDIR`, сохранением кастомных скиллов и проектной специфики, применением новых правил к `AGENTS.md`/`DEVLOG.md`/`RISK_REGISTER.md` и очисткой temp.
- **Промпты для всех вариантов настроек в `README.md`:** готовые промпты инициализации, всех 5 сценариев обновления workflow и всех 8 сценариев просмотра/настройки/сброса моделей (`repo`, `wave`, `task` — напрямую и через `grilling`).
- **Rule 9 в `WORKFLOW_TEMPLATE.md` (явный выбор модели пользователем):** запрещено самовольно назначать или угадывать модель при отсутствии явного указания (`task` → `wave` → `repo`) или при сомнении между простой и сильной моделью — агент обязан сначала спросить пользователя (при необходимости показав доступные модели среды через `grilling`).
- **Политика моделей и доверия к контексту** в `WORKFLOW_TEMPLATE.md` (Раздел 1): тиры моделей по ролям, 3 уровня скоупов (`task → wave → repo` в `AGENTS.md` + `grilling` с инспекцией моделей среды), офлоад сбора данных на простые/бесплатные модели и доверие сильных моделей к **Context Pack**.
- **Выбор модели и Context Pack в `skills/research/SKILL.md`**: координатор определяет модель по иерархии `task → wave → repo → grilling`, а агент формирует сводку с точными якорями (`file:line-range`, сигнатуры, первоисточники).
- **`CHANGELOG.md`**: введён журнал изменений репозитория.

### Changed
- **Таргетированность всех 12 скиллов (`skills/*/SKILL.md`)**: разведены границы 4 скиллов проверки (`adversarial-critic-util` до кода, `adversarial-verify-util` против `HEAD`, `logic-verification` для формальных инвариантов, `language-runtime-verification` только для рантаймов/компиляторов), добавлены недостающие связи `Related Skills`, убраны избыточные RU-дубли из `description`.
- **Цикл волны и структура проекта (`WORKFLOW_TEMPLATE.md`)**: добавлены проверка/переопределение моделей на Step 1, сброс временных `wave`/`task` переопределений на Step 5 и строка `Workflow: <repo-url> | version: <VERSION>` в `AGENTS.md`.

---

## 2026-12-14

### Added
- Первичная публикация стек-агностичного `WORKFLOW_TEMPLATE.md` (ролевая модель, Rules 1–8, цикл волны) и 12 независимых скиллов в `skills/`.
- `README.md` с инструкцией подключения шаблона и скиллов через относительные symlinks (`.agents/skills`, `.claude/skills`, `.codex/skills`) и промптом инициализации проекта.

### Changed
- Проведена декомпозиция и рефакторинг скиллов и шаблона по итогам ревью (`439e34b`, `47c7d4d`).
