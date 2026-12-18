# DEV-04.2 C4 — проверка безопасности и интерфейсов, 17.12.2026

Статус пакета: **IN_PROGRESS / BLOCKED_ENV**, приёмка и merge не выполнены. Владелец разрешил одним пакетом сверить локальную копию, проверить C4, исправить найденные проблемы интерфейса и сохранить Evidence. Финансы и DEV-TOOLING-01 остаются PAUSED; используется только разрешённый локальный QA.

## Исходное состояние и сохранность

- GitHub: `feat/dev-04-2-rev-01-better-auth`, draft PR [№17](https://github.com/akkunov/build-control/pull/17), проверенный исходный HEAD `1ce69896d0a30ddc690354ffa93cec5d96af8b71`; база — PR №15, без merge.
- Локальный `D:\build-control`: HEAD `62448ba1570f945ead2474f2beaaf4667a105c66`, пять изменённых tracked-файлов и ранее существовавшие untracked Evidence. Эта копия не изменялась. Четыре файла совпали с GitHub после нормализации EOL. Локальный `postgres.integration.ts` имеет blob `4ccc33984880cdd34f2b606bfd700653e1cb9068` и точно совпадает с опубликованным `523a126`; ему недостаёт новых проверок logout/admin lock из `1ce6989`, а не пользовательской функциональности.
- QA выполнен в отдельном `repo-c4` в рабочем пространстве агента. Сначала восстановлен commit `62448ba`, затем перенесены 14 точных GitHub blobs. Отдельным Git index проверено полное дерево baseline: `32b5e489341628888fb4ec5f387c69ffb651b1cc`, совпадает с деревом `1ce6989`. Поэтому локальный HEAD клона и проверенная исходная GitHub-ревизия различаются; проверена идентичность содержимого, а не заявлен несуществующий checkout HEAD.
- `pnpm-lock.yaml` не менялся; SHA-256 `183839a0183322f4085d0916b3c22e05cd4d817e880979ca9557e6b43ced1562`, совпадает с локальной копией владельца. Node 24.24.0, pnpm 12.28.0, TypeScript 6.0.3, Next.js 16.5.1, React 19.3.1, Better Auth/Prisma adapter 1.7.30, Prisma 7.8.0, Playwright 1.65.2 / Chromium 159.0.8154.6.
- Повторная frozen-установка BLOCKED: служебный `pnpm-store-operation-locks/all-stores.lock` недоступен sandbox. Существующие зависимости скопированы внутрь изолированной копии с сохранением версий и переназначением внутренних workspace-ссылок. Первоначальная ссылка на внешний vendor-каталог приводила к отказу Turbopack; после копирования стандартный build прошёл. В логах `pnpm run` сохраняются предупреждения о неудавшейся предварительной установке; команды проверок действительно выполнялись и завершились с указанными exit codes. Этот QA не заменяет fresh frozen install.

## Изменения

1. Для `/login` и `/admin` подключён существующий `bc-type-auth-body-default`; административные заголовки используют существующие классы DS. Устранён Times New Roman в пояснениях и административных заголовках. Нулевой margin body действует только на этих страницах, как в существующем shell. Новых токенов, зависимостей и бизнес-правил нет.
2. В `test:auth:browser` добавлена отдельная настоящая HTTP-проверка `/admin`: RU/KY × Light/Dark × 320/390/1440. Проверяются закрытый вход, отсутствие запросов к API, axe, клавиатурный фокус, отсутствие переполнения, правильная локаль, тема, название страницы, Inter и отсутствие ошибок renderer/console.
3. `scripts/auth-ui-audit.mjs` переиспользуется в существующем HTTPS gate для шести состояний: вход администратора, восстановление, административный кабинет с выбранным пользователем, вход бизнес-пользователя, подтверждённая сессия и форма смены пароля. Это ещё 72 запланированные проверки, **NOT_RUN из-за запрета запуска БД**. Поддельных сессий и моков нет. Снимки секретных полей маскируются; cookie, токены, пароли и коды не сохраняются. Ожидаемая HTTP 401 учитывается только для session endpoint в явно анонимных состояниях.
4. Сами серверные исправления блокировки admin command/logout и строгого пустого JSON logout уже присутствовали в исходном `1ce6989`; новая реализация backend в этом checkpoint не добавлялась.

## Выполненные проверки

| Проверка | Команда / ожидаемое | Факт |
| --- | --- | --- |
| Форматирование | `pnpm format:check` | PASS, exit 0 |
| Lint | `pnpm lint` | PASS, exit 0 |
| Словари и hardcoded JSX | `pnpm test:i18n` | PASS, 5/5, exit 0 |
| Генерация клиента | `pnpm db:generate` | PASS, Prisma 7.8.0, exit 0 |
| API typecheck/build | `pnpm --filter @build-control/api typecheck` / `build` | PASS, оба exit 0 |
| Общие типы | `pnpm typecheck` | PASS, 4 задачи Turbo + дополнительные tsc, exit 0 |
| Общие тесты / source hashes | `pnpm test` | PASS: health 3, export 7, tokens 4, i18n 5, navigation 2; 5 исходных SHA-256; без skipped, exit 0 |
| Общая сборка | `pnpm build` | PASS, API и Web, exit 0 |
| Web после исправления типографики | `pnpm --filter @build-control/web build` | PASS, exit 0; стандартный Turbopack и встроенная проверка TypeScript |
| Вход и admin по HTTP | `pnpm test:auth:browser` | PASS, 2/2 теста, 24 конфигурации, 24 PNG, axe 0, нет переполнения и отправки credentials/API-запросов |
| Production smoke | `pnpm test:smoke` | PASS, `/` и `/health` 200, exit 0 |
| Настройки RU/KY | `pnpm test:i18n:browser` | PASS, 8 сочетаний + восстановление после перезапуска, exit 0 |
| Зависимости production | `pnpm audit --prod --json` | PASS, exit 0; 243 dependencies, 0 известных advisories |
| Все зависимости | `pnpm audit --json` | exit 1: 5 Moderate, 0 High/Critical; разбор ниже, не объявлен чистым аудитом |
| Секреты изменённых файлов | Gitleaks 8.30.1 `git --staged --redact=100` | PASS, 0 утечек; это не повтор полного исторического сканирования |
| Настоящий PostgreSQL | `pnpm test:integration`, штатный `FOUNDATION_PG_BIN` | BLOCKED_ENV, exit 1 до миграций/интеграционных assertions |
| Настоящий HTTPS E2E | `pnpm test:auth:e2e` | BLOCKED_ENV, exit 1 до миграций/браузерного auth; 72 новых HTTPS UI-конфигурации NOT_RUN |

Пройденные общие typecheck/test/build выполнены до чисто визуального исправления. После него повторены Web build с TypeScript и 24-конфигурационный browser gate; финальные format/lint выполняются на итоговом содержимом. Исторический owner LOCAL_PASS на прежнем checkpoint сохранён и не переносится на новые PostgreSQL assertions.

## Блокеры окружения и CI

Docker: доступ к `npipe/docker_engine` запрещён текущему sandbox-пользователю. Штатная альтернативная ветка `scripts/integration.mjs` с PostgreSQL 18.7 выполнила `initdb`, но `pg_ctl` не смог создать restricted token и запустить сервер (Windows errors 87/3). База не использовалась для assertions; временные каталоги были удалены штатным finally. Права, authentication PostgreSQL, sandbox и системные сервисы не изменялись; обход запрета не выполнялся.

Для исходного SHA [CI №428](https://github.com/akkunov/build-control/actions/runs/50001716803) / [№429](https://github.com/akkunov/build-control/actions/runs/50001722943) — FAIL. №429 проверен также в авторизованном браузере: все восемь заданий не были запущены из-за неудачных платежей аккаунта либо необходимости увеличить spending limit. Это установленная причина отсутствия steps и логов в этом запуске. Конкретная проблема оплаты/лимита не уточнялась, настройки Billing не менялись. Не переносить этот диагноз автоматически на все исторические запуски. Для опубликованного нового SHA требуется отдельная проверка CI; удалённый PASS не заявляется.

## Зависимости и остаточные риски

| Advisory | Установлено / исправлено | Результат разбора |
| --- | --- | --- |
| [GHSA-92pp-h63x-v22m](https://github.com/advisories/GHSA-92pp-h63x-v22m) | `@hono/node-server` 1.19.11 / ≥1.19.13 | Moderate; dev-цепочка `prisma > @prisma/dev`, middleware/static paths |
| [GHSA-frvp-7c67-39w9](https://github.com/advisories/GHSA-frvp-7c67-39w9) | тот же пакет / ≥1.19.15 | Moderate; Windows static path traversal |
| [GHSA-rmxm-3fg6-px4f](https://github.com/advisories/GHSA-rmxm-3fg6-px4f) | тот же пакет / ≥2.1.3 | Moderate; повторное декодирование static paths; необходимый major нельзя навязать override без совместимости |
| [GHSA-jpvv-r467-5p4w](https://github.com/advisories/GHSA-jpvv-r467-5p4w) | тот же пакет / ≥1.19.18 | Moderate; backslash / proxy path controls |
| [GHSA-5qjj-4xww-7phc](https://github.com/advisories/GHSA-5qjj-4xww-7phc) | `valibot` 1.2.0 / ≥1.4.2 | Moderate; dev-цепочка `@prisma/dev`, flatten/record errors |

Все findings помечены audit как `dev: true`. В API применяется Nest/Express; запуск Prisma dev server не является частью проверенных start-команд. Это статический вывод о текущем пути выполнения, не доказательство невозможности эксплуатации при иной публикации dev tools. До production нужны отдельная проверка deployment dependency closure и совместимое обновление dev-цепочки. Не менять lockfile и не добавлять overrides вслепую.

Дополнительно прочитаны [официальный security release Better Auth от 03.11.2026](https://better-auth.com/blog/security-release-2026-11-03) и [GHSA-fvxx-76fc-893x](https://github.com/better-auth/better-auth/security/advisories/GHSA-fvxx-76fc-893x). Указанные там исправления входят начиная с 1.7.16; locked 1.7.30 не входит в приведённый stable affected range. В проекте cookie cache отключён и secondary storage не настроен. Это разбор конкретного advisory, не гарантия отсутствия неизвестных уязвимостей.

## Визуальный и языковой аудит

Просмотрены референс `design/figma/assets/references/AUTH-01-desktop.png` и фактические PNG Light Desktop / Dark Mobile KY до и после исправления. Типографика исправлена по существующему DS; screenshot evidence и вычисленные стили подтверждают Inter. В матрице нет clipping/горизонтального overflow, axe нарушений и ошибок console/renderer.

| Референс / требование | Фактический результат | Решение |
| --- | --- | --- |
| Inter для пояснений и заголовков | До исправления часть текста serif; после — Inter по DS | Исправлено, регрессия добавлена |
| Desktop AUTH-01: две панели и форма 480px | Текущий C2: одна форма до 440px | Существующее отличие; точное соответствие Figma и owner visual acceptance остаются OPEN |
| Исторический Login / телефон, финансовые слоганы | Утверждённый email/password и нефинансовый текст | Бизнес-контракт не менялся, финансовый текст не переносился |
| RU/KY | Все словари/ICU/JSX checks PASS, интерфейсы отрендерены | Проверка терминологии носителем языка остаётся OPEN |
| Полноценные admin/recovery/password HTTPS состояния | Harness расширен, настоящая БД недоступна | NOT_RUN, без visual/application PASS для этих состояний |

PNG административной страницы маскируют password/code поля цветной областью. Это маска Evidence, не стиль приложения. Manual screen reader, Safari, реальные устройства, финальная лингвистическая приёмка и Figma pixel parity не объявляются пройденными.

## Следующий разрешённый шаг

Запустить на этой же ревизии fresh frozen install, `pnpm test:auth:e2e` с разрешённым Docker или штатным native PostgreSQL, получить настоящие migration/rollback/admin lock/logout/72 HTTPS UI результаты. Проверить CI после восстановления возможности запуска заданий аккаунта. После завершения auth gates — итоговая приёмка C4 владельцем; DEV-04.3 остаётся отдельной задачей после DEV-04.2, не начат. MFA локально не требуется; для системного администратора до production обязателен, метод и recovery требуют отдельной спецификации. Merge/deploy не разрешены.

Логи, результаты, source verification, audit JSON и 24 итоговых PNG находятся в `.foundation-cache/c4-qa-20261217`; отдельные PNG до исправления сохранены. Сводка и контрольные суммы долговременного Evidence добавляются рядом с отчётом, без секретов.

Долговременный [BC-C4-QA-20261217-1ce6989.zip](https://chatgpt.com/library?file_id=libfile_70410858c8c0819184f978e5212d117d&account_id=personal): 1 423 992 байта, SHA-256 `38ca7f2b556c0d597705a3fb797cfd9277c6caa95e34a5a0fdad74c105c3fc9d`. В архиве 48 PNG до/после, логи и checksums; снимок сделан до добавления этой записи о публикации. Компактные JSON/логи сохранены в `assets/DEV-04.2/C4-20261217/` этого репозитория.
