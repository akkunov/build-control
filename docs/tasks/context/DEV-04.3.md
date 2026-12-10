# DEV-04.3 — RBAC, scope, delegation

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-04.2; проверить принятие в registry и evidence.
- Deliverable: Role/scope policies, cumulative limits/versioning, admin UI DIR-15
- Gate: Matrix §09 tests including actor conflicts and policy changes
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §01 Цель и границы первой версии — строки 11–25.
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 и относящиеся к задаче AT в §6; для UI/офлайн также §7.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-01 (BUS-05 L65), OPS-21 (BUS-05 L123)
AT: AT-01, AT-02, AT-09, AT-27

- AT-01 — Создание объекта и назначение ролей — Области проверяются сервером (BUS-05 L298)
- AT-02 — Чужой tenant/объект/бригада, прямой API и экспорт — Доступ запрещён, данные не утекли (BUS-05 L299)
- AT-09 — Заявка в пределах делегирования — Директор не получает запрос (BUS-05 L306)
- AT-27 — Самостоятельное списание собственной недостачи — Единоличное решение запрещено (BUS-05 L324)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
