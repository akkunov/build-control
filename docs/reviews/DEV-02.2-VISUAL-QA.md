# DEV-02.2 — Final Visual QA

14.12.2026 владелец утвердил **DEV-02.2 ACCEPTED** по HEAD `ed24edb9b67e8aa69f7c36bf773fd843c2905264`. Ручная Functional Acceptance **15/15 PASS**, Final Visual Acceptance **5/5 PASS**. Button и Select — **ACCEPTED_DEVIATION**. IconButton, Input, Checkbox, Radio и Switch — **Visual PASS** в проверенном объёме Chromium. Production AT-48 — **NOT_RUN_APP**. [PR №9](https://github.com/akkunov/build-control/pull/9).

## Происхождение и целостность

Архив `BUILD_CONTROL_DS05_VISUAL_REFERENCES.zip` имеет SHA-256 `31056acf01ba58ec895a8e2d02426563a0256562010e0e4ffa07ad3e1d0659ae`. Повторная локальная проверка подтвердила CRC, 12/12 SHA-256, декодирование 11/11 PNG и отсутствие пропусков. [Исходный манифест](assets/DEV-02.2-visual/reference/design.json) и [реестр хешей](assets/DEV-02.2-visual/reference/SHA256SUMS) сохранены отдельно. HANDOFF повторно проверен, 224/224 SHA-256 и Git LFS fsck PASS.

Экспортёр `DS05-PNG-DIRECT-1.0.0` указал `01 - BUILD CONTROL - Authentication` и `identity: manual-source-label`. Оба File Key отсутствуют. Связь с AUTH установлена по совпадению ID, имени и размеров семи семейных кадров в raw AUTH и четырёх вложенных Select Open в карте вариантов. Подлинность идентификатора самого Figma-файла остаётся непроверенной.

HOTFIX-01 `28452d09c038d83a8de0e50b204c09cb8c4895a9` оставлен отдельным коммитом. Первичное зависание связано с импортом манифеста из исходников, где отсутствовал указанный в нём `code.js`. ZIP содержит собранный файл. Нативная приёмка HOTFIX-01 в Figma Starter остаётся NOT_RUN. Автоматические тесты экспортёра 7/7 PASS.

## Сопоставление

Столбец Visual QA фиксирует первоначальную оценку сравнения. Решение владельца по остаточным отклонениям приведено выше.

Playwright отрендерил **388/388** вариантов на статическом Storybook с исходным кыргызским текстом AUTH, соответствующей темой, размером и density. Hover и Pressed вызваны мышью, Focus и Open клавиатурой. Тест проверяет Disabled, Loading, Error, ReadOnly, Mixed, Filled и Checked через DOM. Снимки собраны из отдельных кадров Chromium и подписаны исходными ID. [Карта](DEV-02.2-figma-map.json) и [замеры](assets/DEV-02.2-visual/actual/measurements.json).

| Семейство | Reference PNG | Actual PNG | Варианты | Отличия, исправления и ограничения | Visual QA |
| --- | --- | --- | ---: | --- | --- |
| Button | [8:3028](assets/DEV-02.2-visual/reference/assets/8-3028.png) | [Снимок](assets/DEV-02.2-visual/actual/Button.png) | 144 | Высоты 32/40/48 совпадают. Ширина текстовых вариантов и габариты Focus отличаются на несколько пикселей. Loading сохраняет ширину при неизменном содержимом, как требует контракт UI. | FAIL — остаточное расхождение геометрии |
| IconButton | [8:4082](assets/DEV-02.2-visual/reference/assets/8-4082.png) | [Снимок](assets/DEV-02.2-visual/actual/IconButton.png) | 72 | Размеры 32/40/48 совпадают. Focus теперь рисуется одним внутренним контуром 2 px. | PASS — геометрия и состояния Chromium |
| Input | [8:4504](assets/DEV-02.2-visual/reference/assets/8-4504.png) | [Снимок](assets/DEV-02.2-visual/actual/Input.png) | 28 | Поля 320×40 / 358×48. Исправлен внешний двойной контур Focus. Error сравнивается с заполненным значением и сообщением. | PASS — наблюдаемые состояния Chromium |
| Select | [8:5916](assets/DEV-02.2-visual/reference/assets/8-5916.png) | [Снимок](assets/DEV-02.2-visual/actual/Select.png) | 32 | Исправлены Focus, ширина picker, первый межстрочный отступ и положение нативной галочки. Ограничения Open ниже. | FAIL — остаточное расхождение состояния Open |
| Checkbox | [8:6604](assets/DEV-02.2-visual/reference/assets/8-6604.png) | [Снимок](assets/DEV-02.2-visual/actual/Checkbox.png) | 48 | Контур Focus выровнен по высоте строки, индикаторы Checked/Mixed сохранены. Ширина строки с текстом отличается менее чем на 1 px вне Focus. | PASS — наблюдаемые состояния Chromium |
| Radio | [8:6858](assets/DEV-02.2-visual/reference/assets/8-6858.png) | [Снимок](assets/DEV-02.2-visual/actual/Radio.png) | 32 | Контур Focus выровнен по высоте строки. Ширина текста с индикатором отличается менее чем на 1 px вне Focus. | PASS — наблюдаемые состояния Chromium |
| Switch | [8:6984](assets/DEV-02.2-visual/reference/assets/8-6984.png) | [Снимок](assets/DEV-02.2-visual/actual/Switch.png) | 32 | Контур Focus выровнен по высоте строки. Ширина текста с треком отличается менее чем на 1 px вне Focus. | PASS — наблюдаемые состояния Chromium |

PASS в таблице относится к наблюдаемым состояниям и указанной геометрии в Chromium. Попиксельное равенство, рендеринг текста вне Chromium и системный picker без base-select не приёмлены.

## Select Open

| ID | Тема / плотность | Размер | Reference | Actual с placeholder | Actual с выбранным значением |
| --- | --- | --- | --- | --- | --- |
| 8:5972 | Light / Desktop | 320×210 | [PNG](assets/DEV-02.2-visual/reference/assets/8-5972.png) | [PNG](assets/DEV-02.2-visual/actual/8-5972.png) | [PNG](assets/DEV-02.2-visual/actual/8-5972-selected.png) |
| 8:6042 | Light / Mobile | 358×266 | [PNG](assets/DEV-02.2-visual/reference/assets/8-6042.png) | [PNG](assets/DEV-02.2-visual/actual/8-6042.png) | [PNG](assets/DEV-02.2-visual/actual/8-6042-selected.png) |
| 8:6124 | Dark / Desktop | 320×210 | [PNG](assets/DEV-02.2-visual/reference/assets/8-6124.png) | [PNG](assets/DEV-02.2-visual/actual/8-6124.png) | [PNG](assets/DEV-02.2-visual/actual/8-6124-selected.png) |
| 8:6194 | Dark / Mobile | 358×266 | [PNG](assets/DEV-02.2-visual/reference/assets/8-6194.png) | [PNG](assets/DEV-02.2-visual/actual/8-6194.png) | [PNG](assets/DEV-02.2-visual/actual/8-6194-selected.png) |

В Figma верхнее поле отображает placeholder одновременно с галочкой у первого пункта. В браузере при пустом значении первый пункт может получить фокус и подсветку. Галочка справа появляется после фактического выбора, и trigger отображает выбранное значение. Сохранены нативный select, клавиатура, Escape, возврат фокуса и значение формы.

Контрольная геометрия из AUTH: trigger 40/48 px, picker 166/214 px, промежуток 4 px, внутренний padding 4 px, строки 36/48 px, radius 8 px. Фон панели и подсветка используют те же semantic bindings, что и Figma. При нехватке места Chromium может открыть панель сверху. Без base-select геометрию окна, позиционирование, цвет, галочку и подсветку определяет браузер или ОС. Визуальная проверка таких окон — NOT_RUN. [Документация браузерного поведения](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select)

В Chromium замеры подтвердили 320×40 / 358×48 для trigger, 320×166 / 358×214 для picker, 310×36 / 348×48 для строк, padding 4 px и radius 8 px для обеих тем. По месту открытия Chromium применяет позиционирование с учётом viewport. Изолированные снимки показывают панель под trigger, а в общей матрице она открылась над trigger из-за доступного пространства.

## Проверки

Локально прошли frozen lockfile, dependency audit на пороге high (5 moderate), Git LFS, HANDOFF, Prisma, формат, lint, strict typecheck, unit, Design Tokens, 34 TEXT, 122 SVG, Inter, i18n, Web/API и Storybook build, PostgreSQL и HTTP smoke. Удалённые статусы фиксируются в [PR №9](https://github.com/akkunov/build-control/pull/9).

Chromium Controls — 4/4, включая 388 сценариев по карте и 20 сочетаний RU/KY × Light/Dark × viewport с axe. Отдельный Chromium i18n — 8/8.
