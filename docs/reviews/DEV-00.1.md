# DEV-00.1 — проверка foundation

- Статус: IN_REVIEW. Приёмка владельцем ожидается. [PR №1](https://github.com/akkunov/build-control/pull/1).
- Ветка `feat/dev-00-1-foundation`, база `864d519dd0bc22f17215bef59fc90a41cb3247c9`, проверенный коммит реализации `9afd62ef2040b5dfb0f418e7e579de87b988e312`.
- Объём: pnpm/Turbo workspace, диагностическая страница Next.js, health/OpenAPI NestJS, PostgreSQL/Prisma, миграция `foundation_probe`, CI и README. Исправление проверки версии PostgreSQL находится в `apps/api/test/postgres.integration.ts`.
- Зависимостей в реестре нет. Для DEV-00.1 отдельных OPS/AT нет. Production AT-01–48 имеют статус `NOT_RUN_APP`.

| Gate | Ожидание | Фактическая проверка | Результат |
| --- | --- | --- | --- |
| F-01 | Exact stable pins и совместимость | Node.js 24.24.0, pnpm 12.28.0, Turbo 2.11.14, TS 6.0.3, Next.js 16.5.1, React/React DOM 19.3.1, NestJS 11.2.12, Prisma 7.8.0, PostgreSQL 18.7. Полная матрица и ADR в [VERSIONS-LOCK.md](../architecture/VERSIONS-LOCK.md). | PASS |
| F-02 | Чистый frozen install, один lockfile | `pnpm install --frozen-lockfile` в отдельной чистой копии Windows и в Linux CI. Строгие engine/peer и supply-chain проверки. Git содержит только один lockfile менеджера пакетов, `pnpm-lock.yaml`. | 0 / PASS |
| F-03 | Генерация, формат, lint, типы, тесты, сборка | `pnpm db:generate`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Windows и Linux CI. Turbo выполнил typecheck и build обоих приложений, локально без попаданий в кэш. Два теста health, без пропусков. | Все команды 0 / PASS |
| F-04 | Реальный PostgreSQL, первичная и повторная миграции | На Linux CI `docker compose config --quiet` и `up -d --wait` завершились успешно. В Linux CI и Windows native два запуска `pnpm db:migrate:deploy` применили одну миграцию, затем сообщили `No pending migrations to apply`. | 0 / PASS |
| F-05 | live/ready на реальной БД, 503 при остановке, live 200 | `pnpm test:integration` на Windows с PostgreSQL 18.7. До остановки БД live 200 и ready 200. После остановки ready 503 в пределах таймаута теста 3,5 с и live 200. | 0 / PASS |
| F-06 | Реальный rollback и проверка прав | `pnpm test:integration` подтвердил одну завершённую миграцию, отсутствие строки после исключения внутри транзакции и запрет записи для `foundation_runtime` (`42501`). Временный кластер остановлен и удалён. | 0 / PASS |
| F-07 | Production HTTP и отсутствие утечки | `pnpm test:smoke` на Windows. Next `/` и `/health` вернули 200. Русский заголовок присутствует в HTML, маркер серверных переменных отсутствует. | 0 / PASS |
| F-08 | CI и PR | Повторный GitHub Actions на `9afd62e` прошёл frozen install, аудит, Gitleaks, генерацию, статические проверки, тесты, сборку, Compose, интеграцию PostgreSQL/API и web smoke. Открыт PR в `main` от базового коммита `864d519`. [Успешный push CI](https://github.com/akkunov/build-control/actions/runs/48771494285), [PR №1](https://github.com/akkunov/build-control/pull/1). | 0 / PASS |
| F-09 | Хеши оригиналов, границы scope | `node scripts/check-sources.mjs` в `pnpm test` подтвердил все пять SHA-256 из `SOURCE-HASHES.json`. Единственная прикладная миграция создаёт инфраструктурную пробную таблицу. API ограничен health/OpenAPI, веб содержит диагностическую страницу. | 0 / PASS |
| F-10 | Инструкции, отчёт и Git | Команды сверены с README, отчёт и статус подготовлены, `git diff --check` выполнен для исходного коммита и исправления. | 0 / PASS |

## Ошибки интеграционного теста

- В Linux CI `SHOW server_version` вернул поле `server_version`, а тест читал `version`. Запрос теперь возвращает `current_setting('server_version_num') AS version`, а проверка требует точное значение `180007`. [Исходный запуск `4ff79ba`](https://github.com/akkunov/build-control/actions/runs/48768819046).
- В Windows после этой правки тест дошёл до проверки записи от runtime-роли. Драйвер вернул отказ PostgreSQL `42501` в `cause.originalCode`. Проверка теперь требует этот SQLSTATE. Запрос по-прежнему выполняется через Prisma и ту же runtime-роль.

## Безопасность и доказательства

- `pnpm audit --audit-level high` вернул 0. Полный аудит показал пять moderate advisories: четыре для `@hono/node-server@1.19.11` и один для `valibot@1.2.0`. `pnpm why` показал общий путь через `@prisma/dev@0.24.3` в пакете `prisma@7.8.0`. Команды проекта используют `generate` и `migrate deploy`. Сервер `prisma dev` в приложении и CI не запускается. Точечные исправления трёх исходных high advisories зафиксированы в ADR версий. [Hono GHSA-92pp-h63x-v22m](https://github.com/advisories/GHSA-92pp-h63x-v22m), [GHSA-frvp-7c67-39w9](https://github.com/advisories/GHSA-frvp-7c67-39w9), [GHSA-rmxm-3fg6-px4f](https://github.com/advisories/GHSA-rmxm-3fg6-px4f), [GHSA-jpvv-r467-5p4w](https://github.com/advisories/GHSA-jpvv-r467-5p4w), [Valibot GHSA-5qjj-4xww-7phc](https://github.com/advisories/GHSA-5qjj-4xww-7phc).
- `gitleaks git --redact --log-opts=--all` вернул 0 локально и в Linux CI исходного коммита. Логи прогона Windows доступны в `.foundation-cache/clean-*.log` и `.foundation-cache/native-test-integration.log`.
- PostgreSQL native запущен из официального архива EDB с проверенным SHA-256 под обычной учётной записью Windows вне песочницы. Внутри песочницы `pg_ctl` завершился ошибкой создания restricted token (Windows 87/3). Docker Engine в локальной среде отсутствует. Compose проверен на Linux CI. [Архивы PostgreSQL для Windows](https://www.enterprisedb.com/download-postgresql-binaries).
- В исходной рабочей копии найдены шесть повреждённых `.cmd` из `node_modules/.bin`. Они восстановлены из результатов чистой установки с путями текущей копии. Повторный корневой typecheck и build выполнили обе задачи Turbo, production smoke прошёл. Генерируемые файлы игнорируются Git.
- SHA-256 BUS-05 `19130b6146a9df3d9c58ae36efd7df93708ac4a4388566f4feb3c9a68f585485`, LIFECYCLE-01 `a9b2272e99e316db3b6bf26f9103fd5c4e51f15819ace5d30c935672e4bc8ce3`. Полный список в [SOURCE-HASHES.json](../../SOURCE-HASHES.json).
- Следующая задача по DAG — DEV-01.1 после закрытия gate и приёмки DEV-00.1 владельцем.
