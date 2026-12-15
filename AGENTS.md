# Agent Instructions — Multi-Agent Wave Workflow (`workflow`)

> **Канонический шаблон рабочего потока:** [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md)  
> **Workflow:** `https://github.com/vedmalex/workflow | version: 1.1.0`  
> Все агенты (координатор и субагенты) обязаны соблюдать роли, правила (Rules 1–9), Plan Gate (`skills/wave-plan/SKILL.md`) и использовать локальные скиллы проекта из `skills/` (подключённые через `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`) с приоритетом над глобальными.

---

## 1. Миссия репозитория и ключевые документы

**`workflow`** — переиспользуемый, стек-агностичный стандарт мультиагентной разработки по волнам (`WORKFLOW_TEMPLATE.md`), набор из 13 независимых скиллов (`skills/`) и инструменты упаковки версионированных релизов (`scripts/` + `.github/workflows/release.yml`).

- **Канонический шаблон:** [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md)
- **Документация и промпты:** [README.md](README.md)
- **История релизов:** [CHANGELOG.md](CHANGELOG.md)
- **Журнал волн:** [DEVLOG.md](DEVLOG.md)
- **Реестр рисков и отложенных задач:** [RISK_REGISTER.md](RISK_REGISTER.md)

---

## 2. Матрица моделей уровня репозитория (`repo`)

| Роль | Скилл(ы) | Тир модели | Модель (T3 Code) | Зона ответственности |
|---|---|---|---|---|
| **Координатор** | `commit`, `worker-safety` | Сильная / роутер | `vedmalex` / `gemini-4-hydrogen` (`medium`/`high`) | Оркестрация волн, декомпозиция треков, выдача **Exclusive File Locks**, интеграция, атомарные коммиты, ведение `DEVLOG.md` / `RISK_REGISTER.md`, очистка temp. |
| **Планировщик / Архитектор** | `wave-plan`, `adversarial-critic-util` | Сильная | `codex` / `gpt-6.1-terra` (`high`) | Создание `docs/WAVE<N>_PLAN.md`, декомпозиция на треки, зависимости и критерии приёмки. |
| **Исследователь** | `research` | Простая / бесплатная | `pi` / `openrouter/openrouter/free` | Read-only сбор контекста и подготовка **Context Pack**. |
| **Реализатор (Tracks)** | По области | Средняя / сильная | `vedmalex` / `gemini-4-neon` (`high`) | Выполнение треков (`W<N>-A`, `W<N>-B`, …) в рамках файловых локов. |
| **Документация** | `research` | Простая / средняя | `pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214` | Синхронизация `README.md`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, `docs/`. |
| **DA/LV (Critic & Verifier)** | `adversarial-verify-util`, `logic-verification` | Сильная (или по `task`/`wave`) | `codex` / `gpt-6-luna` (`high`) *(допустимо переопределение на `pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214` по запросу)* | Независимый аудит, проверка консистентности шаблона, скиллов, скриптов и ссылок (`PASS` / `CONCERNS` / `FAIL`). |
| **Планировщик исправлений** | `logic-verification`, `adversarial-critic-util` | Средняя / сильная | `codex` / `gpt-6-luna` (`high`) *(или `vedmalex` / `gemini-4-hydrogen` `low`)* | План ремедиации замечаний DA/LV перед повторной реализацией. |

- Правила выбора моделей (иерархия `task → wave → repo → grilling`, запрет самовольного выбора — **Rule 9**) и доверия к **Context Pack** применяются строго по Разделу 1 и Разделу 2 [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md).

---

## 3. Непреложные правила и Quality Gates

1. Действуют все **Rules 1–9** и **Plan Gate** из [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md): перед любой нетривиальной правкой обязательно создаётся и согласуется `docs/WAVE<N>_PLAN.md` через [`wave-plan`](skills/wave-plan/SKILL.md).
2. **Quality Gates (Step 3 и Step 5):**
   - Проверка упаковки релиза в системном temp (Rule 7): `./scripts/package.sh "${TMPDIR:-/tmp}/workflow_pkg_check"` и проверка содержимого архива (`tar -tzf`) + удаление временной директории после проверки.
   - Проверка синтаксиса shell-скриптов: `bash -n scripts/package.sh scripts/release.sh`.
   - Проверка относительных symlinks: `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`.
   - Проверка согласованности `VERSION`, `CHANGELOG.md`, `README.md` (число скиллов и список), `WORKFLOW_TEMPLATE.md` (каталог скиллов и ссылки).
   - **DST (Rule 8):** для чисто документационного/markdown-репозитория без стейтфул/конкурентного кода фиксируется `DST: N/A (markdown/docs & packaging scripts only)`.
3. **Обновление workflow:** по команде пользователя выполнять Раздел 6 [WORKFLOW_TEMPLATE.md](WORKFLOW_TEMPLATE.md).
