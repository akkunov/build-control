# DEV-00.1 — версии foundation

Проверка метаданных npm и релизов выполнена 10.12.2026 UTC. Exact-версии закреплены в `.node-version`, манифестах и `pnpm-lock.yaml`. Повторная проверка метаданных для каждой строки npm — `npm view <package>@<version> version engines peerDependencies deprecated dist.integrity --json`. Необязательные peers не устанавливались для задач вне foundation.

| Компонент | Exact | Node engines и применимые peers |
| --- | --- | --- |
| Node.js | 24.24.0 LTS | Декабрьский security-релиз. Версия совпадает для локального проекта и CI. |
| pnpm | 12.28.0 | Node ≥18. `strictPeerDependencies` и `engineStrict` включены. |
| PostgreSQL | 18.7 | Поддерживаемая линия 18. Подтверждён официальный Docker-тег `postgres:18.7`. Том монтируется в `/var/lib/postgresql`. |
| Next.js | 16.5.1 | Node ≥20.9. React и React DOM допускают стабильную 19.x. |
| React / React DOM | 19.3.1 / 19.3.1 | Peer React у React DOM — `^19.3.1`. |
| NestJS common/core/platform-express | 11.2.12 | Core требует Node ≥20. Nest peers — `^11.0.0`, RxJS — `^7.1.0`, reflect-metadata — `^0.1.12 || ^0.2.0`. Архитектурная линия 11 сохранена. |
| NestJS Swagger | 11.4.8 | Common и Core `^11.0.1`, reflect-metadata `^0.1.12 || ^0.2.0`. Линия 12 Swagger требует NestJS 12. |
| Prisma CLI / Client / adapter-pg | 7.8.0 | CLI и Client требуют Node `^20.19 || ^22.12 || >=24.0`, TypeScript ≥5.4.0. Три пакета одной версии. |
| pg | 8.23.1 | Node ≥16. Опциональный `pg-native` не используется. |
| TypeScript | 6.0.3 | Node ≥14.17. `typescript-eslint` требует `>=4.8.4 <6.1.0`. |
| ESLint / @next/eslint-plugin-next / typescript-eslint | 10.16.0 / 16.5.1 / 8.75.0 | ESLint допускает Node ≥24. Typescript-eslint допускает ESLint 8.57, 9 или 10 и Node ≥21.1.0 на выбранной линии. Правила Next подключаются через официальный плагин. |
| Turbo / Prettier / tsx | 2.11.14 / 3.10.2 / 4.23.15 | Prettier требует Node ≥14, tsx — Node ≥18. |
| zod / reflect-metadata / rxjs | 4.6.7 / 0.2.2 / 7.8.2 | Серверная проверка окружения и явные зависимости Nest. |
| @types/node / @types/pg | 24.19.4 / 8.23.1 | Соответствуют основным версиям рантайма и драйвера. |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0 | Типы DOM требуют React types `^19.3.0`. |

## Решения о совместимости

- **ADR DEV-00.1, рантайм.** Preinstall Prisma 7.8.0 при запуске на Node.js 26.15.0 предупредил, что эта версия CLI явно распознаёт линии 20, 22 и 24. Используется поддерживаемый декабрьский патч 24.24.0 из предусмотренного в STACK.md резерва.
- TypeScript 6.0.3 выбран по опубликованным peer-ограничениям. TypeScript 7.0.2 рассмотрен и отложен до совместимых версий инструментов.
- Полный preset `eslint-config-next@16.5.1` отклонён после строгой проверки peers ESLint 10. Правила Core Web Vitals подключены из `@next/eslint-plugin-next` той же версии.
- Prisma 7.10.1 и 7.9.1 проверены по опубликованным зависимостям. Обе версии фиксируют Studio 0.33.0, который прямо требует ряд пакетов `@visx@4.0.1-alpha.0`. Prisma 7.8.0 использует Studio 0.27.3 без этих прямых alpha-зависимостей. Внутренний пакет Prisma с хешем движка фиксируется самим стабильным релизом.
- Текущее состояние advisory-аудита, проверки Windows-рантайма и CI зафиксировано в [отчёте DEV-00.1](../reviews/DEV-00.1.md).

## ADR DEV-00.1, патчи транзитивных зависимостей Prisma

Первый аудит Prisma 7.8.0 завершился с тремя high advisories. Для зависимостей CLI в `pnpm-workspace.yaml` заданы точечные временные overrides. Проверка peers остаётся строгой. CI продолжает выполнять аудит полного lockfile.

| Транзитивная зависимость | Exact | Причина |
| --- | --- | --- |
| `@prisma/config > deepmerge-ts` | 8.0.2 | Prisma 7.10.1 использует эту версию. Открытие конфигурации, генерация и миграции проверяют задействованные вызовы. [Advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx). |
| `@prisma/config > effect` | 3.22.1 | Первая исправленная стабильная версия той же линии 3.x. [Advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw). |
| `prisma > mysql2` | 3.26.4 | Исправленная стабильная версия той же линии 3.x, прошедшая политику возраста релиза pnpm. MySQL входит в пакет CLI, приложение и тесты используют PostgreSQL. [Advisory](https://github.com/advisories/GHSA-3f6p-5ww8-9rcr). |

При обновлении Prisma проверить фактические зависимости CLI и убрать соответствующие overrides, когда upstream закрепит исправленные стабильные версии.

## DEV-02.2 — Accessibility QA

`axe-core@4.14.1` закреплён после проверки npm 13.12.2026 UTC. Engines — Node >=4, peer-зависимостей нет. Playwright Chromium загружает скрипт axe из devDependency только при тестировании Storybook. Аудит полного lockfile сохранён. [Метаданные npm](https://registry.npmjs.org/axe-core/4.14.1) · [Документация axe-core](https://github.com/dequelabs/axe-core).

## Источники

- [Node.js 24.24.0](https://nodejs.org/en/blog/release/v24.24.0), [рассмотренный Node.js 26.15.0](https://nodejs.org/en/blog/release/v26.15.0), [pnpm 12.28](https://github.com/pnpm/pnpm/releases/tag/v12.28.0).
- [Next.js 16.5.1](https://github.com/vercel/next.js/releases/tag/v16.5.1), [Next.js Security Advisories](https://github.com/vercel/next.js/security/advisories), [React releases](https://github.com/facebook/react/releases).
- [NestJS 11.2.12](https://github.com/nestjs/nest/releases/tag/v11.2.12), [Swagger 11.4.8 registry](https://registry.npmjs.org/@nestjs/swagger/11.4.8).
- [Prisma 7.8.0 registry](https://registry.npmjs.org/prisma/7.8.0), [Prisma 7.8.0 release](https://github.com/prisma/prisma/releases/tag/7.8.0), [Prisma 7 system requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements).
- [PostgreSQL 18.7](https://www.postgresql.org/docs/18/release-18-7.html), [официальный образ Docker](https://hub.docker.com/_/postgres).
