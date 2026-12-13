# DEV-01.1 — проверка экспорта Design System

- Статус **BLOCKED** до проверки в Figma Desktop. Подготовлен локальный установочный пакет.
- Ветка `feat/dev-01-1-figma-export`. База и HEAD `2f4e1bb86718b490c6cf610fb8f001cf0bbb2e66`, экспортёр в рабочем дереве. `git ls-remote origin refs/heads/main` вернул этот же SHA. Существующий локальный `apps/web/AGENTS.md` оставлен владельцу.
- DEV-00.1 принят владельцем согласно постановке DEV-01.1. Историческая запись зависимости в реестре — `IN_REVIEW`. Её не редактировали в рамках DEV-01.1. `git merge-base --is-ancestor 9afd62ef2040b5dfb0f418e7e579de87b988e312 HEAD` вернул 0. [Отчёт DEV-00.1](DEV-00.1.md), [PR №1](https://github.com/akkunov/build-control/pull/1).
- Объём: автономный TypeScript-плагин по ADR-004 в `tools/figma-export/`, русская инструкция, ZIP и тесты. Корневые команды подключают его к существующим CI-проверкам типов и тестов. Lockfile и зависимости не менялись. Источники Figma и спецификации не изменялись. Реализация DEV-01.2, React DS, бизнес-модулей и финансов за пределами задачи.

| Gate | Ожидаемое | Факт и команда | Статус |
|---|---|---|---|
| Read-only и offline | Нет мутаций документа и запросов плагина | `manifest.json` содержит `allowedDomains: ["none"]`. В тестах экспорт работает с замороженным графом Figma и минимальным набором методов чтения. Этапы, загрузка выбранных страниц и передача результатов проверены на тестовом API. | 0 / PASS на тестовом API |
| Сырые данные, связи и coverage | Исходные ID, режимы, алиасы, стили, варианты, Auto Layout, SVG и выборочные PNG | `pnpm test:figma-export`. Четыре теста проверяют исходные идентификаторы, Light/Dark, RU, варианты, пакетирование по 32 записи, межресурсные ссылки, циклические алиасы, повторный ID, недоступный ресурс, успешное получение байтов PNG 1× и отказ рендера. | 0 / PASS на тестовом API |
| ZIP и SHA-256 | Воспроизводимая поставка и проверяемое содержимое | `pnpm build:figma-export`, `node tools/figma-export/package.mjs --check`, `python -m zipfile -t tools/figma-export/figma-export-plugin.zip`. Тест сверяет SHA-256 файлов этапа и сохранение обеих записей при одинаковых байтах. | 0 / PASS |
| Репозиторий | Формат, lint, типы, тесты, сборка и smoke | `pnpm db:generate`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:smoke`. Два теста API, четыре теста экспортёра и пять SHA-256 источников. В smoke `/` и `/health` ответили 200. | 0 / PASS |
| Frozen install | Существующий lockfile воспроизводим | `pnpm install --frozen-lockfile --offline`. Lockfile актуален, проверки политик зависимостей пройдены. | 0 / PASS |
| Интеграция PostgreSQL | Миграция, rollback, права и HTTP | `pnpm test:integration` на PostgreSQL 18.7 через Docker. Повторный deploy без новых миграций, подтверждены rollback и права runtime, проверены ответы 200/503. Контейнер и временный том удалены тестом. | 0 / PASS |
| Аудит зависимостей | Нет high advisories | `pnpm audit --audit-level high`. Пять moderate advisories для цепочки Prisma по [отчёту DEV-00.1](DEV-00.1.md). | 0 / PASS для порога high |
| Gitleaks и Git | Сканирование истории и файлов плагина, чистый diff | Gitleaks 8.30.1, `gitleaks git --redact --log-opts=--all`, `gitleaks dir tools/figma-export --redact` и `git diff --check`. Утечек и ошибок diff не найдено. | 0 / PASS |
| Native Figma | Установка, живые SVG/PNG обеих тем, выгрузка без сети, сравнение документа до и после | В сессии отсутствует открытый исходный документ и его подтверждённый ключ. Процедура описана в [инструкции](../../tools/figma-export/README.md). | NOT_RUN |
| Production OPS/AT | Отдельные сценарии отсутствуют в контракте DEV-01.1 | Операционные сценарии приложения не запускались. | N/A |

Проверки выполнялись на Windows с Node.js 24.24.0 и pnpm 12.28.0. При первых запусках typecheck и build получили дублирующий `LayoutProps` из локальных `.next/dev/types` и `.next/types`. Ранее сгенерированная папка `.next/dev/types` перемещена в игнорируемый каталог `.foundation-cache/dev-01-1-original-next-dev-types`, повторные проверки завершились с кодом 0.

SHA-256 [установочного ZIP](../../tools/figma-export/figma-export-plugin.zip) — `dbd696ce23b00b5422e6b89bc40b1c4ea864a5c1db614640fdec14ede085ca3a`.

Плагин читает только открытый файл. Когда API скрывает ключ, оператор вводит его вручную. Удалённые ресурсы доступны в пределах данных редактора, холодное открытие файла или страницы может потребовать сеть от самого Figma Desktop. Выбор SVG и PNG выполняется по ID или выделению. Слои записываются в исходном виде, без переключения режимов. Для сверки на реальном исходнике нужны существующие Light/Dark фреймы и представитель каждого вида ресурса. [Plugin Manifest](https://developers.figma.com/docs/plugins/manifest/), [Plugin API](https://developers.figma.com/docs/plugins/api/figma/).

Следующая задача — DEV-01.2 после живого прогона и приёмки DEV-01.1 владельцем.
