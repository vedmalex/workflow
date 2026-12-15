# Wave 1 Plan — `wave-plan` Skill, Plan Gate & Workflow Self-Adoption (`v1.1.0`)

> **Status:** Approved (User Grilling Done) — Implementation & DA/LV Verification  
> **Scope:** `skills/wave-plan/SKILL.md`, `WORKFLOW_TEMPLATE.md`, `README.md`, `AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md`, `VERSION` (`1.1.0`), `CHANGELOG.md`, symlinks `.{agents,claude,codex}/skills`.  
> **Wave Model Overrides:** None (`repo` defaults in `AGENTS.md`).

---

## 1. Goal & Contracts

1. Устранить пропуск этапа планирования волн: добавить предельно лаконичный скилл [`wave-plan`](../skills/wave-plan/SKILL.md) и жёсткий **Plan Gate** в [`WORKFLOW_TEMPLATE.md`](../WORKFLOW_TEMPLATE.md) и [`README.md`](../README.md).
2. Перевести сам репозиторий `workflow` на собственный стандарт (`AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md` как единый реестр рисков и отложенных задач, symlinks).
3. Подготовить и верифицировать релиз `v1.1.0` (`VERSION`, `CHANGELOG.md`, сборка архива в `$TMPDIR`).

---

## 2. Tracks & Exclusive File Locks

- **Track `W1-A` (Self-Adoption & Docs):** `AGENTS.md`, `DEVLOG.md`, `RISK_REGISTER.md`, `.agents/skills`, `.claude/skills`, `.codex/skills`.
- **Track `W1-B` (`wave-plan` & Plan Gate):** `skills/wave-plan/SKILL.md`, `WORKFLOW_TEMPLATE.md`, `README.md`.
- **Track `W1-C` (Release `v1.1.0`):** `VERSION`, `CHANGELOG.md` (координатор).

---

## 3. Acceptance, Verification & Risks

- `bash -n scripts/package.sh scripts/release.sh` → `0` ошибок.
- `./scripts/package.sh "${TMPDIR:-/tmp}/workflow_w1_check"` → архив `workflow-v1.1.0.tar.gz` содержит `VERSION`, `WORKFLOW_TEMPLATE.md`, `CHANGELOG.md`, `skills/wave-plan/SKILL.md` (и все 13 скиллов); проверка `SHA256SUMS`, затем удаление временной папки (Rule 7).
- Независимый **DA/LV** → `PASS` (`0` открытых замечаний по Rule 2, `DST: N/A (markdown/docs & packaging scripts only)`).
- **Risks / Deferred:** `None` (открытых рисков и отложенных задач нет).
