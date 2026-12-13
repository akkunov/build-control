# DEV-02.1 — проверка фундамента Design System

- Статус **ACCEPTED** в реализованном архитектурном объёме. Владелец провёл ручную приёмку Storybook **10/10 PASS**. Проверенный HEAD `8048dc0244f9d02c20c4ace953419a61a6dd0bba` слит разрешённым merge-коммитом `24a8d399853a3032401ffc67ba18dbb24bc42a60`. Полная визуальная приёмка исходной Figma остаётся отдельной. [PR №7](https://github.com/akkunov/build-control/pull/7) · [Push CI](https://github.com/akkunov/build-control/actions/runs/49105493717) · [PR CI](https://github.com/akkunov/build-control/actions/runs/49105500327) · [CI main](https://github.com/akkunov/build-control/actions/runs/49137069463).
- DEV-00.1 принят владельцем в постановке DEV-01.1. У DEV-01.1 подтверждён `PASS_SCOPED_WITH_LIMITATIONS` для проверенных ресурсов, достаточных для DEV-01.2. Исторические native/visual проверки не получают полного PASS. [DEV-00.1](DEV-00.1.md) · [Аудит HANDOFF](../../design/figma/audit/DEV-01.1-FINAL-QA.json) · [Приёмка DEV-01.2–DEV-01.2c](DEV-01.2c.md).
- DEV-02.1 следует существующему DAG. AT-48 частично проверен на демонстрационных поверхностях. Production AT-48 сохраняет `NOT_RUN_APP`. Controls, Application Shell, authentication и бизнес-процессы не реализованы в этом пакете.

## Архитектура и API

```mermaid
flowchart LR
  H[224 файла Figma HANDOFF] --> T[Design tokens и typography]
  H --> U[UI: тема и определения иконок]
  W[Next.js web] --> T
  W --> U
  S[Storybook] --> T
  S --> U
  W --> I[packages/i18n]
  S --> I
```

`@build-control/design-tokens` предоставляет `tokens`, `tokenVar`, типы ключей и CSS-свойств, `./tokens.css`, `./typography` и `./typography.css`. Web и Storybook подключают один CSS. Генератор DEV-02.1 не переписывает CSS/TS токенов и каждый раз верифицирует HANDOFF. Генерация выделена в `pnpm design:generate`.

`@build-control/ui` предоставляет `Icon`, `IconName`, `IconDefinition`, именованные определения `./icons`, чистые функции `./theme`, React-привязку `./theme-client` и базовые стили `./foundation.css`. В React передаётся конкретное определение иконки. Vite вынес все 122 определения в отдельный динамический chunk, используемый галереей. Именованный импорт пригоден для tree-shaking. UI не зависит от i18n или бизнес-модулей; строки и accessible names поступают от потребителя.

Тема web хранится в отдельной cookie `bc-theme`. Сервер передаёт проверенное предпочтение и эффективный `data-theme`. Для System ранний фиксированный скрипт вычисляет тему до body. Подавление ожидаемого различия гидратации ограничено корнем документа в режиме System. React обновляет DOM при смене предпочтения и системного режима; Storybook передаёт те же значения из globals. Cookie языка и текущий locale остаются независимыми. Если в будущем добавится строгая CSP, скрипт потребует разрешённого hash или nonce.

AUTH содержит 15 TEXT, Director — 19. CSS переводит исходный PIXELS без округления, AUTO в `normal`, процентный трекинг в em. У Director отдельно сохранены четыре legacy-стиля. Все настройки ссылаются на исходные style IDs. Экспорт содержит Inter с весами 400, 500, 600 и 700. Файлы Inter не поставляются: используется системный fallback. Поддержка глифов проверена на отрендеренном тексте, визуальное совпадение с Figma не утверждается.

Все исходные иконки имеют viewBox `0 0 24 24`. Для одноцветных контуров генератор сохраняет path-команды, порядок, толщину, cap и join, а цвет заменяется на семантический `currentColor` при рендере. Группы с одними служебными ID не влияют на геометрию. SVG с внешними ссылками, обработчиками, скриптами, произвольными transform или style отклоняются. Путь и SHA-256 присутствуют в каждом производном определении.

## Версии

Node 24.24.0, pnpm 12.28.0, TypeScript 6.0.3 и React/React DOM 19.3.1 сохранены. Storybook и `@storybook/react-vite` 11.0.5 совпадают по версии; npm peer ranges допускают React/DOM 19.x, TS 6.x и Vite 8.x. Vite 8.4.2 требует Node ^20.19.0 или >=22.12.0. Saxes 6.0.0 используется только в Node-генераторе для разбора XML. Правила strict peers и frozen lockfile сохранены. [Storybook React Vite](https://storybook.js.org/docs/get-started/frameworks/react-vite) · [Версия Vite](https://www.npmjs.com/package/vite/v/8.4.2).

## Проверки

| Gate | Команда | Доказательство |
|---|---|---|
| Frozen install и dependency audit | `pnpm install --frozen-lockfile`, `pnpm audit --audit-level high` | Локально PASS, пять moderate из Prisma development |
| Git LFS, 224 SHA-256 | `git lfs fsck`, `pnpm tokens:check` | PASS. 239 переменных, 7 коллекций, 170 CSS свойств, 69 пар и 138 алиасов |
| Unit, i18n и токены | `pnpm test` | PASS. API 2/2, экспортёр 4/4, токены 4/4, i18n 5/5 |
| Mapping, SVG, bootstrap | `pnpm test:design` | PASS, 4/4, в том числе 34 TEXT и 122 SVG |
| Типы, формат, lint | `pnpm typecheck`, `pnpm format:check`, `pnpm lint` | Локальные проверки и Foundation CI |
| Production web/API и Storybook | `pnpm build`, `pnpm build:storybook` | PASS. Известные предупреждения локального изолированного пути Next и размера preview-chunk Storybook |
| PostgreSQL и HTTP smoke | `pnpm test:integration`, `pnpm test:smoke` | PASS. Реальный PostgreSQL, rollback, grants, 200/503 readiness; web SSR и отсутствие серверного canary |
| Browser | `pnpm test:i18n:browser`, `pnpm test:design:browser` | Playwright Chromium: RU/KY, Light/Dark, 320/390/768/1024/1440, SSR, сохранение темы, System, фокус, контраст текста на canvas, отсутствие overflow и ошибок. Проверено управление языком, темой и шириной через панель Storybook. Итоговые прогоны фиксируются по SHA в PR |
| Gitleaks и удалённый gate | Foundation CI | Сохраняются проверки истории, регрессионный тест и все предыдущие этапы. Итоговый URL фиксируется в PR |

Chromium в Windows сообщает, что `Intl.NumberFormat` не предоставляет `ky-KG`. Storybook получает KGS-пример, сгенерированный из точной строки существующим серверным форматтером Node, как и SSR web. Существующий i18n engine сохранён.

## Скриншоты Storybook

| Канва | 390 × 900 | 1440 × 960 |
|---|---|---|
| RU Light | [PNG](assets/DEV-02.1/ru-light-390.png) | [PNG](assets/DEV-02.1/ru-light-1440.png) |
| RU Dark | [PNG](assets/DEV-02.1/ru-dark-390.png) | [PNG](assets/DEV-02.1/ru-dark-1440.png) |
| KY Light | [PNG](assets/DEV-02.1/ky-light-390.png) | [PNG](assets/DEV-02.1/ky-light-1440.png) |
| KY Dark | [PNG](assets/DEV-02.1/ky-dark-390.png) | [PNG](assets/DEV-02.1/ky-dark-1440.png) |

Снимки получены локальным Chromium из статической сборки Storybook командой `pnpm test:design:browser`. Контраст измерен для демонстрационного текста и фона. Контраст будущих состояний контролов относится к DEV-02.2. При проверке панели инструментов Storybook Chromium сообщает об устаревшем `position-visibility: anchors-visible` во встроенных стилях менеджера. Проверка игнорирует только это предупреждение внутри менеджера. Владелец принял Storybook в реализованном объёме, независимая визуальная сверка Figma остаётся открытой.
