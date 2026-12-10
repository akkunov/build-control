# DEV-08.3 — Inventory Ledger core

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-08.2, DEV-04.4; проверить принятие в registry и evidence.
- Deliverable: Movement, balance, holds, opening documents, projection rebuild
- Gate: Real PG concurrent debit, rollback, immutable facts, exact decimals, no duplicate opening
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §04 Справочники, склады, потребность (OPS-07–09) — строки 79–86.
  - §06 Ответственный учёт и расход (OPS-13–14) — строки 97–104.
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.

## Трассировка
OPS: OPS-07 (BUS-05 L81), OPS-13 (BUS-05 L99), OPS-19 (BUS-05 L117)
AT: AT-12, AT-22, AT-34, AT-40, AT-44

- AT-12 — Резерв 300 из 1 000 — Физически 1 000, свободно 700 (BUS-05 L309)
- AT-22 — Два одновременных списания/выдачи — Отрицательного остатка нет (BUS-05 L319)
- AT-34 — Начальные остатки импортированы повторно — Дубль заблокирован (BUS-05 L331)
- AT-40 — Отчёты и восстановление проекций — Исходные факты и итоги совпадают (BUS-05 L337)
- AT-44 — Повтор команды, другой payload — Идентичный повтор безопасен, другой — 409 (BUS-05 L341)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
