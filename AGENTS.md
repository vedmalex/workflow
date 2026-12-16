# Agent Instructions — Multi-Agent Wave Workflow (`workflow`)

> **Канонический шаблон рабочего потока:** [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md)  
> **Workflow:** `https://github.com/vedmalex/workflow | version: 1.2.0`  
> **Активный процесс по умолчанию:** [`workflows/wave-coding.md`](workflows/wave-coding.md) (исполняется через [`skills/workflow-run/SKILL.md`](skills/workflow-run/SKILL.md), снимок `workflow_state` в `inline-frontmatter` файла `docs/WAVE<N>_PLAN.md`).  
> Все агенты (координатор и субагенты) обязаны соблюдать роли, правила (Rules 1–9), Plan Gate (`workflows/wave-coding.md`) и использовать локальные скиллы проекта из `skills/` (подключённые через `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`) и процессы из `workflows/` с приоритетом над глобальными.

---

## 1. Миссия репозитория и ключевые документы

**`workflow`** — переиспользуемый, стек-агностичный стандарт декларативных рабочих процессов на базе машин состояний (`WORKFLOW_TEMPLATE.md` + `workflows/`), набор из 14 независимых скиллов (`skills/`) и инструменты упаковки версионированных релизов (`scripts/` + `.github/workflows/release.yml`).

- **Канонический шаблон:** [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md)
- **Декларативные процессы и гарды:** [workflows/GUARDS.md](workflows/GUARDS.md), [workflows/ENTITIES.md](workflows/ENTITIES.md), `workflows/*.md`
- **Документация и промпты:** [README.md](README.md)
- **История релизов:** [CHANGELOG.md](CHANGELOG.md)
- **Журнал волн:** [DEVLOG.md](DEVLOG.md)
- **Реестр рисков и отложенных задач:** [RISK_REGISTER.md](RISK_REGISTER.md)

---

## 2. Матрица моделей уровня репозитория (`repo`)

| Роль | Скилл(ы) | Тир модели | Модель (T3 Code) | Зона ответственности |
|---|---|---|---|---|
| **Координатор** | `commit`, `worker-safety`, `workflow-run` | Сильная / роутер | `vedmalex` / `gemini-4-hydrogen` (`medium`/`high`) | Оркестрация волн и SM-процессов, декомпозиция треков, выдача **Exclusive File Locks**, интеграция, атомарные коммиты, ведение `DEVLOG.md` / `RISK_REGISTER.md`, очистка temp. |
| **Планировщик / Архитектор** | `workflow-author`, `adversarial-critic-util` | Сильная | `vedmalex` / `gemini-4-neon` (`high`) | Создание `docs/WAVE<N>_PLAN.md`, проектирование SM-процессов, декомпозиция на треки, зависимости и критерии приёмки. |
| **Исследователь** | `research` | Простая / бесплатная | `pi` / `openrouter/openrouter/free` | Read-only сбор контекста и подготовка **Context Pack**. |
| **Реализатор (Tracks)** | По области | Средняя / сильная | `vedmalex` / `gemini-4-neon` (`high`) | Выполнение треков (`W<N>-A`, `W<N>-B`, …) в рамках файловых локов. |
| **Документация** | `research` | Простая / средняя | `pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214` | Синхронизация `README.md`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, `docs/`. |
| **DA/LV (Critic & Verifier)** | `adversarial-verify-util`, `logic-verification` | Сильная (или по `task`/`wave`) | `codex` / `gpt-6-luna` (`high`) *(допустимо переопределение на `pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214` по запросу)* | Независимый аудит, проверка консистентности шаблона, скиллов, скриптов и ссылок (`PASS` / `CONCERNS` / `FAIL`). |
| **Планировщик исправлений** | `logic-verification`, `adversarial-critic-util` | Средняя / сильная | `codex` / `gpt-6-luna` (`high`) *(или `vedmalex` / `gemini-4-hydrogen` `low`)* | План ремедиации замечаний DA/LV перед повторной реализацией. |

- Правила выбора моделей (иерархия `task → wave → repo → grilling`, запрет самовольного выбора — **Rule 9**) и доверия к **Context Pack** применяются строго по Разделу 1 и Разделу 2 [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md).

---

## 3. Непреложные правила и Quality Gates

1. Действуют все **Rules 1–9** и **Plan Gate** из [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md): нетривиальные задачи ведутся по [`workflows/wave-coding.md`](workflows/wave-coding.md) через [`skills/workflow-run/SKILL.md`](skills/workflow-run/SKILL.md) (снимок `workflow_state` в `docs/WAVE<N>_PLAN.md`); для лёгких итераций доступен [`workflows/feature-iteration.md`](workflows/feature-iteration.md). Локальные правки встроенных процессов — только через `overrides[]` или производный `workflows/<local>.md` (`extends`).
2. **Quality Gates (Step 3 и Step 5):**
   - Проверка упаковки релиза в системном temp (Rule 7): `./scripts/package.sh "${TMPDIR:-/tmp}/workflow_pkg_check"`, проверка содержимого архива (`tar -tzf`, `SHA256SUMS`) и проверка всех относительных ссылок из распакованного архива (`WORKFLOW_TEMPLATE.md`, `workflows/*.md`, `skills/*/SKILL.md`) + удаление временной директории после проверки.
   - Проверка синтаксиса shell-скриптов: `bash -n scripts/package.sh scripts/release.sh`.
   - Проверка относительных symlinks: `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`.
   - Проверка SM-инвариантов `workflows/`: каждый `guard` описан в `workflows/GUARDS.md`, каждое состояние `*_GATE` содержит `onEnter: [resetVerdict]`, у `auto`-гейтов нет пустого `checks[]`, ссылки `<file-stem>#<machine-id>` разрешаются в секции `## <machine-id>` с совпадающим `id`, идентификаторы состояний в `UPPER_SNAKE_CASE` (без голых дефисов), все `states.*.skills` существуют.
   - Проверка согласованности `VERSION`, `CHANGELOG.md`, `README.md` (число скиллов `14`, `6` файлов в `workflows/`), `WORKFLOW_TEMPLATE.md` (каталог скиллов и ссылки).
   - **DST (Rule 8):** для чисто документационного/markdown-репозитория без стейтфул/конкурентного кода фиксируется `DST: N/A (markdown/docs & packaging scripts only)`.
3. **Обновление workflow:** по команде пользователя выполнять Раздел 6 [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md).
