# DEV-11.2 — Simple reporting

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-11.1, DEV-06.1; проверить принятие в registry и evidence.
- Deliverable: R01–R06 scoped read models, as-of, drilldown
- Gate: Consistent snapshot, rebuild matches, no mixed units, no BI
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-20 (BUS-05 L121)
AT: AT-02, AT-40, AT-41

- AT-02 — Чужой tenant/объект/бригада, прямой API и экспорт — Доступ запрещён, данные не утекли (BUS-05 L299)
- AT-40 — Отчёты и восстановление проекций — Исходные факты и итоги совпадают (BUS-05 L337)
- AT-41 — Нулевой объём/разные единицы — Нет ложного 100% или суммы единиц (BUS-05 L338)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
