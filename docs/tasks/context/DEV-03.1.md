# DEV-03.1 — Application shell и i18n

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: DEV-02.5; проверить принятие в registry и evidence.
- Deliverable: App layouts, sidebar/header/bottom nav, route map and RU/KY
- Gate: No finance routes; themes persist; 4 role layouts from shared components
- Reasoning (рекомендация): Low/Medium

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 5.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §01 Цель и границы первой версии — строки 11–25.
  - §09 Полномочия и делегирование (RBAC + scope) — строки 125–170.
  - §14 Карта интерфейсов и критерии приёмки — строки 284–348.
- docs/acceptance/LIFECYCLE-01.md: по необходимости; модель не доказывает готовность приложения.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.
- docs/design/CLEAN-05.1-preliminary.md: только релевантные разделы; raw Figma export и утверждённые refs после DEV-01, если доступны. Не считать исторический baseline визуальным PASS.

## Трассировка
OPS: нет отдельных OPS; глобальные ограничения обязательны.
AT: AT-48

- AT-48 — Роли, темы, RU/KY и размеры — Доступность, правильные строки и навигация (BUS-05 L345)

## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
