# DEV-02.2 — проверка интерактивных Controls

- Статус **ACCEPTED** по решению владельца от 14.12.2026. Ручная Functional Acceptance **15/15 PASS**, Final Visual Acceptance **5/5 PASS**. Владелец разрешил merge с сохранением истории после успешного CI на новом HEAD. Проверенный владельцем HEAD `ed24edb9b67e8aa69f7c36bf773fd843c2905264`, ветка `feat/dev-02-2-controls`, база main `e5acdc4419dd9068a286b5b66a9b5eafb69e75f3`. [PR №9](https://github.com/akkunov/build-control/pull/9).
- Button и Select получили **ACCEPTED_DEVIATION**. IconButton, Input, Checkbox, Radio и Switch получили **Visual PASS** в проверенном объёме Chromium. Исходные оценки и фактические замеры приведены в [Visual QA](DEV-02.2-VISUAL-QA.md). Покрытие ограничено наблюдаемой геометрией и состояниями.
- Figma File Key отсутствует. Системный picker без `base-select` и нативный HOTFIX-01 в Figma Starter имеют статус `NOT_RUN`.
- Владелец принял DEV-02.1a в архитектурном объёме. Проверенный HEAD `14b6c0bb6f5d5e9037d12bc0e9f9aeec4645f000` прошёл push и PR CI и слит с сохранением истории. [PR №8](https://github.com/akkunov/build-control/pull/8) · [Итоговый CI main](https://github.com/akkunov/build-control/actions/runs/49139367293).
- Production AT-48 сохраняет `NOT_RUN_APP`. Задача покрывает доступность и локализованное поведение Controls на демонстрационных поверхностях.

## Сопоставление с Figma

[Карта вариантов](DEV-02.2-figma-map.json) содержит source SHA-256, set ID, component ID, режим, props, CSS-переход, story, геометрию и bindings слоёв. `component-sets.json` определяет childIds, все 388 корней найдены как COMPONENT в `components.json` с правильным parentId, вложенные узлы разрешены по `nodes.json` и `components.json`. Проверка детерминизма — `pnpm test:controls`. Не найдено потерянных узлов в проверенной глубине карты.

| Семейство | Вариантов | Подтверждённая геометрия |
| --- | ---: | --- |
| Button | 144 | S/M/L 32/40/48, горизонтальный padding 8/12/12, gap 8, radius 8, иконки 16/20/20, стиль Button |
| IconButton | 72 | Квадраты 32/40/48, radius 8, иконки 16/20/20 |
| Input | 28 | Desktop 320×40 и Mobile 358×48, padding 12, radius 8, border 1/2, Body Default/Mobile и Caption для ошибки |
| Select | 32 | Те же trigger-метрики, trailing 20 px, панель 320×166 или 358×214, варианты 36/48 px, gap 4 |
| Checkbox | 48 | Clickable row 40/48, индикатор 20/24, radius 4, Check/Minus 16 |
| Radio | 32 | Clickable row 40/48, индикатор 20/24 и точка 10 |
| Switch | 32 | Clickable row 40/48, track 44×24, отступ и thumb 4/16 |

Карточки Storybook покрывают варианты и плотности, а динамические CSS-состояния проверяются с реальными указателем, фокусом, клавиатурой и native flags. В исходнике ширина текстовой кнопки меняется при замене надписи на Loading. Реализация удерживает исходную геометрию согласно контракту задачи. Естественная ширина текстовых рядов зависит от локализации. Focus outline остаётся видимым и не расширяет контроль.

Select использует доступный нативный single select. В Chromium `appearance: base-select` даёт оформляемую панель `::picker(select)` в верхнем слое. Проверены Escape, фокус на trigger после закрытия, disabled option, keyboard selection и форма. Picker сохраняет стандартную семантику и служебную отметку выбора браузера. В браузерах без base-select работает системная панель. Её внешний вид и поведение вне Chromium в этой итерации не проверялись. [MDN: customizable select](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select).

## Accessibility и проверки

Axe-core 4.14.1 закреплён как тестовая зависимость, интерпретация результатов ограничена применимыми правилами WCAG 2.2 AA. Первичный аудит выявил, что CSS учитывал disabled option как disabled field и давал активному Select контраст 4,23:1. Стиль ограничен непосредственным input/select. Цветовые токены сохранены. Проверяются контраст текста, контраст рамки поля ≥3:1, фактическая доступная область ≥24 px, keyboard focus, readable errors, forced colors, reduced motion и reflow при 200% CSS zoom. Полнота WCAG и работа со screen reader требуют отдельного ручного QA.

| Gate | Проверка |
| --- | --- |
| Источники | `git lfs fsck`, `pnpm test:design`, `pnpm test:controls`. Все 224 SHA-256 HANDOFF, 239 переменных, 7 коллекций, 170 CSS-свойств, 69 пар, 138 алиасов, 34 TEXT и 122 SVG сохранены |
| Supply chain | `pnpm install --frozen-lockfile`, `pnpm audit --audit-level high`. Пять прежних moderate в цепочке Prisma development. Gitleaks и синтетический регрессионный тест остаются в Foundation CI |
| Формат и TS | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, включая отрицательные случаи размера, семантики и props |
| Регрессии | `pnpm test`, `pnpm test:design`, `pnpm test:fonts` и Chromium i18n, Foundation и font-specific gates |
| Браузер Controls | `pnpm test:controls:browser`. 20 комбинаций языка, темы и ширины, активные hover и pressed, loading, native submit/reset, controlled и uncontrolled, поле ошибки, mixed, radio arrows, switch Space, picker, SSR/hydration и Axe |
| Сборки и окружение | Foundation CI проверяет Prisma generate, Web/API, Storybook, PostgreSQL integration и HTTP smoke. Удалённый результат привязан к SHA в PR |

Локальная статическая сборка показала порядка 14,49 kB JS stories (4,54 kB gzip), 11,75 kB CSS (2,33 kB gzip) и 4,03 kB JS поднабора иконок (1,67 kB gzip). Полный каталог иконок загружается через отдельную story-галерею. Это размеры Storybook chunks, без измерения production web bundle.

## Визуальный QA

Проверен AUTH-01 Mobile Light/Dark как смежное свидетельство формы, рамки, высоты полей и синей кнопки. Этот PNG не содержит DS-05 матриц. Для полного сравнения нужны read-only PNG следующих семейных фреймов в обеих темах и в Desktop/Mobile там, где есть density: Button `8:3028`, Icon Button `8:4082`, Input `8:4504`, Select `8:5916` включая Open `8:5972` и `8:6042` (Light Desktop/Mobile), `8:6124` и `8:6194` (Dark Desktop/Mobile), Checkbox `8:6604`, Radio `8:6858`, Switch `8:6984`. По этим кадрам нужно отдельно сверить визуальные состояния Default/Hover/Pressed/Focus/Disabled/Loading и Filled/Error/ReadOnly/Open, где они определены.

| Канва | Mobile 390 | Desktop 1440 |
| --- | --- | --- |
| RU Light | [PNG](assets/DEV-02.2/ru-light-390.png) | [PNG](assets/DEV-02.2/ru-light-1440.png) |
| RU Dark | [PNG](assets/DEV-02.2/ru-dark-390.png) | [PNG](assets/DEV-02.2/ru-dark-1440.png) |
| KY Light | [PNG](assets/DEV-02.2/ky-light-390.png) | [PNG](assets/DEV-02.2/ky-light-1440.png) |
| KY Dark | [PNG](assets/DEV-02.2/ky-dark-390.png) | [PNG](assets/DEV-02.2/ky-dark-1440.png) |

Проверки выполнены на статическом Storybook в Playwright Chromium. Снимки охватывают всю страницу при viewport 390 × 900 и 1440 × 960. Приёмка визуального соответствия оригинальной Figma ожидает отдельной сверки. DEV-02.3 допускается только после приёмки DEV-02.2.

## Изменённые файлы

- Примитивы и стили: `packages/ui/src/controls/*`, корневой export, Icon API, именованные определения и генерация иконок.
- Storybook: `controls.stories.tsx`, CSS Module, SSR fixture и отрицательные сценарии TS. i18n: оба каталога и соответствующая проверка каталога.
- Доказательства и CI: `scripts/generate-controls-map.mjs`, `scripts/controls-browser.mjs`, workflow, package scripts, lockfile, карта и PNG.
- Документы: спецификация, публичный UI README, настоящий review, registry, контекст и PROJECT-STATE, запись о приёмке DEV-02.1a.

## FIGMA-EXPORT — HOTFIX-01

Первичное зависание воспроизведено при импорте манифеста из каталога исходников: его `main` указывает на отсутствующий там `code.js`. Для запуска нужен манифест из распакованного ZIP, где `code.js` присутствует. Дополнительные DS-05 PNG выгружены отдельным экспортёром DS05-PNG-DIRECT-1.0.0. Они не подтверждают нативную работоспособность HOTFIX-01.

Запуск UI больше не зависит от доступа к `figma.fileKey`. Если ключ недоступен, UI предлагает ручной ввод. Запросы инициализации, списка страниц и выделения имеют идентификатор, тайм-аут в 5 секунд и кнопку повторного запроса. Список страниц запрашивается при выборе полного режима.

PNG ONLY выгружает заданные Node ID через `getNodeByIdAsync` и `exportAsync` последовательно. При отмене уже готовые PNG остаются в ZIP, а пропущенные ID получают причину `cancelled`. ZIP содержит ключ источника, ID, SHA-256, покрытие и список недоступных записей.

`pnpm test:figma-export` проверяет полный режим, недоступный `fileKey`, тайм-аут и повторный запрос UI, точечный экспорт, отмену и ZIP. Нативная проверка в Figma Starter и сверка PNG с исходными фреймами остаются открыты.
