# ROLE-INVENTORY-15 — инвентаризация у кладовщика

**IN_PROGRESS** · 31.12.2026 · Локальная ветка `codex/role-inventory-15`. База [63f3408](https://github.com/akkunov/build-control/commit/63f340816bc938ae0ee492145dca9f28604b4a21).

## Объём и план

Владелец [принял этап 14 и поручил завершить этап 15](../specifications/APPROVALS.md). Состав определён по [порядку разделов WH](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/design/warehouse/README.md) после инструментов. Источники — [WAREHOUSE-INVENTORY-01](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/reviews/WAREHOUSE-INVENTORY-01.md), [карта состояний](https://github.com/akkunov/build-control/blob/e2dff650b7555a3f3b4fd92ccee8f17279228c9c/docs/reviews/WAREHOUSE-INVENTORY-01-map.md), [BUS-05](../specifications/BUS-05.md) и [LC-F02](../acceptance/LIFECYCLE-01.md). В [реестре](../tasks/registry.json) приняты DEV-11.1, DEV-11.2, DEV-11.4, [ROLE-INVENTORY-06](ROLE-INVENTORY-06.md), [ROLE-QUARANTINE-13](ROLE-QUARANTINE-13.md) и [ROLE-EQUIPMENT-14](ROLE-EQUIPMENT-14.md).

1. Сохранить план, места, журнал, расписание, прерывание, полный охват и независимую проверку. Дополнить сравнение резервом на момент блокировки, историей движения и открытыми делами.
2. Сверять инвентарные номера, фиксировать находки, исключить дубли и связать акт с конкретным замером без автоматической корректировки запасов.
3. Восстанавливать черновики без проведения. При потере ответа проверять запись на сервере до повтора. Сохранить ограничения доступа и слепой ввод.
4. Проверить OPS-17–19, AT-02/31/34–39/44/45/48 на PostgreSQL и в браузере по HTTPS, обе роли, RU/KY, обе темы, мобильные и настольные ширины. Повторить инженерные проверки, LC и восстановление базы.
