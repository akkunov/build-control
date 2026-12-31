# ROLE-NOTIFICATIONS-17 — уведомления кладовщика

**IN_PROGRESS** · 31.12.2026 · `codex/role-notifications-17` от [0aad37d](https://github.com/akkunov/build-control/commit/0aad37db5491b2fb8395c80f8e5639335c9f0aa5).

## Границы и план

[Владелец](../specifications/APPROVALS.md) принял этап 16 и поручил завершить этап 17. Следующий раздел WH по [плану кабинета](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/design/warehouse/README.md) — [уведомления](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/reviews/WAREHOUSE-NOTIFICATIONS-01.md). В [реестре](../tasks/registry.json) приняты DEV-04.3, DEV-04.4, DEV-11.3, ROLE-ALERTS-08 и этапы WH 12–16.

1. Проверить OPS-18/19/21. Отбирать актуальные сообщения только в области действующего назначения. Сохранить независимость запрета эксплуатации, сверки, прочтения и решения по делу.
2. Дать быстрый вход через колокольчик, отбор по месту и событию, поиск по номеру и переход к основанию. Не создавать складских фактов из уведомлений.
3. Проверить персональное прочтение выбранных версий, безопасный повтор и обновление после потери связи. Учитывать смену роли, организации и прав.
4. Выполнить AT-02/09/45/47/48 на PostgreSQL и через HTTPS, проверить RU/KY, Light/Dark, доступность и адаптивность. [Шаблон](REPORT-TEMPLATE.md).
