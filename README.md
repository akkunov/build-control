# BUILD CONTROL

> **Дизайн Figma · 29.12.2026** — [Продолжить на другом компьютере](docs/design/README.md) · [Запрос для Codex](docs/design/CODEX-START.txt) · [Инвентаризация](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2040-483501) · [Карта сценариев](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2040-483633&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2040%3A483633&page-id=1%3A160&hide-ui=1) · [Версии пяти файлов](docs/design/VERSIONS.md).
> Ветка `design/director-figma` предназначена для передачи макетов. Разделы ниже относятся к исходной версии приложения в этой ветке.

DEV-00.1 поднимает веб-приложение Next.js, API NestJS и PostgreSQL. Веб показывает диагностическую страницу, API отдаёт liveness, readiness и OpenAPI. [Состояние проекта](docs/PROJECT-STATE.md) и [утверждённые решения](docs/specifications/APPROVALS.md) описывают границы проекта.

## Установка

Установите [Node.js 24.24.0](https://nodejs.org/en/blog/release/v24.24.0), Git и Docker с плагином Compose v2. В Windows используйте Docker Desktop в режиме Linux-контейнеров. В Linux используется Docker Engine и плагин Compose.

```text
node --version
npm install --global pnpm@12.28.0
pnpm --version
pnpm install --frozen-lockfile
pnpm db:generate
```

Если PowerShell блокирует запуск файлов `.ps1`, используйте `npm.cmd` и `pnpm.cmd`. Генерация Prisma Client и сборка работают без запущенной БД.

Скопируйте настройки в корне репозитория.

| Среда | Команда |
| --- | --- |
| Windows PowerShell | `Copy-Item .env.example .env` |
| Linux | `cp .env.example .env` |

В `.env` задайте два разных локальных пароля и повторите их в соответствующих URL. Для URL используйте пароли из букв и цифр либо заключите специальные символы в percent-encoding. `foundation_migrate` — владелец локальной базы и superuser этого изолированного контейнера. `foundation_runtime` умеет подключаться и выполнять `SELECT 1`. Доступа к таблице миграций и пробной таблице у этой роли нет.

Файл инициализации ролей применяется при первом запуске пустого тома. Изменение `.env` при существующем томе требует отдельно сменить пароли в локальной БД. Не подключайте production DSN к этим командам.

## Запуск

```text
docker compose config --quiet
docker compose up -d --wait
pnpm db:migrate:deploy
pnpm dev
```

| Проверка | Адрес по умолчанию |
| --- | --- |
| Веб-страница | `http://127.0.0.1:3000/` |
| Web health | `http://127.0.0.1:3000/health` |
| API live | `http://127.0.0.1:4000/api/v1/health/live` |
| API ready | `http://127.0.0.1:4000/api/v1/health/ready` |
| OpenAPI JSON | `http://127.0.0.1:4000/api/v1/openapi.json` |

Проверяйте эти адреса через `Invoke-RestMethod` в PowerShell или `curl -i` в Linux. Остановка PostgreSQL переводит readiness в HTTP 503, liveness продолжает отвечать HTTP 200. При необходимости повторите `pnpm db:migrate:deploy` и убедитесь, что Prisma сообщает об отсутствии ожидающих миграций.

Измените `POSTGRES_PORT` и порт в обоих URL, если 5432 занят. Измените `API_PORT` в `.env`, если 4000 занят. Веб можно запустить отдельно на другом порту через `pnpm --filter @build-control/web dev --port 3100`. Если readiness вернул 503, проверьте `docker compose ps`, совпадение порта и пароль runtime-роли. При ошибке отсутствующего Prisma Client выполните `pnpm db:generate`.

Для штатной остановки завершите `pnpm dev` через Ctrl+C и выполните `docker compose stop`. Именованный том с локальными данными сохранится.

## Локальный прогон CI

```text
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm db:generate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:integration
pnpm test:smoke
git diff --check
```

Для проверки секретов используйте Gitleaks 8.30.1 и команду `gitleaks git --redact --log-opts=--all`. В CI проверяется контрольная сумма его архива.

`pnpm test` проверяет health, валидацию env, OpenAPI и SHA-256 оригиналов. `pnpm test:integration` создаёт отдельный Compose project со случайным именем, портом и паролями, дважды запускает migration deploy, проверяет права runtime, реальный rollback и HTTP-ответы при остановке БД. Команда удаляет только собственный временный том. Она не использует URL из локального `.env`.

Без Docker можно указать каталог бинарников PostgreSQL 18.7 через `FOUNDATION_PG_BIN`. Скрипт создаст отдельный временный кластер и выполнит те же тесты. На Windows задайте `$env:FOUNDATION_PG_BIN = 'C:\path\to\pgsql\bin'`, на Linux — `export FOUNDATION_PG_BIN=/path/to/pgsql/bin`.

`pnpm test:smoke` запускает собранный Next.js через `next start` и проверяет ответ диагностической страницы и `/health` по HTTP.
