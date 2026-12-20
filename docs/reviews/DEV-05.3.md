# DEV-05.3 — бригады и назначения

20.12.2026. IN_PROGRESS. База ce552d4, main 9/9. [План](../architecture/DEV-05.3-PLAN.md). Модель b2aa2dfebfe334eb6280b0dc9a385e89e84797ae в apps/api/src/modules/projects/plan.ts, проверки apps/api/test/plan.test.ts.

В изолированной копии на Node 26.15.0 целевая компиляция tsc --ignoreConfig --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2023 --module NodeNext --types node --typeRoots D:/app/build-control/apps/api/node_modules/@types --outDir dist-test test/plan.test.ts завершилась с кодом 0. node --test dist-test/test/plan.test.js — код 0, 7/7, три новых сценария. Штатный стек проверять в CI ветки.

AT-03 и AT-30 частично проверены на уровне модели. Из 60 при принятых 20 и сдаче 5,000001 можно передать максимум 34,999999 после сверки материалов. Неизвестный статус сверки блокирует передачу. Следующий шаг — БД, серверная авторизация и команды с тестами параллельной выдачи, возврата при ошибке и истории. В приложении эти операции пока NOT_RUN. Интерфейсы не подключены.
