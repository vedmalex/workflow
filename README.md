# Multi-Agent Wave Workflow & Independent Skills

Переиспользуемый, стек-агностичный шаблон мультиагентной разработки ([`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md)) и набор из 12 независимых скиллов в [`skills/`](skills/).

---

## Состав репозитория

- [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md) — канонический стандарт рабочего потока (роли и политика моделей, Rules 1–8, цикл волны, каталог скиллов, структура проекта).
- [`skills/`](skills/) — независимые скиллы без привязки к конкретному языку или платформе (`adversarial-critic-util`, `adversarial-verify-util`, `commit`, `dst-audit`, `dst-log`, `dst-sim`, `grilling`, `language-runtime-verification`, `logic-verification`, `performance-optimization-util`, `research`, `worker-safety`).
- [`CHANGELOG.md`](CHANGELOG.md) — журнал изменений шаблона и скиллов (обновляется при каждом значимом изменении).

---

## Инициализация проекта

**Суть инициализации:** агент собирает всю информацию, которая уже есть в целевом проекте (архитектуру, стек, тесты, документацию, историю Git), и формирует управляющий контур проекта на основе правил [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md).

### 1. Подключение шаблона и скиллов в целевой проект

Скопируйте `WORKFLOW_TEMPLATE.md` и `skills/` в корень целевого репозитория (как единый источник истины) и подключите скиллы к директориям агентных рантаймов через **относительные symlinks** (без дублирования файлов):

```bash
# В корне целевого проекта (предполагается, что этот репо склонирован рядом, например ../workflow)
cp ../workflow/WORKFLOW_TEMPLATE.md ./WORKFLOW_TEMPLATE.md
cp -R ../workflow/skills ./skills

mkdir -p .agents .claude .codex
ln -s ../skills .agents/skills
ln -s ../skills .claude/skills
ln -s ../skills .codex/skills
```

### 2. Промпт для агента на инициализацию проекта

После копирования `WORKFLOW_TEMPLATE.md` и подключения `skills/` передайте координатору в целевом проекте следующую инструкцию:

```text
Инициализируй этот проект на основе правил из WORKFLOW_TEMPLATE.md:
1. Собери всю актуальную информацию о проекте (стек, структура репозитория, существующие спецификации/доки, команды сборки/тестов/линтеров, текущий git HEAD и baseline тестов).
2. Убедись, что skills/ находится в корне рядом с WORKFLOW_TEMPLATE.md и подключён через относительные symlinks в .agents/skills, .claude/skills, .codex/skills.
3. Сформируй AGENTS.md: согласуй с пользователем матрицу моделей (по разделу 1 WORKFLOW_TEMPLATE.md), зафиксируй миссию, ссылки на спецификации, Quality Gates и приоритет локальных скиллов.
4. Создай DEVLOG.md (стартовая запись с baseline: ветка, HEAD, результаты базовых тестов) и RISK_REGISTER.md.
5. Определи, нужен ли проекту специализированный DST-харнесс под целевой язык (Rule 8 и skills/dst-sim/SKILL.md), и зафиксируй план его создания или подключения.
```

### 3. Результат инициализации

В корне целевого проекта появляются и согласованы между собой:
- `WORKFLOW_TEMPLATE.md` и `skills/` (+ symlinks `.agents/skills`, `.claude/skills`, `.codex/skills`);
- `AGENTS.md` — правила, роли, Quality Gates и ссылки на спецификации проекта;
- `DEVLOG.md` — стартовый baseline;
- `RISK_REGISTER.md` — реестр рисков и вынесенных follow-up задач.

Подробные правила работы по волнам, верификации (DA/LV), DST и гигиены системного temp описаны в [`WORKFLOW_TEMPLATE.md`](WORKFLOW_TEMPLATE.md).
