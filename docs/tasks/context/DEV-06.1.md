# DEV-06.1 — Matrix и progress

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-05.3; проверить принятие в registry и evidence.
- Deliverable: DIR-04/05 + ENG project detail; baseline progress projection
- Gate: No 100% for zero plan; weighted only approved weights; updates on acceptance in DEV-07
- Reasoning (рекомендация): Medium/High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
- docs/acceptance/LIFECYCLE-01.md: §4 и относящиеся к задаче AT в §6; для UI/офлайн также §7.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-02 (BUS-05 L67), OPS-03 (BUS-05 L69), OPS-05 (BUS-05 L73)
AT: AT-41

- AT-41 — Нулевой объём/разные единицы — Нет ложного 100% или суммы единиц (BUS-05 L338)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
