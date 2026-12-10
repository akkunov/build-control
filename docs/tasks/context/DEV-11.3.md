# DEV-11.3 — Exports and notifications

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-11.2, DEV-04.4; проверить принятие в registry и evidence.
- Deliverable: PDF/XLSX if approved, worker retries, critical exception inbox, dedupe
- Gate: No raw sensitive export, ACL recheck at download, failure after commit no data rollback
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-20 (BUS-05 L121), OPS-21 (BUS-05 L123)
AT: AT-02, AT-09, AT-47

- AT-02 — Чужой tenant/объект/бригада, прямой API и экспорт — Доступ запрещён, данные не утекли (BUS-05 L299)
- AT-09 — Заявка в пределах делегирования — Директор не получает запрос (BUS-05 L306)
- AT-47 — Сбой уведомления/экспорта — Факты сохранены, повтор задачи безопасен (BUS-05 L344)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
