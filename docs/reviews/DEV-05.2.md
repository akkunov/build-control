# DEV-05.2 — проверка объёмов плана

IN_PROGRESS. [План](../architecture/DEV-05.2-PLAN.md). База e1074d2, CI main 9/9. Код b0ad0566af97ea720f9d6100fa360a16b1ff00d1. В apps/api добавлены src/modules/projects/plan.ts, test/plan.test.ts и запуск в package.json.

Локально в изолированной копии на Node 26, вне штатного окружения CI, выполнена целевая компиляция TypeScript и тесты из apps/api. Обе команды завершились с кодом 0.

```sh
tsc --ignoreConfig --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2023 --module NodeNext --types node --typeRoots D:/app/build-control/apps/api/node_modules/@types --outDir dist-test test/plan.test.ts test/projects.test.ts
node --test dist-test/test/plan.test.js dist-test/test/projects.test.js
```

9/9, из них 5 предыдущих и 4 новых. OPS-02 проверен на уровне функций одной строки. AT-03 частично покрыт лимитом утверждённой версии, AT-41 — нулевым знаменателем и несовпадением единиц. Точность задаёт доверенный снимок единицы. Масштаб 6 в тестах не фиксирует производственную политику.

В приложении AT-03 и AT-41 остаются NOT_RUN. Нет хранения, API и интеграции с приёмкой. Следующий шаг — сверка офлайн-пакета BUILD_CONTROL_DIR14_Work_Type_Management_v1.0.0_OFFLINE.zip, контракт Catalog/Projects, единицы, сроки и миграции. Затем PostgreSQL, проверки доступа и UI. Финансы отключены.
