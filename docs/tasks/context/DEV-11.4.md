# DEV-11.4 — Object closure

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-11.1, DEV-09.8, DEV-07.3, DEV-10.2; проверить принятие в registry и evidence.
- Deliverable: Eight blocking groups, DIR close, LC-F02 fresh count, all real scopes
- Gate: Atomic against concurrent command, no stale count, no post-close movement
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §05 Заявки, резервы и передача (OPS-10–12) — строки 87–96.
  - §06 Ответственный учёт и расход (OPS-13–14) — строки 97–104.
  - §07 Перемещения, отклонения и оборудование (OPS-15–18) — строки 105–114.
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §13 Сквозной жизненный цикл LIFECYCLE-01 — строки 245–283.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-22 (BUS-05 L282)
AT: AT-42, AT-43

- AT-42 — Закрытие объекта с транзитом/спором — Список блокеров, закрытие запрещено (BUS-05 L339)
- AT-43 — Сквозной LC-01–15 — Сумма 1 000, инструмент 1, 100 м² принято (BUS-05 L340)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
