# DEV-12.1 — Full operational UI alignment

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-11.2, DEV-11.3, DEV-11.4, DEV-02.5; проверить принятие в registry и evidence.
- Deliverable: 4 roles, DIR/ENG adaptation, BRG/WH missing screens, visual baseline
- Gate: Native preflight where Figma changed; UI acceptance RU/KY Light/Dark Desktop/Mobile; no finance
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §01 Цель и границы первой версии — строки 11–25.
  - §02 Реестр решений и аудит противоречий — строки 26–62.
  - §03 Строительный контур (OPS-01–06) — строки 63–78.
  - §04 Справочники, склады, потребность (OPS-07–09) — строки 79–86.
  - §05 Заявки, резервы и передача (OPS-10–12) — строки 87–96.
  - §06 Ответственный учёт и расход (OPS-13–14) — строки 97–104.
  - §07 Перемещения, отклонения и оборудование (OPS-15–18) — строки 105–114.
  - §08 Инвентаризация и отчётность (OPS-19–21) — строки 115–124.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §10 Состояния и переходы — строки 171–189.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §13 Сквозной жизненный цикл LIFECYCLE-01 — строки 245–283.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: §4 LC-F01/F02; при связанных AT — §§3, 5–7; для DEV-12 весь отчёт и reference evidence.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.
- docs/design/CLEAN-05.1-preliminary.md: только релевантные разделы; raw Figma export и утверждённые refs после DEV-01, если доступны. Не считать исторический baseline визуальным PASS.

## Трассировка
OPS: OPS-01 (BUS-05 L65), OPS-21 (BUS-05 L123)
AT: AT-48

- AT-48 — Роли, темы, RU/KY и размеры — Доступность, правильные строки и навигация (BUS-05 L345)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
