# DEV-09.1 — Norm revisions and need

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-08.1, DEV-05.3; проверить принятие в registry и evidence.
- Deliverable: Base/object/work revision; manual need with reason
- Gate: Precedence/historical version, no movement from estimate
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §04 Справочники, склады, потребность (OPS-07–09) — строки 79–86.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-09 (BUS-05 L85)
AT: AT-07, AT-08

- AT-07 — Изменение утверждённой нормы — История не пересчитана (BUS-05 L304)
- AT-08 — Материал без нормы — Ручная потребность с основанием (BUS-05 L305)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
