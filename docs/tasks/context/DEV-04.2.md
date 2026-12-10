# DEV-04.2 — Auth implementation

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-04.1, DEV-03.1; проверить принятие в registry и evidence.
- Deliverable: Login/logout/session/recovery per approved provider, AUTH-01–04
- Gate: No fake sessions, CSRF/throttle, token redaction, cross-tenant rejection
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §01 Цель и границы первой версии — строки 11–25.
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 и относящиеся к задаче AT в §6; для UI/офлайн также §7.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-01 (BUS-05 L65)
AT: AT-02, AT-48

- AT-02 — Чужой tenant/объект/бригада, прямой API и экспорт — Доступ запрещён, данные не утекли (BUS-05 L299)
- AT-48 — Роли, темы, RU/KY и размеры — Доступность, правильные строки и навигация (BUS-05 L345)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
