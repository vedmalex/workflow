# DEVLOG — Multi-Agent Wave Workflow (`workflow`)

> Хронологический журнал волн, коммитов, проверок и вердиктов DA/LV (Rule 4 из [AGENTS.md](AGENTS.md)).

---

## Baseline (2026-12-15)

- **Branch / HEAD:** `main` @ `891b561`
- **Version:** `1.0.0`
- **Baseline Checks:** `bash -n scripts/package.sh scripts/release.sh` (pass); 12 скиллов в `skills/`.
- **Примечание:** Репозиторий переведён на собственный Multi-Agent Wave Workflow (`AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md`, symlinks `.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`).

---

## Wave 2 — Declarative State-Machine Workflows without Scripts (`v1.2.0`, 2026-12-16)

- **План волны и исследование:** [docs/WAVE2_PLAN.md](docs/WAVE2_PLAN.md), [docs/RESEARCH_WORKFLOW_PLUGINS_SM.md](docs/RESEARCH_WORKFLOW_PLUGINS_SM.md)
- **Треки и файлы:**
  - `W2-A`: `workflows/GUARDS.md` (17 канонических гардов, strict fail-closed), `workflows/ENTITIES.md` (`artifact-sm`, `ur-sm`, `plan-item-sm`, `task-sm`).
  - `W2-B`: `workflows/wave-coding.md`, `workflows/feature-iteration.md`, `workflows/ops-runbook.md` (+ `runbook-checkpoint-sm`), `workflows/dossier.md` (единая YAML+Mermaid схема, 3 стратегии `state_storage`, явный `T0/T1 bypass`).
  - `W2-C`: `skills/workflow-run/SKILL.md`, `skills/workflow-author/SKILL.md`, `skills/wave-workflow/SKILL.md` (`13` → `16` независимых скиллов).
  - `W2-D`: `WORKFLOW_TEMPLATE.md` (модульное ядро, 128/135 строк, multi-source Self-Update с `Custom Workflows`), `README.md` (обзор `workflows/` + гайд по своим и приватным репо).
  - `W2-E`: `scripts/package.sh` (+ `workflows` в архив), `AGENTS.md` (`Планировщик` → `gemini-4-neon`, Quality Gates, `version: 1.2.0`), `VERSION` (`1.2.0`), `CHANGELOG.md`, `DEVLOG.md`.
- **Эмпирические проверки:**
  - `bash -n scripts/package.sh scripts/release.sh` → `exit 0`; новых скриптов `0`.
  - `./scripts/package.sh "$TMPDIR/workflow_w2_final"` → `workflow-v1.2.0.tar.gz` (`16` скиллов, `6` файлов в `workflows/`, `SHA256SUMS` `OK`, `0` битых относительных ссылок внутри распакованного архива, `0` лишних файлов, temp удалён по Rule 7).
  - Относительные symlinks (`.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`), 17/17 гардов, 1-to-1 паритет YAML↔Mermaid и бюджеты компактности — все `PASS`.
- **DA/LV (`codex` / `gpt-6-luna`, `high`):**
  - Pre-code DA Critic по `docs/WAVE2_PLAN.md`: 4 раунда → **`PASS`** (`0` открытых замечаний).
  - Post-code DA/LV: Round 1 `FAIL` (3 замечания: неполные гарды в Mermaid, явный `T0/T1 bypass`, уточнение `Scope` по retained docs) → Round 2 `FAIL` (1 замечание: Mermaid для подмашины `runbook-checkpoint-sm`) → Round 3 **`PASS`** (`0` открытых замечаний по Rule 2; `DST: N/A (markdown/docs & packaging scripts only)`).
- **Риски / Follow-up:** `None` (`RISK_REGISTER.md` без открытых записей).
- **Пост-ревью упрощения и доводка `v1.2.0` (по замечаниям пользователя):**
  - `d2b4503`: удалены неиспользуемые тиры сложности задач (`T0–T5`, `tiers`, `tier`, `skip_states`, `bypass`) — каждый процесс стал плоским графом без скрытых веток.
  - `ae16d70`: удалены дублирующие скиллы `wave-plan` и `wave-workflow` — весь волновой цикл и формат `docs/WAVE<N>_PLAN.md` консолидированы в [`workflows/wave-coding.md`](workflows/wave-coding.md) (итого `14` скиллов, `6` файлов в `workflows/`, 0 дублей).
  - `72d33b9`: добавлена явная загрузка `states.<PHASE>.skills` в `workflow-run` и паттерн скрытых фазовых скиллов (`workflows/skills/`, 0 токенов вне фазы).
  - `f7e4b18`, `e15aa79`: удалены дублирующие Mermaid-диаграммы из `workflows/*.md` (единый источник правды — YAML + таблица фаз; диаграммы строятся по запросу или в отдельной документации `docs/`).
  - Self-Adoption `v1.1.0 → v1.2.0`: `AGENTS.md` переведён на `workflows/wave-coding.md` через `workflow-run` (`inline-frontmatter` `workflow_state` в `docs/WAVE<N>_PLAN.md`), `CHANGELOG.md` синхронизирован со всеми доработками.

---

## Wave 1 — `wave-plan` Skill, Plan Gate & Workflow Self-Adoption (`v1.1.0`, 2026-12-15)

- **План волны:** [docs/WAVE1_PLAN.md](docs/WAVE1_PLAN.md)
- **Треки и файлы:**
  - `W1-A`: `AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md`, `.agents/skills`, `.claude/skills`, `.codex/skills` (единый реестр рисков/отложенных задач без дублирования `DEFERRED_FEATURES.md`).
  - `W1-B`: `skills/wave-plan/SKILL.md`, `WORKFLOW_TEMPLATE.md`, `README.md` (добавлен скилл `wave-plan` и жёсткий Plan Gate до начала Step 3).
  - `W1-C`: `VERSION` (`1.1.0`), `CHANGELOG.md`.
- **Эмпирические проверки:**
  - `bash -n scripts/package.sh scripts/release.sh` → `exit 0`.
  - `./scripts/package.sh "$TMPDIR/..."` → `workflow-v1.1.0.tar.gz` (13 скиллов, `SHA256SUMS` `OK`, temp очищен по Rule 7).
  - Проверка относительных symlinks (`.agents/skills`, `.claude/skills`, `.codex/skills` → `../skills`) и markdown-ссылок → `0` ошибок.
- **DA/LV (`pi` / `openrouter/deepseek/deepseek-v4.1-flash-1214`, `thinking: high`):**
  - Round 1: `CONCERNS` (2 `LOW` по согласованности `CHANGELOG.md` и `docs/WAVE1_PLAN.md`, исправлены по Rule 2).
  - Round 2 (Re-Check): **`PASS`** (`0` открытых замечаний; `DST: N/A (markdown/docs & packaging scripts only)`).
