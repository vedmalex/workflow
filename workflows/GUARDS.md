# Реестр гардов (Guard Registry)

> Единый источник правды для условий переходов всех машин состояний в `workflows/`. Процессы ссылаются на гарды только по имени — документация условий не дублируется на рёбрах.

## Правила вычисления (Strict Fail-Closed)

1. **Fail-closed по умолчанию:** отсутствующее условие, пустой список `checks[]` на `auto`-гейте, неподтверждённый вердикт или `user-approval` без атрибуции (`by`, при отказе — ещё и `reason`) **всегда блокируют переход**.
2. **Freshness Anchor (`onEnter: [resetVerdict]`):** при входе в любое состояние `*_GATE` поле снимка `gate_verdict` сбрасывается в `null`; вердикт прошлой итерации не может закрыть новый гейт.
3. **Порядок приоритета (first-match, lazy):** переходы из одного состояния по одному событию проверяются сверху вниз; срабатывает первый истинный гард:
   - `auto`: `gateAutoChecksPass` → `gateWaived` → `gateUserOverridden`
   - `critic`: `gateCriticApproved` (XOR `gateLensCoverage`) → `gateWaived` → `gateUserOverridden` → `gateProvisionalCleared`
   - `user-approval`: `gateWaived` → `gateUserApproved`

## Канонические гарды (17)

| Гард | Власть | Что проверяет | Входные данные | При отказе (fail-closed) |
|---|---|---|---|---|
| `gateAutoChecksPass` | `auto` | Непустой `checks[]` фазы выполнен полностью (артефакты/тесты/команды) | список `checks[]` гейта и факты их выполнения | Переход заблокирован; пустой `checks[]` = блок |
| `gateCriticApproved` | `critic` | Независимый DA/LV выдал `PROCEED` / `PASS` (0 открытых замечаний) | `gate_verdict` текущей итерации (неактивен при `perLensCoverage`) | Остаёмся в `*_GATE`; старый вердикт сброшен |
| `gateCriticRejected` | `critic` | Вердикт критика `REVISE` / `CONCERNS` / `BLOCK` / `FAIL` | `gate_verdict.verdict` | Ветка `REJECT` не срабатывает; без вердикта стоим |
| `gateLensCoverage` | `critic` | Закрыты все объявленные линзы гейта (взаимоисключающ с `gateCriticApproved`) | статусы по `lenses[]` текущей итерации | Остаёмся в `*_GATE` до покрытия всех линз |
| `gateUserApproved` | `user-approval` | Пользователь явно одобрил переход, указан автор (`by`) | `gate_verdict: { verdict: PROCEED, by }` | Остаёмся в `*_GATE`; молчаливый аппрув запрещён |
| `gateUserRejected` | `user-approval` | Пользователь отказал с указанием автора и причины (`by`, `reason`) | `gate_verdict: { verdict: REVISE\|BLOCK, by, reason }` | Возврат `REJECT` не проходит без причины |
| `gateWaived` | `universal` | Пользователь явно снял гейт (waiver) с фиксацией причины в журнале/реестре рисков | `waived: true`, `by`, `reason` | Слот неактивен; решение за основным гардом |
| `gateUserOverridden` | `universal` | Break-glass override пользователя с атрибуцией (`by`, `reason`) | `user_override: { by, reason }` | Слот неактивен |
| `gateProvisionalCleared` | `universal` | Временное закрытие `critic`-гейта при недоступности критика (требует ревалидации до архива) | `provisional_clear: { verdict: PROCEED, reason }` | Слот неактивен |
| `hasContent` | `structural` | Артефакт содержит реальный контент (не пустая заглушка) | файл / секции артефакта | Остаётся в `STUB` / `ABSENT` |
| `hasEvidence` | `structural` | Есть непустая проверяемая ссылка на факт (diff, тест, коммит, файл) | `evidence` (непустая строка) | Требование / пункт плана не закрывается |
| `hasReason` | `structural` | Указана непустая причина отмены, паузы или недоступности | `reason` (непустая строка) | Нельзя отменить или приостановить молча |
| `dependenciesClear` | `structural` | Все блокирующие пункты (`blockedBy[]`) завершены | `blockedBy[]` пуст | Пункт плана не переходит в `IN_PROGRESS` |
| `hasDispatchId` | `structural` | Вызов скилла/субагента зарегистрирован (ID задачи/треда) | `dispatchId` (непустая строка) | Вызов не переходит в `RUNNING` |
| `hasResult` | `structural` | Вызов вернул непустой результат / отчёт | `result` (непустая строка) | Вызов не переходит в `RETURNED` |
| `verdictApproves` | `critic` | Вердикт по конкретному артефакту — `PROCEED` / `PASS` | `artifact.lastVerdict` | Артефакт остаётся в `UNDER_REVIEW` |
| `verdictRejects` | `critic` | Вердикт по конкретному артефакту — `REVISE` / `BLOCK` / `FAIL` | `artifact.lastVerdict` | Возврат артефакта в `DRAFT` не выполняется |
