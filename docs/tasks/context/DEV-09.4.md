# DEV-09.4 — Dispatch / receipt

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-09.3; проверить принятие в registry и evidence.
- Deliverable: Transfer dispatch/partial receipt/transit, discrepancies, LC-F01
- Gate: 300 shipped/280 received/20 transit, duplicate/overreceipt blocked, no fake cancel
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §05 Заявки, резервы и передача (OPS-10–12) — строки 87–96.
  - §07 Перемещения, отклонения и оборудование (OPS-15–18) — строки 105–114.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §13 Сквозной жизненный цикл LIFECYCLE-01 — строки 245–283.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-12 (BUS-05 L95)
AT: AT-14, AT-15, AT-16, AT-17

- AT-14 — Истечение резерва одновременно с отправкой — Без двойного освобождения и выдачи (BUS-05 L311)
- AT-15 — Выдача 300, приём 280 — В транзите 20 (BUS-05 L312)
- AT-16 — Повтор receipt / превышение отправленного — Дубль отсутствует / блокировка (BUS-05 L313)
- AT-17 — Отмена после отправки — Транзит не исчезает (BUS-05 L314)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
