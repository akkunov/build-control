# DEV-11.1 — Opening reconciliation and full count

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-10.2, DEV-09.8; проверить принятие в registry и evidence.
- Deliverable: Full scope snapshot, lock, count/recount, disputes, opening, periodic schedule
- Gate: No uncounted positions, concurrent move blocked/recount, no pending consumption double loss
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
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
OPS: OPS-19 (BUS-05 L117)
AT: AT-34, AT-35, AT-36, AT-37, AT-38, AT-39

- AT-34 — Начальные остатки импортированы повторно — Дубль заблокирован (BUS-05 L331)
- AT-35 — Полная инвентаризация, часть не проверена — Закрытие запрещено (BUS-05 L332)
- AT-36 — Конкурентное движение в проверяемой позиции — Блокировка или новый снимок (BUS-05 L333)
- AT-37 — Расход заявлен до пересчёта — Нет двойной недостачи, проверка отчёта (BUS-05 L334)
- AT-38 — Излишек найден в другой зоне — Сверка передачи, не автоматический приход (BUS-05 L335)
- AT-39 — Необъяснённый излишек — Недоступен до подтверждённой корректировки (BUS-05 L336)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
