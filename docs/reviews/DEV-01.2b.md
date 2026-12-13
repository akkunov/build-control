# DEV-01.2b — проверка архитектуры локализации

- Статус **ACCEPTED**. Владелец утвердил реализованный архитектурный объём 13.12.2026. Ветка `feat/dev-01-2b-internationalization`. Опубликованная реализация — `cec11f4`, база DEV-01.2 с Git LFS — `7293265`, коммит экспортёра — `b6b7346`. При исходной локальной проверке реализация имела SHA `30de8638fd83f3fefe079e806acf9397b966ede1`, а база токенов — `962c64a`. [Приёмка и удалённый CI](DEV-01.2c.md).
- Источники — [контракт DEV-01.2b](../specifications/DEV-01.2b.md), [HANDOFF DEV-01.2](../../design/figma/HANDOFF.md), [проверки токенов и PostgreSQL INFRA-RECOVERY](DEV-01.2.md). DEV-03.1 сохраняет полную интеграцию RU/KY в Application Shell.
- Объём — общий пакет, серверная интеграция на существующей диагностической странице, проверка в браузере и CI. Отдельных OPS/AT в задаче нет.

## Архитектура

Выбран FormatJS `intl-messageformat@12.2.1` для ICU-интерполяции и плюрализации с ECMA-402. Библиотека независима от React и поддерживает Node и браузер. Она не требует маршрутов с префиксом или новой клиентской runtime-библиотеки. `Intl` обслуживает представление чисел, дат и валюты; денежный API допускает исходную строку или bigint. [FormatJS](https://formatjs.github.io/docs/intl-messageformat/) · [Точные числа в Intl](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/format).

SSR получает локаль из HttpOnly cookie или заголовка `Accept-Language`. Русский fallback применяется по заданному порядку. Строки переводятся на сервере и передаются в минимальный клиентский контрол. При переключении Next Server Action меняет cookie и возвращает новое серверное дерево, сохраняя состояние клиента. Форматирование, словари и управление языком имеют отдельные точки входа. [Next.js cookies](https://nextjs.org/docs/app/api-reference/functions/cookies).

Проверка runtime выявила различие в данных ICU. Node.js 24.24.0 с ICU 78.3 поддерживает обе локали во всех четырёх используемых конструкторах Intl. Chromium 159.0.8154.6 на Windows поддерживает `ru-KG` во всех четырёх и `ky-KG` в `PluralRules`. Для `ky-KG` в Chromium у `NumberFormat`, `DateTimeFormat` и `RelativeTimeFormat` отсутствуют собственные данные. Поэтому точные суммы, даты и остальное бизнес-форматирование выполняются на сервере, а клиент получает готовые строки. Публичная фабрика проверяет поддержку в вызывающем runtime, чтобы предотвратить тихую подстановку другой локали.

```mermaid
flowchart TD
    HTTP["Next App Router: SSR, cookie, Accept-Language"] --> L["i18n/locale"]
    HTTP --> M["i18n/messages"]
    M --> D["RU/KY словари"]
    M --> I["FormatJS ICUMessageFormat"]
    F["i18n/formatters"] --> Intl["ECMA-402 Intl"]
    M --> L
    F --> L
    HTTP --> UI["Диагностическая страница и переключатель"]
    UI --> T["Существующие CSS Design Tokens"]
    B["Будущие адаптеры представления"] --> C["Типы i18n/backend и машинные коды"]
    B --> M
```

Workspace использует Node.js 24.24.0, pnpm 12.28.0, TypeScript 6.0.3, Next.js 16.5.1 и React 19.3.1. Добавлены закреплённые `intl-messageformat@12.2.1` и `playwright@1.65.2` для тестов. Версии приложения сохранены. Playwright 1.65.2 выбран после того, как выпуск 1.66.0 потребовал исключений release-age. Исключения не добавлены.

## Публичный API и использование

В [README пакета](../../packages/i18n/README.md) описаны экспорты `locale`, `messages`, `formatters`, `backend`, их типы, поведение fallback, профиль и будущие адаптеры. Пример:

```ts
const translate = await getTranslator("ky", "common");
const label = await translate("itemCount", { count: 2 });
const amount = localeFormatters("ru").currency("9007199254740993.17");
```

## Ограничения

Заполнен только `common`. Доменные машинные коды и переводы будут определены их владельцами, специализированный KY требует отдельной приёмки. Языковой профиль задан интерфейсом. Диагностическая страница предпочитает Inter из Figma и использует системный fallback при его отсутствии. Файлы шрифтов и визуальные эталоны этапом не поставляются. Проверка hardcoded строк охватывает литералы в JSX и текстовых атрибутах, включая ARIA, без анализа произвольных потоков данных. Автнонимы языков намеренно не переводятся. Языковое предпочтение не меняет тему.

Исходный `design/figma/raw/auth/nodes.json` занимает 112 611 961 байт. Для публикации он перенесён в Git LFS в отдельной копии истории. После восстановления из LFS все 224 SHA-256 пакета совпали. GitHub Actions загружает LFS при checkout. Исходная локальная история сохранена. [Лимиты GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github).

## Acceptance Gate

| Gate | Команда и факт | Результат |
|---|---|---|
| Lint и формат | `pnpm lint`, `pnpm format:check`. | 0 / PASS |
| Typecheck | `pnpm typecheck` проверил web, API, экспортёр, токены и i18n. Окончательный прогон выполнен после настройки импорта TS в noEmit приложении и унификации сигнатур поддерживаемых Intl API. | 0 / PASS |
| Unit tests | `pnpm test` и `pnpm test:i18n`. Пять тестов i18n: совпадение ключей и ICU-параметров, непустые переводы, приоритет локали, обработка пропавших ключей, плюрализация RU/KY, Unicode, экранирование в React, точные KGS, граница даты Asia/Bishkek и отрицательный тест hardcoded JSX. | 0 / PASS |
| Production build | `pnpm build --force`. Web и API собраны без кэша. Маршрут `/` рендерится на запрос. | 0 / PASS |
| HTTP smoke | `pnpm test:smoke`. HTTP 200, русская страница по умолчанию, кыргызский SSR при заголовке браузера, health и отсутствие утечки серверного маркера. | 0 / PASS |
| Переключение и восстановление | `pnpm test:i18n:browser`, Playwright Chromium 159.0.8154.6. Проверены заголовок, документный lang и имя контрола. Исходный DOM и объект окна сохранены. Cookie с будущим сроком, Secure и HttpOnly сохранил RU после остановки и перезапуска браузера и сервера при предпочтении браузера KY. | 0 / PASS |
| Матрица языка и темы | Тот же тест проверил 390 и 1440 px, обе темы и оба языка. Фон изменялся по теме, оставался одинаков при переключении языка. Переполнения по ширине и JS-ошибок не обнаружено. | 0 / PASS |
| Unicode и Intl | В DOM Chromium проверены Ө, ө, Ү, ү, Ң, ң. В обеих локалях проверены отображение точной суммы и дата/время, вычисленные сервером. Отдельно зафиксированы различия встроенных браузерных данных. | 0 / PASS |
| Токены | Четыре теста прошли в `pnpm test`. 239 переменных, 7 коллекций, 170 CSS-имён, 69 пар и 138 алиасов. `git diff --exit-code 962c64a -- design/figma packages/design-tokens` вернул 0. | 0 / PASS |
| Установка и аудит | `pnpm install --frozen-lockfile --offline`, `pnpm audit --audit-level high` завершились с 0. Аудит перечислил пять moderate advisories, high не обнаружены. | 0 / PASS |

Плагин Browser в сессии отсутствовал. Первый прогон в системном Chrome завершился по таймауту. В закреплённом Chromium тест сначала выявил асинхронное обновление заголовка и неполные KY-данные браузера. После ожидания потокового обновления и перехода на серверное форматирование финальный прогон завершился с кодом 0.

## Файлы

- `packages/i18n/src/{locale,catalog,messages,formatters,backend}.ts`, `src/dictionaries/{ru,ky}.ts` — контракт, словари и форматирование. `package.json`, `tsconfig.json`, `README.md`, `test.mjs` — экспорты, типы, документация и тесты.
- `apps/web/src/app/{layout,page}.tsx`, `language-action.ts`, `language-control.tsx`, `locale-request.ts`, `globals.css`, а также `apps/web/package.json` и `tsconfig.json` — SSR и диагностика.
- `scripts/{smoke,i18n-browser,check-ui-translations}.mjs`, `.github/workflows/ci.yml`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` — проверки и зависимости.
- `AGENTS.md`, `docs/specifications/DEV-01.2b.md`, `docs/{CONTEXT-MAP,DEV-PLAN,PROJECT-STATE}.md`, `docs/tasks/{REGISTRY.md,registry.json}`, `scripts/task-context.py`, текущий отчёт — контракт, roadmap и evidence.
