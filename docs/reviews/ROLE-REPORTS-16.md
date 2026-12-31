# ROLE-REPORTS-16 — отчёты кладовщика

**IN_PROGRESS** · 31.12.2026 · Локальная ветка `codex/role-reports-16` от [9b3f72e](https://github.com/akkunov/build-control/commit/9b3f72e795509e67d4de2fd003fefe6e2a7819fc).

## Границы и план

[Владелец](../specifications/APPROVALS.md) принял этап 15, разрешил его публикацию и завершение этапа 16. По [порядку разделов WH](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/design/warehouse/README.md) после инвентаризации идут отчёты, уведомления и профиль. Уведомления уже реализованы в общем пакете [ROLE-ALERTS-08](ROLE-ALERTS-08.md), [ROLE-PROFILES-13](ROLE-PROFILES-13.md) ожидает отдельной приёмки. Перечень разделов не задаёт число этапов до выпуска.

[WAREHOUSE-REPORTS-01](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/reviews/WAREHOUSE-REPORTS-01.md) · [Карта](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/reviews/WAREHOUSE-REPORTS-01-map.md) · [OPS-20](../specifications/BUS-05.md). Принятые зависимости по [реестру](../tasks/registry.json) — DEV-11.2, DEV-11.3, ROLE-REPORTS-07, ROLE-EQUIPMENT-14 и ROLE-INVENTORY-15.

1. Уточнить срез по времени проведения, склад, место, единицы и детали всех шести отчётов. Сохранить разделение ролей и доступность источников.
2. Проверить расход, последнее измерение без повторного суммирования, сроки оборудования и движение между местами. Сохранить точные десятичные значения.
3. Сверить PDF и XLSX с отобранными данными. Проверить безопасный повтор, срок хранения, отзыв назначения, потерю сети и размер файла.
4. Выполнить AT-02/40/41/45/47/48 на реальной базе и через HTTPS, проверить RU/KY, темы, доступность и поддерживаемые ширины, собрать материалы приёмки. Путь проверки проходит от `/reports` через фильтры и строку до документа, выгрузки и возврата к результатам.
