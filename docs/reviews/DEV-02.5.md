# DEV-02.5 — аудит публичного API и Storybook

16.12.2026 · IN_PROGRESS · `feat/dev-02-5-design-system-readiness`. База [a9f5808](https://github.com/akkunov/build-control/commit/a9f5808aad76304514b61d97e7cae76cebd8d876). SHA документации и её CI сверять по PR. DEV-02.3 и [DEV-02.4](DEV-02.4-consolidated-audit.md) приняты, включая оговорённые отклонения. GitHub Compare показывает 121 коммит после 5eec951 и один после 8de8daa, без отставания в обоих сравнениях.

## Публичный интерфейс на базе слияния

Статическая сверка GitHub по packages/ui/package.json и packages/ui/src/index.ts. Шесть входов. Корень содержит 31 экспорт значения и 39 экспортов типов. В числе значений Icon, восемь компонентов управления с RadioGroup и 22 компонента отображения данных. Остальные входы — icons, control-icons, theme, theme-client и foundation.css. CSS отмечен как side effect. Словари поставляет отдельный пакет @build-control/i18n через messages. В web файлы page.tsx и layout.tsx используют theme, layout подключает foundation.css, theme-control.tsx использует также theme-client.

| Файл в apps/storybook/src | Прямой импорт из packages/ui/src/overlay | Кандидаты для потребителей |
|---|---|---|
| dialog.fixture.tsx | dialog | Dialog |
| overlay-decision.fixture.tsx | decision-dialog | Confirmation, AlertDialog |
| advanced-overlay.fixture.tsx | edge-panel, popover, overlay-action-list | Drawer, BottomSheet, Popover |
| feedback.fixture.tsx | feedback | FeedbackMessage, InlineFeedback, Toast, Alert, FeedbackAnnouncer |
| system-states.fixture.tsx | skeleton | Skeleton |

Ни корень, ни отдельный путь пакета не предоставляют эти компоненты. Фикстуры обходят границу пакета. Следующий шаг — проверить отдельный вход `@build-control/ui/overlay` на примере потребителя, включая доступность типов действий, совместимость с SSR и гидратацией. Это позволит изолировать клиентские зависимости Dialog от существующих импортов. Стек, OverlaySurface, элементы оформления, OverlayActionList и фикстуры оставить внутренними. Решение об экспорте каждого кандидата требует проверки его контракта. Публичный API в этом коммите не менялся.

## Покрытие Storybook

В .storybook/main.ts указан шаблон `../src/*.stories.tsx`. В пяти найденных файлах 32 именованных экспорта const.

| Файл .stories.tsx | Количество | Примеры |
|---|---:|---|
| foundation | 10 | Typography, IconGallery |
| controls | 8 | Playground, Switch |
| controls-visual | 1 | SourceCases |
| data-display | 12 | TableStates, FeedbackStates |
| data-display-material | 1 | Rows |

Файлы .fixture.tsx напрямую под шаблон не попадают. Отдельных историй Overlay среди этих экспортов нет. Число экспортов не подтверждает загрузку историй и покрытие вариантов. При сверке со статическим index.json учитывать 196 новых вариантов DEV-02.4 отдельно от 16 регрессионных и 16 переиспользованных.

## Проверки и ограничения

- [Foundation CI №306](https://github.com/akkunov/build-control/actions/runs/49717984289) на базе слияния — SUCCESS.
- Новый потребитель, SSR, гидратация, pnpm build:storybook с проверкой загрузки, снимки RU/KY × Light/Dark × 390/1440 и клавиатурные сценарии в рамках DEV-02.5 — NOT_RUN. Сверить доступность артефактов с учётом предыдущего ограничения квоты.
- Экранный диктор, повторные объявления, сообщения внутри модального окна, даты, Safari и физические устройства остаются открытыми. AT-48 NOT_RUN_APP. Пять предупреждений зависимостей требуют отдельной проверки.
- Изменения ограничены документацией и реестром. Код, зависимости, Figma и исторические доказательства сохранены. Визуальная приёмка и выпуск ожидаются.

## Публичный вход Overlay и статическая сборка

База 385cdb4b53899af76ac8305073facfbb8801cb53, Foundation CI №307 и №308 успешны, по 53 шага. Артефакты №306–308 в списке GitHub отсутствуют. Данные инвентаризации выше относятся к исходной версии.

- Добавлен клиентский вход @build-control/ui/overlay с 12 компонентами и типами. Корневой вход сохранён. Фикстуры A–D используют новый путь, включая SSR и гидратацию через Vite. Тестовые вспомогательные элементы и стек остаются внутренними.
- Пять групп историй используют глобальные настройки Storybook. Смена языка сбрасывает локальное состояние примера. Ширина определяет плотность по тому же порогу, что у Data Display.
- После pnpm build:storybook и установки Chromium команда pnpm test:overlay:storybook проверяет индекс и загрузку 5 × 2 языка × 2 темы × 2 ширины, открытие Dialog с клавиатуры, закрытие и возврат фокуса. Результат нового запуска сверить в PR по SHA.
- Проверка загрузки не сравнивает пиксели. Далее составить матрицу вариантов и подготовить снимки для визуальной приёмки. Ручные проверки остаются открытыми.

## Визуальная матрица Overlay

База 585908299391952cbc789364668969be3530b085. Foundation CI №309/310 прошли 54/54 шага, включая 40 загрузок. Артефакты в API отсутствовали. Новые снимки являются кандидатами до решения владельца.

| История | Состояния | PNG |
|---|---|---|
| Dialog | form | 8 |
| Decisions | approve, info | 16 |
| PanelsAndPopover | drawer-details, sheet-actions, popover-info | 24 |
| Feedback | общая страница | 8 |
| SystemStates | общая страница | 8 |

Каждый сценарий охватывает ru/ky, light/dark, 390/1440 при высоте окна 900. Две общие страницы снимаются целиком. Матрица выборочная. Остальные состояния, Controls, Foundation и Data Display требуют отдельной сверки. Прежние проверки A–E сохранены.

CI сохраняет visual.zip с manifest.json, SHA исходной ветки и checkout, версией браузера, загруженными шрифтами, размерами и SHA-256 PNG. При ошибке загрузки извлечь из текстового журнала задания командой `python scripts/storybook-visual.py recover job.log candidate.zip`. Проверить SHA по PR. Сравнить командой `python scripts/storybook-visual.py compare reference.zip candidate.zip`. Код 1 при расхождении или ошибке проверки. Сравнение строгое по байтам PNG и метаданным снимков. Два запуска одного SHA проверяют воспроизводимость. Для регрессии нужен отдельно принятый архив. Автозамены нет.

## Foundation, Controls и Data Display

На базе fb9b50a6e1350c1186aa72690be063e9cd248f95 CI №311 и №312 успешны, 56/56 шагов. Архивы Overlay восстановлены из журналов. При сравнении совпали 64/64 кандидата. Визуальное утверждение ещё ожидается.

Отдельная матрица статических историй. Каждую открываем в Chromium при 390×900 и 1440×900 в светлой и тёмной теме, RU и KY. Проверяем наличие заголовка, язык документа, тему и ошибки страницы. Снимаем страницу целиком после загрузки шрифтов.

| Группа | Истории | PNG |
|---|---|---|
| Foundation | typography, semantic-colors, layout-tokens | 24 |
| Controls | button, icon-button, input, select, checkbox, radio, switch | 56 |
| Data Display | cards, badges, progress-variants, mobile-records, pagination-states, table-states, filters, cells-and-rows | 64 |

Всего 18 историй и 144 кандидата. Выборка не покрывает все варианты Figma. Вне выборки остались обзорные и дополнительные истории, включая IconGallery, Playground, Material Rows и LongLocalizedContent с фиксированным KY. Эталонные снимки автоматически не заменяются.

CI запускает отдельное задание с BC_VISUAL_SUITE=core. Для восстановления из текстового журнала и сравнения использовать `python scripts/storybook-visual.py --core recover job.log core.zip` и `python scripts/storybook-visual.py --core compare reference.zip core.zip`. Без --core остаётся прежняя матрица Overlay. Итоговые SHA и CI проверить в PR №12. До приёмки сравнение между запусками проверяет воспроизводимость. Остаются ручная проверка доступности, локализации и визуальная приёмка.

### Передача доказательств

На 3f8d74121a19b6e9d9797d3b88295e08f3fce928 CI №313/314 завершились успешно (59/59). Артефакты отсутствовали, чтение больших журналов завершалось Transport closed. Сравнение этих архивов не подтверждено. Для уменьшения журналов visual-core разделён на шесть групп BC_CORE_SHARD от 0 до 5 по три истории. Каждая группа строит Storybook и проверяет 24 PNG. При восстановлении задавать тот же индекс в окружении. Для проверки полного архива снять переменную и использовать --core. Группы должны относиться к одному запуску и одной версии браузера.

Сборка полного набора после восстановления групп — `python scripts/storybook-visual.py --core combine core.zip 0.zip 1.zip 2.zip 3.zip 4.zip 5.zip`. Проверяются состав, порядок групп, метаданные и контрольные суммы.
