# DEV-00.1 — Foundation: registry, workspace, health slice

Компактный контекст; не меняет исходный реестр/ТЗ. Перед реализацией прочитать указанные разделы и при необходимости расширить контекст.

- Dependencies: нет; проверить принятие в registry и evidence.
- Deliverable: Версии exact, web/API, pnpm/Turbo, PostgreSQL/Prisma, CI, README
- Gate: Чистый install; API+web health; реальная DB, rollback; lint/typecheck/test/build; PR
- Reasoning (рекомендация): High

## Обязательное чтение
- AGENTS.md, docs/PROJECT-STATE.md, docs/specifications/APPROVALS.md; актуальная запись registry.json.
- docs/architecture/ENGINEERING-POLICY.md: §§1–3, 6, 4.
- docs/architecture/MONOREPO.md: применимые границы и ADR; при новой зависимости STACK.md и registry metadata.
- docs/specifications/BUS-05.md: следующие исходные разделы (номера строк — подсказки, заголовки авторитетны):
  - §01 Цель и границы первой версии — строки 11–25.
  - §11 Архитектура данных и количественные инварианты — строки 190–224.
  - §12 Транзакции, API и нефункциональные требования — строки 225–244.
  - §15 Открытые параметры и следующий этап — строки 349–378.
- docs/acceptance/LIFECYCLE-01.md: по необходимости; модель не доказывает готовность приложения.
- docs/DEV-PLAN.md: соответствующий milestone, open decisions и Done definition; docs/acceptance/TRACEABILITY.md: строки указанных OPS/AT, все статусы проверять по evidence.
- **Полностью** docs/tasks/DEV-00.1-CODEX.md (F-01–10 и команды) и docs/architecture/STACK.md. Не реализовывать остальные задачи.

## Трассировка
OPS: нет отдельных OPS; глобальные ограничения обязательны.
AT: нет отдельных AT; gate задачи обязателен.


## Завершение
Выполнить gate из реестра и применимые общие проверки ENGINEERING-POLICY; сохранить команды/exit codes и evidence. Не менять контракт, не расширять scope, финансы отключены. Обновить review, PROJECT-STATE и фактический статус только этой задачи. IN_REVIEW не означает принятие владельцем. Стоп.
