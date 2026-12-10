# DEV-07.2 — Technical acceptance

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-07.1, DEV-06.1; проверить принятие в registry и evidence.
- Deliverable: ENG partial acceptance, segment uniqueness, DIR read-only progress
- Gate: DB concurrent acceptance, no duplicated segments, no finance event; AT-06 end-to-end later
- Reasoning (рекомендация): Medium/High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §06 Ответственный учёт и расход (OPS-13–14) — строки 97–104.
  - §07 Перемещения, отклонения и оборудование (OPS-15–18) — строки 105–114.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
- docs/acceptance/LIFECYCLE-01.md: §4 и относящиеся к задаче AT в §6; для UI/офлайн также §7.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-05 (BUS-05 L73)
AT: AT-04, AT-05, AT-06

- AT-04 — Сдача 100, принятие 80, исправление 20 — 100 принято, не 120 (BUS-05 L301)
- AT-05 — Повтор принятия той же строки/сегмента — Дубль заблокирован (BUS-05 L302)
- AT-06 — Технический отказ при расходе — Подтверждённый расход не возвращён (BUS-05 L303)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
