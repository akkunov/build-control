# DEV-09.7 — Returns and direct transfers

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-09.6; проверить принятие в registry и evidence.
- Deliverable: Return/direct brigade transfer/cross-object, remaining stock disposition
- Gate: Two confirmations, no fake warehouse, damaged part quarantine, closure handover
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §05 Заявки, резервы и передача (OPS-10–12) — строки 87–96.
  - §06 Ответственный учёт и расход (OPS-13–14) — строки 97–104.
  - §07 Перемещения, отклонения и оборудование (OPS-15–18) — строки 105–114.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-15 (BUS-05 L107), OPS-16 (BUS-05 L109)
AT: AT-25, AT-26, AT-30

- AT-25 — Прямой возврат/передача — Баланс сохраняется, фиктивного склада нет (BUS-05 L322)
- AT-26 — Повреждённая часть возврата — Карантин, не доступна к выдаче (BUS-05 L323)
- AT-30 — Смена ответственного — Сверка, передача, история (BUS-05 L327)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
