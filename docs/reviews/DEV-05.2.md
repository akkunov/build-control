# DEV-05.2 — проверка объёмов плана

IN_PROGRESS. [План](../architecture/DEV-05.2-PLAN.md). База e1074d2, CI main 9/9. Код b0ad0566af97ea720f9d6100fa360a16b1ff00d1. В apps/api добавлены src/modules/projects/plan.ts, test/plan.test.ts и запуск в package.json.

Локально в изолированной копии на Node 26, вне штатного окружения CI, выполнена целевая компиляция TypeScript и тесты из apps/api. Обе команды завершились с кодом 0.

```sh
tsc --ignoreConfig --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2023 --module NodeNext --types node --typeRoots D:/app/build-control/apps/api/node_modules/@types --outDir dist-test test/plan.test.ts test/projects.test.ts
node --test dist-test/test/plan.test.js dist-test/test/projects.test.js
```

9/9, из них 5 предыдущих и 4 новых. OPS-02 проверен на уровне функций одной строки. AT-03 частично покрыт лимитом утверждённой версии, AT-41 — нулевым знаменателем и несовпадением единиц. Точность задаёт доверенный снимок единицы. Масштаб 6 в тестах не фиксирует производственную политику.

В приложении AT-03 и AT-41 остаются NOT_RUN. Нет хранения, API и интеграции с приёмкой. Следующий шаг — сверка офлайн-пакета BUILD_CONTROL_DIR14_Work_Type_Management_v1.0.0_OFFLINE.zip, контракт Catalog/Projects, единицы, сроки и миграции. Затем PostgreSQL, проверки доступа и UI. Финансы отключены.


## 20.12.2026 — хранение плана

295b50f65a66465cbbbe96303f10402a593c07d5. Миграция 20261220000000_work_plans, тесты access.integration.ts и postgres.integration.ts. Справочники единиц и видов работ, постоянная привязка строки к зоне и единице, срок и ограничения в утверждённой версии. NUMERIC без автоматического округления, точность ограничивается единицей. Права приложения только на вставку и чтение.

[Первый запуск](https://github.com/akkunov/build-control/actions/runs/50587982545) остановился на сравнении формы ошибки Prisma при ожидаемом отказе 23503. Повтор проверяет SQLSTATE в сообщении адаптера. Результат проверять на HEAD PR №22. Отдельный тест обновления заполненной базы пока не выполнен. Слой команд, проверка принятого объёма под блокировкой, аудит, outbox, API и DIR-14 ещё не подключены.
