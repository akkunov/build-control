# DEV-02.3 — Data Display

- Статус **IN_REVIEW**. Ветка `feat/dev-02-3-data-display`, база `d1ee8273425064c04608cebd798101e23617cfd5`. HEAD и ссылки Push CI и PR CI фиксируются в GitHub.
- DEV-02.2 принят владельцем. Коммит решения `80eb08cfcf4e645022f6f11b970132a0f901bbb1`, merge `d1ee8273425064c04608cebd798101e23617cfd5`. [PR №9](https://github.com/akkunov/build-control/pull/9) · [Push CI](https://github.com/akkunov/build-control/actions/runs/49209131792) · [PR CI](https://github.com/akkunov/build-control/actions/runs/49209137880) · [Foundation CI main](https://github.com/akkunov/build-control/actions/runs/49209681523).
- Контракт среза и публичный API описаны отдельно. Production AT-48 имеет статус **NOT_RUN_APP**. Финансы **PAUSED**. [Спецификация](../specifications/DEV-02.3.md) · [API](../../packages/ui/README.md#data-display).

## Актуализация Loading

На SHA `43d2cf72ad470ae719b07d2e939a1e8740de3a68` реализован отдельный Embedded Loading и доработан Standalone Loading. Сохранённые измерения 12/12 показывают совпадение внешней геометрии и типографики, при этом все 12 остаются DEVIATION_PENDING_OWNER. Foundation CI push и PR на этом SHA прошли. [Сверка, ссылки и ограничения](DEV-02.3-VISUAL-CALIBRATION.md#актуализация--loading-refinement-и-embedded-loading). Повторный локальный прогон в сеансе актуализации не выполнялся. Статус задачи IN_REVIEW.

## Empty & Error State Refinement

Подготовлено исправление 32 ACTIVE вариантов: описание Body Default, явная композиция embedded без рамки, семантическая ошибка standalone, размер действия по density, Secondary для очистки, без лишней иконки в калибровке. Заголовок DataTable в калибровке сохраняет действие экспорта в состояниях Empty/Error/Loading. Loading не изменён. Добавлены браузерные проверки и режим из 44 уникальных ID (32 Empty/Error + 12 Loading), который сохраняет доказательства в отдельном каталоге.

Локально по журналу владельца: Storybook build PASS, unit 4/4 PASS, browser 13/13 PASS, обе команды калибровки exit 0. Foundation CI на форматирующем SHA `651fbfdd66cc965a91f8a2aa1b7c000dd5c01c09`: [push](https://github.com/akkunov/build-control/actions/runs/49345279424) и [PR](https://github.com/akkunov/build-control/actions/runs/49345298522) success. Геометрия 44/44, типографика 120/120. Для воспроизведения после frozen install:

```powershell
pnpm build:storybook
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs empty-error-refinement
node scripts/data-display-calibration-measure.mjs empty-error-refinement
```

## Утверждение 44 вариантов

14.12.2026: владелец утвердил остаточные визуальные отклонения. Решение **ACCEPTED_DEVIATION**, отдельно от неизменённого результата измерителя DEVIATION_PENDING_OWNER. Архив `DEV-02.3-Empty-Error-Evidence.zip`: SHA-256 `1ff45c51100aff5dcf42ee5e48845111c6cea21af3722effebb194f972ca00e0`. 134 файла, CRC PASS, 132 PNG декодируются, 44 уникальных ID, оба JSON совпадают с загруженными отдельно. Архив предоставлен владельцем. Полные доказательства опубликованы в коммите `001bddd19318cb9b8da5cbb6d9fb37196b79b34c`: [каталог empty-error-refinement](assets/DEV-02.3-visual/calibration/empty-error-refinement). Сохранить каталог и предыдущие измерения без перезаписи.

ID: 9:51862, 9:51879, 9:51906, 9:51923, 9:51973, 9:51990, 9:52017, 9:52034, 9:52976, 9:52994, 9:53008, 9:53021, 9:53034, 9:53052, 9:53066, 9:53079, 9:53116, 9:53134, 9:53148, 9:53161, 9:53174, 9:53192, 9:53206, 9:53219, 8:16836, 8:16877, 8:17101, 8:17142, 8:17464, 8:17505, 8:17729, 8:17770, 9:51556, 9:51561, 9:51573, 9:51578, 9:51607, 9:51612, 9:51624, 9:51629, 8:16859, 8:17124, 8:17487, 8:17752.

## Card Composition Refinement

Baseline: [acceptance measurements](assets/DEV-02.3-visual/calibration/acceptance/measurements.json). 44 ACTIVE: KPI 12, Project 12, Brigade 8, Material 12. KPI и Material: исходная внешняя геометрия и типографика совпадают, цвет ведущих иконок отличается. Project: высота +4 px, Location 14/20/600 вместо Caption 12/16/400. Brigade: высота Desktop +4 px, Mobile совпадает за счёт аватара 48 px; Detail вместо Caption использует Body Emphasis, Contact вес 600 вместо 400, Initials 12/16/500 вместо 14/20/600, цвет текста не соответствует акценту. Исправлены приватная композиция заголовка, ведущие иконки, аватар и Contact; общий CardDescription, глобальные токены, Empty/Error/Loading и публичные контракты не изменены.

8 Project Active/Completed: в Figma текст 0% при шкале 75/100%. Не подменять корректное значение прогресса; эти варианты требуют решения по источнику. Статус проекта в калибровочной записи также повторяет подпись эталона; реальные локализованные stories используют корректные статусы. Материальный пример исходника сохраняется для сравнения, бизнес-правила остатков не меняются. Первичный патч `432308d119dd9882f54b8904414f46437575c154`: локальные format/lint/typecheck/Storybook PASS, unit 4/4, browser 14/14, калибровка 44/44 exit 0; [push CI](https://github.com/akkunov/build-control/actions/runs/49348336864) и [PR CI](https://github.com/akkunov/build-control/actions/runs/49348357028) success.

Архив `DEV-02.3-Card-Evidence.zip` предоставлен владельцем: SHA-256 `a02fe0d426e3f7910f5f0cb102fa494b25289a998a66c1eea55d9e8148e315de`, 134 файла, CRC PASS, 132 PNG декодируются, размеры PNG совпадают с JSON, 44 уникальных ID, оба JSON совпадают с отдельно загруженными. Геометрия 44/44, параметры типографики 196/196, текст 188/196 (8 известных ошибок источника). Число отличающихся пикселей 261139 → 151546; вне текста 98161 → 17034. KPI 42122 → 41312, Project 130371 → 45000, Brigade 51182 → 29030, Material 37464 → 36204. Суммы абсолютных отличий, не доля визуальной точности.

При непосредственном сравнении всех 44 пар PNG обнаружено, что ведущая иконка Project Card в Figma акцентная (#2563EB Light, #93C5FD Dark), а React использует secondary (#596B80 / #B8C6D8). Исправление: только Project Card использует `--bc-action-link`, KPI/Material сохраняют secondary. Браузерный тест различает семантический цвет по семейству. KPI/Brigade/Material (32 варианта) не требуют дополнительной правки по визуальному ревью, решение владельца ещё не принято. Сохранены правильные значения прогресса; контрастная граница заполнения в Dark остаётся, требует решения владельца как визуальное отклонение. В калибровке статус и количество воспроизводят исходные данные, не являются рабочими бизнес-данными. Исходник Figma не менялся.

Новый режим `project-card-refinement` выбирает только 12 Project Card из уже проверенной карты 44 карточек, отдельный каталог, защита wx. HOTFIX `f2fe22e1b476b72ca2e46d2a7b8de78080c78e2a`: [push](https://github.com/akkunov/build-control/actions/runs/49350251050) и [PR](https://github.com/akkunov/build-control/actions/runs/49350267268) success. Целевая калибровка 12/12: 72/72 параметры типографики, 12/12 геометрия, акцентный цвет иконки во всех вариантах; 42660 отличающихся пикселей, 6014 вне текста. Доказательства обоих прогонов опубликованы в `4ccb0989f554704061e8e825732a545062962053`.

## Утверждение 44 карточек

Решение владельца от 14.12.2026: ACCEPTED_DEVIATION, корректные значения прогресса сохраняются несмотря на 8 ошибок эталонного текста. [44 исходных измерения](assets/DEV-02.3-visual/calibration/card-refinement/measurements.json) и [12 финальных измерений Project](assets/DEV-02.3-visual/calibration/project-card-refinement/measurements.json). Последние 12 заменяют только Project ID при актуальном анализе; 44 уникальных ID, не 56. Результаты измерителя и исходники неизменны; решение владельца отдельно от классификации измерителя. Вместе с ранее утверждёнными Empty/Error/Loading принято 88/196 ACTIVE.

## Table Cell & Row Refinement

Baseline: acceptance/measurements.json, 40 ACTIVE (16 Table Cell, 24 Table Row), 126235 отличающихся пикселей (8550 Cell + 117685 Row). Выявлены status cell +1 px, header primary вместо secondary и отсутствующий сортировочный glyph, Location primary вместо secondary, Stock 13/20 вместо Caption 12/16 и без семантического цвета, мобильный Title 13/20/400 вместо 14/20/600, Location 13/20 вместо 12/16, горизонтальные ячейки вместо вертикальной группы на Mobile, несогласованные Desktop track widths. Row 64/80 и hover/selected background уже совпадают.

Реализация: TableCell caption и opt-in tone, header secondary, badge vertical alignment; TableRow opt-in record layout с отступами существующих токенов, TableRowSummary внутри td. Desktop и Mobile track geometry только в калибровочной композиции, DataTable остаётся универсальным и нативным; числовое выравнивание end сохранено, статический sort glyph не изображает интерактивную кнопку. Новая локализованная RowCompositions story и браузерные тесты 8 сочетаний RU/KY, Light/Dark, Desktop/Mobile, hover и selected priority, typography, native headers, contrast/axe и overflow. Тест 320px включает новую story. Существующие проверки sorting/selection сохраняются.

Режим `table-cell-row-refinement` — 40 уникальных ACTIVE ID, отдельный каталог и wx. Foundation CI `01bcdd6d2b97830315fec749e7921cf82ce5268e`: [push](https://github.com/akkunov/build-control/actions/runs/49353285232) и [PR](https://github.com/akkunov/build-control/actions/runs/49353294248) success (включая browser suite). Геометрия 40/40, параметры типографики и текст 112/112, отличающиеся пиксели 126235 → 58666, вне текста 19718 → 3384; 32 улучшения, 8 без изменений. Измерения [опубликованы](assets/DEV-02.3-visual/calibration/table-cell-row-refinement/measurements.json) на `a918d6b27bbfb1abf2962c6cf32f21fe2c31b805`. AT-48 остаётся NOT_RUN_APP. Финансовые варианты не активированы.

## Утверждение 40 вариантов таблиц

15.12.2026: владелец утвердил остаточные визуальные отклонения 40 уникальных ID по опубликованному комплекту table-cell-row-refinement. Решение ACCEPTED_DEVIATION, отдельно от неизменённой классификации измерителя DEVIATION_PENDING_OWNER. Противоречивые исторические демонстрационные строки числовой ячейки и Badge не определяют бизнес-правила. Всего 128/196 ACTIVE утверждены владельцем. Merge не разрешён.

## Mobile Record Refinement

8 ACTIVE (Work 4, Material 4). Baseline: acceptance/measurements.json, 58006 отличающихся пикселей, вне текста 32072. Work 131 → целевые 127 px, Material 131 → 123 px. Subtitle 14/20/600 вместо Caption 12/16/400 уже исправлен приватным CardHeading в Card refinement. Value 16/24/400 вместо Body Emphasis 14/20/600. Stock без обёртки наследует Times New Roman 16/normal вместо Inter Caption 12/16/400 и primary вместо success. Chevron 16 вместо 20 px.

Реализация: MobileRecord получает семантическую обёртку status с Caption и opt-in statusTone, Value использует Body Emphasis. Badge не переопределяется, детали dl/dt/dd, selected, пользовательские строки и actions сохранены. Гибкая ширина без фиксированной высоты. В standalone calibration и story Chevron 20 px, декоративный, без фиктивного действия. Цвет иконки не изменён без подтверждения. Вложенные ready DataTable используют тот же MobileRecord, поэтому общие проверки SSR, выбора и адаптивности обязательны; отдельный визуальный прогон ready DataTable остаётся для его итерации, принятые Empty/Error/Loading не изменяются. Исторические демонстрационные денежные строки и противоречивый Badge только в Figma-калибровке, не в бизнес-логике.

Тест 12 сочетаний 320/390/1440, RU/KY, Light/Dark: типографика, точные текстовые значения, семантический цвет, details, selected, decorative icon, a11y и overflow. Отдельный режим `mobile-record-refinement` (8 уникальных ID, wx). Новый прогон CI, браузерные тесты и визуальные измерения **NOT_RUN**.

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build:storybook
pnpm test:data-display
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs mobile-record-refinement
node scripts/data-display-calibration-measure.mjs mobile-record-refinement
```

DEV-02.3 IN_REVIEW; AT-48 NOT_RUN_APP; manual screen reader NOT_RUN; финансы PAUSED. Предыдущие доказательства не перезаписываются.

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build:storybook
pnpm test:data-display
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs table-cell-row-refinement
node scripts/data-display-calibration-measure.mjs table-cell-row-refinement
```

```powershell
pnpm build:storybook
pnpm test:data-display
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs card-refinement
node scripts/data-display-calibration-measure.mjs card-refinement
```

Каталог card-refinement отдельный, проверка всех 44 уникальных ACTIVE ID, защита wx. Для повторной проверки только Project Card после исправления цвета использовать:

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs project-card-refinement
node scripts/data-display-calibration-measure.mjs project-card-refinement
```

Предыдущие каталоги и классификации измерителя не перезаписываются. DEV-02.3 IN_REVIEW, AT-48 NOT_RUN_APP, manual screen reader NOT_RUN, финансы PAUSED.

## Реализация

Перенос кнопок Pagination исправлен. Пройдены 12 исходных вариантов и 160 дополнительных сценариев. Сопоставлены 196 ACTIVE в Chromium. Regression Gate 8/8 PASS. Для владельца подготовлены парные PNG, индивидуальные статусы и список открытых решений. [Финальная калибровка](DEV-02.3-VISUAL-CALIBRATION.md)

- `packages/ui/src/data-display/` содержит Card и области, KPI/Project/Brigade/Material Card, Badge, Table Cell, Table Row, DataTable, Mobile Record, Pagination, Progress, Inline Filters и Empty/Loading. Error State собирается из Empty State и слота DataTable. Клиентские границы ограничены таблицей и интерактивными композициями Controls.
- `packages/i18n/` содержит типизированный namespace `dataDisplay` для RU/KY, включая длинные кыргызские подписи демонстрационных записей. Storybook использует существующую систему языка и темы. Сортировка числовых значений в демонстрации сравнивает точные целые строки через BigInt.
- `apps/storybook/src/data-display*` содержит интерактивные примеры, матрицы, SSR fixture и негативные проверки типов. `scripts/*data-display*` и `.github/workflows/ci.yml` содержат проверку соответствия источника, unit, responsive, browser a11y и SSR.

## Карта источников

В выбранных 18 семействах AUTH обнаружены **284 варианта**. **196 ACTIVE**, **48 EXCLUDED_FINANCE**, **40 DEFERRED**. В структурной карте **4 546 слоёв**. Финансовые варианты включают отдельно выделенные Payment Badge и Finance Card и 24 платёжных варианта внутри Table Cell, Table Row, Mobile Record и Data Table. В DEFERRED учтены Filter Panel, Skeleton, Blocking Loading, No tasks и No notifications. [Детерминированная карта](DEV-02.3-figma-map.json).

| Источник | Активные | Финансовые | Отложенные |
| --- | ---: | ---: | ---: |
| DS-06 Data Display `8:11531` | 164 | 48 | 0 |
| DS-07 Filter Panel `8:25422` | 0 | 0 | 12 |
| DS-09 Loading, Skeleton, Empty, Error | 32 | 0 | 28 |

Варианты с общим оформлением используют одни и те же React-примитивы. Экспорт содержит денежные строки у KPI и части Works. В Storybook используются нефинансовые данные; геометрия, цвета и типографика описаны по источнику. Card и Inline Filters имеют статус `MISSING_REFERENCE` для собственных кадров. Для Card используются геометрия композиций DS-06, для Inline Filters — принятые Controls и структура полей DS-07.

## Visual QA и недостающие PNG

Визуальная приёмка Figma ожидает эталонных PNG. Актуальный индекс HANDOFF содержит PNG AUTH-01–04 и DIR-01. Для выбранных семейств карта фиксирует 22 записи `MISSING_REFERENCE`. У пакета отсутствует проверенный Figma File Key. Артефакты Chromium подтверждают браузерный рендер.

Единый список Node ID для дополнительного точечного экспорта PNG:

| Раздел | Кадры |
| --- | --- |
| DS-06 Data Display, корень `8:11531` | Work Badge `8:11534`, Progress `8:11790`, Table Cell `8:12112`, Table Row `8:12240`, Mobile Record `8:12710`, Pagination `8:12932`, KPI Card `8:13152`, Project Card `8:13338`, Brigade Card `8:14092`, Material Card `8:14200`, Data Table `8:16616` |
| DS-07 Modals & Overlays, корень `8:21013` | Filter Panel `8:25422`, справочный кадр для следующей итерации |
| DS-09 System States & Feedback, корень `9:50171` | Loading `9:51552`, Empty State `9:51858`, Error State `9:52972` |
| DS-05 UI Controls, корень `8:3025` | Search Input `8:5440`, справочный кадр компоновки Inline Filters |

Перечень запросов ограничен кадрами, нужными для приёмки и смежного Filter Panel. Исторические исключения и отложенный Skeleton перечислены в полной карте. Эталоны русскоязычных актуальных макетов и исторические исходные слои могут содержать разные строки; сравнение следует проводить с учётом языка, состояния, плотности и данных.

## Проверки

Windows, Node.js 24.24.0, pnpm 12.28.0, Chromium 159.0.8154.6, Playwright 1.65.2, Axe 4.14.1. Для браузерной проверки использован существующий Playwright с локальным Storybook preview. Плагин Browser в сессии отсутствует.

| Gate / AT | Ожидание и результат | Команда и статус |
| --- | --- | --- |
| Supply chain | Точные версии, frozen lockfile. Аудит на уровне high прошёл, найдено 5 moderate. | `pnpm install --frozen-lockfile`, `pnpm audit --audit-level high`, exit 0. Gitleaks проверяется в Foundation CI. |
| Источники и токены | Git LFS, HANDOFF 224 SHA-256, 239 переменных и 7 коллекций, 170 CSS свойств, 69 пар, 138 алиасов, 34 TEXT, 122 SVG, Inter 4.1, Controls 388. | `git lfs fsck`, `pnpm test`, `pnpm test:design`, `pnpm test:fonts`, `pnpm test:controls`, exit 0. |
| Quality | Формат, lint, strict TS с негативными API кейсами, unit и двуязычный анализ JSX. | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, exit 0. |
| Data Display | Детерминизм карты, пограничные значения, согласованность словарей и привязки к историям. Unit 4/4. | `pnpm test:data-display`, exit 0. |
| Браузер Data Display | 20 комбинаций без горизонтального переполнения страницы, 10 целевых историй, сортировка и выбор с клавиатуры, сохранение ID между страницами, Apply/Reset, disabled/empty, коллбэки пагинации, System и гидратация. 4/4 теста. | `pnpm test:data-display:browser`, exit 0. [Матрица](assets/DEV-02.3-visual/matrix.json). |
| Доступность Data Display | Axe 0 нарушений по проверенным правилам WCAG 2.2 AA в 20 сочетаниях. Минимум контраста Badge 4,53:1. Progress 4,59:1 в светлой и 7,63:1 в тёмной теме после добавления контрастной границы. | `pnpm test:data-display:browser`, exit 0. |
| Сборки и HTTP | Web/API и Storybook собраны. Production Web вернул 200 на `/` и `/health`. | `pnpm db:generate`, `pnpm build`, `pnpm build:storybook`, `pnpm test:smoke`, exit 0. |
| PostgreSQL | Windows Docker не разрешил имя `auth.docker.io` при загрузке закреплённого PostgreSQL. | `pnpm test:integration` локально BLOCKED. Проверка выполняется в Foundation CI. |
| Локализация браузера | Восемь сочетаний и сохранение предпочтения после перезапуска. | `pnpm test:i18n:browser`, exit 0. |
| Браузерная регрессия | Foundation 2/2, Inter 1/1, Controls 4/4 с 388 исходными сценариями. | `pnpm test:design:browser`, `pnpm test:fonts:browser`, `pnpm test:controls:browser`, exit 0. |
| Git | Изменения Figma, lockfile и снимков DEV-02.2 отсутствуют. | `git diff --cached --check`, exit 0. |
| Production AT-48 | Browser QA относится к общим компонентам Storybook. | **NOT_RUN_APP**. |

Storybook предупреждает о размере существующего preview chunk и обработке директив `use client` при сборке Vite. SSR-тест проверяет серверный HTML и гидратацию в Chromium. Проверка ручным screen reader остаётся **NOT_RUN**.

При просмотре PNG обнаружен перенос короткой подписи выбора по буквам в узкой колонке. Колонка учитывает ширину слова. Матрица проверяет однострочное отображение короткой подписи на 768, 1024 и 1440 px для обоих языков.

## Скриншоты Chromium

| Viewport | RU Light | RU Dark | KY Light | KY Dark |
| --- | --- | --- | --- | --- |
| Desktop 1440×960 | [PNG](assets/DEV-02.3-visual/1440-ru-light.png) | [PNG](assets/DEV-02.3-visual/1440-ru-dark.png) | [PNG](assets/DEV-02.3-visual/1440-ky-light.png) | [PNG](assets/DEV-02.3-visual/1440-ky-dark.png) |
| Mobile 390×900 | [PNG](assets/DEV-02.3-visual/390-ru-light.png) | [PNG](assets/DEV-02.3-visual/390-ru-dark.png) | [PNG](assets/DEV-02.3-visual/390-ky-light.png) | [PNG](assets/DEV-02.3-visual/390-ky-dark.png) |

«DEV-02.3a (по данным владельца): Regression Gate 8/8 PASS; Source integrity 5/5 PASS; Data Display Browser 12/12 PASS (матрица, клавиатура, состояния, SSR, KY hydration, ID, selection, поиск, scroll, заголовки, loading, retry); Controls Browser 4/4 PASS; Unit 4/4 PASS. DD-01 DEFERRED_BY_OWNER; DD-02 и DD-03 PASS. DEV-02.3 IN_REVIEW; AT-48 NOT_RUN_APP; manual screen reader NOT_RUN.»


### Mobile Record HOTFIX-01d/e/f/g/h

- Baseline: `a36e1ee`.
- Geometry: 8/8.
- Typography and text colors: 32/32 each.
- Chevron secondary color: 8/8.
- Responsive browser matrix: 12/12.
- Regression Gate: 9/9 PASS.
- Production build: PASS, zero cached tasks.
- Frozen install: PASS in isolated environment.
- Dependency audit: exit 0, five moderate advisories.
- Evidence integrity: 26/26 PASS.
- Evidence overwrite protection: PASS.
- Local PostgreSQL integration: BLOCKED_ENV.
- Gitleaks and new Foundation CI: NOT_RUN.
- Owner acceptance: 128/196.
- DEV-02.3: IN_REVIEW.
- AT-48: NOT_RUN_APP.
- Manual screen reader: NOT_RUN.
- Finance: PAUSED.

Evidence ZIP SHA-256:

`9ED7B7861AECDEB1478BBE1F0353CE50AACA81AACCB34B7650F102D5F39F9734`

Previous evidence and historical results are preserved.
Visual acceptance remains pending owner approval.

## Утверждение 8 вариантов Mobile Record

15.12.2026 владелец явно утвердил все 8 вариантов Mobile Record, остаточные визуальные отклонения и результаты независимого аудита HOTFIX Evidence. Решение: **ACCEPTED_DEVIATION** для `8:12714`, `8:12747`, `8:12759`, `8:12792`, `8:12824`, `8:12857`, `8:12869`, `8:12902` (Work 4, Material 4; Desktop/Mobile, Light/Dark). Вместе с 128 ранее утверждёнными вариантами — **136/196 ACTIVE**, осталось 60. Это не VISUAL_PASS; исходные Figma и классификация измерителя DEVIATION_PENDING_OWNER сохраняются. Финальные данные только для этих 8 ID: [измерения](assets/DEV-02.3-visual/calibration/mobile-record-hotfix/measurements.json), [captures](assets/DEV-02.3-visual/calibration/mobile-record-hotfix/captures.json). Предыдущий прогон mobile-record-refinement сохранён. SHA-256 ZIP подтверждён: `9ED7B7861AECDEB1478BBE1F0353CE50AACA81AACCB34B7650F102D5F39F9734`; 26 файлов, CRC без ошибок, 24 PNG декодируются.

Удалённый Foundation CI на `a0951770b6f0be57803d85ce96a6b46b638fecc2`: [push #78](https://github.com/akkunov/build-control/actions/runs/49459488273) и [PR #79](https://github.com/akkunov/build-control/actions/runs/49459494984) — success. Локальные исторические BLOCKED_ENV/NOT_RUN не изменяются; Gitleaks и PostgreSQL integration прошли в CI. DEV-02.3 остаётся IN_REVIEW; AT-48 NOT_RUN_APP; manual screen reader NOT_RUN; финансы PAUSED. Merge PR №10 не разрешён. WAVE-01 не запущена: PARALLEL-04 runtime validation и подтверждение baseline обязательны.

## Утверждение 8 вариантов DataTable Ready

15.12.2026 владелец утвердил остаточные визуальные отклонения и правильное disabled-состояние Pagination для восьми ACTIVE ID: `8:16620`, `8:16777`, `8:16897`, `8:17042`, `8:17248`, `8:17405`, `8:17525`, `8:17670`. Условие публикации и успешного CI выполнено на `76eade613d5b372c017ac626dd86a11c2748a6a4`: [push #82](https://github.com/akkunov/build-control/actions/runs/49468621143), [PR #83](https://github.com/akkunov/build-control/actions/runs/49468627220) — success. Решение **ACCEPTED_DEVIATION**, не VISUAL_PASS. Всего **144/196 ACTIVE**, осталось 52. Исходники Figma, классификация измерителя и предыдущие evidence сохраняются.

[Финальные измерения](assets/DEV-02.3-visual/calibration/data-table-ready-refinement/measurements.json) и [captures](assets/DEV-02.3-visual/calibration/data-table-ready-refinement/captures.json) опубликованы вместе с 24 PNG. Предоставленный владельцем ZIP `DEV-02.3-DataTable-Ready-Evidence.zip`: SHA-256 `0E068046951EF8585827EDA2A813EB23BBBA1F49DD02F235DD49EC46D2C8E944`, 61 файл (56 PNG, 5 JSON). ZIP и дополнительные браузерные снимки остаются отдельным evidence, в коммит вошли 26 файлов финальной калибровки. Геометрия 8/8, типографика, цвет текста и содержание 128/128; пиксельные отличия 981344 → 79727, вне текстовых масок 732508 → 24675. По отчёту исполнителя: Regression Gate 9/9, browser 16/16, Controls browser 4/4, 20 сочетаний RU/KY × Light/Dark × 5 ширин, axe 0; независимый визуальный аудит архива PASS, браузер не перезапускался.

Противоречивые цвета статуса «Баштала элек» и заголовок Materials «Жумуштар» в Figma относятся к калибровочным данным, не бизнес-контракту. На следующем этапе Badge & Progress проверить семантику статусов и числовые значения прогресса без воспроизведения ошибок Figma. Финансы PAUSED; DEV-02.3 IN_REVIEW; AT-48 NOT_RUN_APP; manual screen reader NOT_RUN. Merge не разрешён. По решению владельца PARALLEL-01–05 приостановлены, WAVE-01 не запускается; последовательная разработка продолжается.

## Утверждение 40 вариантов Badge & Progress

15.12.2026 владелец утвердил все 40 ACTIVE вариантов: корректные подписи RU/KY, адаптивную геометрию Badge, контрастную границу Progress и остаточные визуальные отклонения. Условие публикации и CI выполнено на `722173fd7e4546288928920c4fc72514052ae893`: [push #86](https://github.com/akkunov/build-control/actions/runs/49485537377), [PR #87](https://github.com/akkunov/build-control/actions/runs/49485544330) — success. Принято **184/196 ACTIVE**, осталось 12 Pagination. Исходные 2 VISUAL_PASS, 36 REFERENCE_INCONSISTENCY и 2 DEVIATION_PENDING_OWNER сохраняются; 38 отклонений ACCEPTED_DEVIATION по решению владельца.

Work Badge (20): `8:11538`, `8:11544`, `8:11552`, `8:11562`, `8:11568`, `8:11575`, `8:11581`, `8:11589`, `8:11599`, `8:11605`, `8:11621`, `8:11627`, `8:11635`, `8:11645`, `8:11651`, `8:11658`, `8:11664`, `8:11672`, `8:11682`, `8:11688`.

Progress Bar (20): `8:11794`, `8:11799`, `8:11805`, `8:11811`, `8:11817`, `8:11823`, `8:11828`, `8:11834`, `8:11840`, `8:11846`, `8:11860`, `8:11865`, `8:11871`, `8:11877`, `8:11883`, `8:11889`, `8:11894`, `8:11900`, `8:11906`, `8:11912`.

[Измерения](assets/DEV-02.3-visual/calibration/badge-progress-refinement/measurements.json), [captures](assets/DEV-02.3-visual/calibration/badge-progress-refinement/captures.json) и 120 PNG опубликованы. По предоставленному отчёту независимого аудита ZIP: 254 файла (248 PNG, 6 JSON), CRC PASS, SHA-256 `9F169C770D7466968CBB5739406B678ED9DB4C8D843695E8FF03DF7BD2C4C469`. 16 BADGE_LABEL, 4 BADGE_LABEL_TERMINOLOGY, 16 PROGRESS_LABEL. Badge переносит длинные локализованные подписи; Progress geometry 20/20, width deviation 0 px. Минимальный Badge contrast 4.53:1; Progress Light fill 4.59:1, Dark fill 2.66:1, Dark visible outline 7.63:1. Pixel differences 27961 → 66039 из-за корректных подписей и геометрии; не маскировать. Regression Gate 9/9, browser 17/17, Controls browser 4/4, unit 4/4 по локальному отчёту. Независимый браузерный перезапуск и ручной screen reader NOT_RUN; AT-48 NOT_RUN_APP. Финансы PAUSED, DEV-02.3 IN_REVIEW. Следующая задача — только 12 Pagination, без OpenCode. Merge PR №10 не разрешён. Предыдущие evidence и исторические статусы сохраняются.

## Утверждение 12 вариантов Pagination

15.12.2026 владелец утвердил все 12 ACTIVE ID, корректную нумерацию, перенос подписи и остаточные отклонения, а также регрессию DataTable Ready 8/8. Условие публикации и CI выполнено на `d024995f14ab26a0a9422ccca06067d1fe85b98d`: [push #90](https://github.com/akkunov/build-control/actions/runs/49489142236), [PR #91](https://github.com/akkunov/build-control/actions/runs/49489155643) — success. Решение ACCEPTED_DEVIATION для `8:12936`, `8:12952`, `8:12968`, `8:12984`, `8:13000`, `8:13016`, `8:13045`, `8:13061`, `8:13077`, `8:13093`, `8:13109`, `8:13125`. Исходные 4 DEVIATION_PENDING_OWNER и 8 REFERENCE_INCONSISTENCY сохранены. Всего **196/196 ACTIVE**.

[Измерения](assets/DEV-02.3-visual/calibration/pagination-refinement/measurements.json), [captures](assets/DEV-02.3-visual/calibration/pagination-refinement/captures.json), [160 узких сценариев](assets/DEV-02.3-visual/calibration/pagination-refinement/pagination-regression.json), [DataTable regression](assets/DEV-02.3-visual/calibration/pagination-ready-regression/measurements.json). 39 + 26 файлов evidence, 5 файлов реализации. Geometry, typography 14/20/600, text colors, semantics, ARIA и размеры кнопок 40/48 px — 12/12 по аудиту. Pixel differences 16618 → 7888, outside text 11308 → 4064. DataTable Ready 8/8 actual PNG identical blob SHA. ZIP SHA-256 `283F225D8E0E4D98FB643C977B33096BD7C91CB68434D45345BC64174A505137`, 5849083 bytes, 704 files (680 PNG, 14 JSON, 9 log, 1 Markdown), CRC повторно проверен без ошибок. Regression Gate 9/9, browser 18/18, Controls 4/4, unit 4/4, standalone Pagination 160/160 по отчёту. Непосредственно в этом аудите Chromium не перезапускался.

## Итоговый аудит DEV-02.3

Дата 15.12.2026. Проверенная реализация `d024995f14ab26a0a9422ccca06067d1fe85b98d`, main `d1ee8273425064c04608cebd798101e23617cfd5`, PR №10 open/draft, mergeable true, mergeable_state clean на момент проверки. 23 commits ahead, 0 behind. Сравнение полных Git trees (оба truncated=false): 2674 изменённых/добавленных blob paths, 2635 новых evidence, 39 прочих, 0 удалений, 0 изменений существовавших на main evidence. Сохранены Figma raw, source tokens, pnpm-lock.yaml, dependency declarations, backend/Prisma, business specifications; root package scripts и CI расширены тестами. PR не слит. На документационном HEAD требуется новый CI.

- Coverage: карта 284 вариантов, 196 ACTIVE по 14 семействам, 48 EXCLUDED_FINANCE, 40 DEFERRED. Итоговые measurements покрывают все 196 уникальных ID; Project hotfix заменяет только 12 Project ID, Mobile hotfix только 8 Mobile Record, DataTable regression не добавляется к coverage. Все 196 наборов actual/reference/diff присутствуют; все 196 reference blob SHA совпадают с recovery-02/crops. Финальные сырые статусы: 2 VISUAL_PASS, 142 DEVIATION_PENDING_OWNER, 52 REFERENCE_INCONSISTENCY, 0 IMPLEMENTATION_DEFECT, 0 BLOCKED_CONTENT. Владелец принял 194 отклонения; не выдавать за pixel-perfect. Исторический map missingPng не означает отсутствие финальных индивидуальных ACTIVE crops.
- Architecture: presentation, table-elements, controls, generic table, pure values и CSS Modules разделены; public index exports typed contracts, UI не импортирует API, Prisma, auth или feature modules. Controlled callbacks, stable unique row IDs, discriminated state, nonempty typed columns, bounded pagination and progress; decimal quantities передаются как strings/ReactNode, без денежной логики. Не добавлены зависимости. Typecheck с негативными контрактами @ts-expect-error проходит; это не обход production-типов.
- Accessibility/i18n: native table/th/td/tr, named scroll region, semantic mobile list, selection checkbox, aria-sort, aria-current/live, progressbar range, status role, localized labels supplied by consumer; RU/KY parity, 20 viewport/theme/language combinations, SSR/hydration, keyboard, axe проверены локальным отчётом и удалённым CI. DD-02/03 PASS, DD-01 DEFERRED_BY_OWNER. Темы и CSS используют существующие semantic variables. Scope ограничен общими компонентами и Storybook, а не реализацией бизнес-экранов.
- CI: оба foundation jobs success, все 28 отображённых steps success, включая frozen install, LFS fsck, dependency audit (high threshold), secret scan и его negative detection test, Prisma generation, formatting, lint, typecheck, unit/source hashes, design/tokens/fonts, Controls/Data Display map, build, Storybook, disposable PG integration, production smoke, i18n/theme/fonts/controls/data-display Chromium. Не утверждать отсутствие moderate advisories или независимый запуск тестов. Локальные исторические ограничения PG/Gitleaks сохранены.
- Неблокирующие ограничения: ручной screen reader NOT_RUN; AT-48 NOT_RUN_APP; 48 финансовых и 40 отложенных Figma variants не входят в acceptance; DD-01 DEFERRED_BY_OWNER; Storybook warnings о chunk >500 kB и module-level use client; dependency audit порог high, не доказательство отсутствия всех advisories. При будущей интеграции DataTable desktop и mobile деревья одновременно смонтированы и скрываются CSS: renderer должен быть без побочных эффектов/коллизий DOM ID; column/detail/filter IDs должны оставаться уникальными. Валидация этих ID вне текущих row-ID checks — рекомендация для будущих потребителей, не подтверждённый дефект текущих сценариев. Не расширять scope до бизнес-экранов.

Вердикт: **PASS_SCOPED_WITH_LIMITATIONS**, визуальная приёмка 196/196 зафиксирована. DEV-02.3 остаётся IN_REVIEW до решения владельца о закрытии/merge и проверки нового документационного HEAD. DEV-02.4 не начат. Финансы PAUSED. Исторические evidence и статусы не изменены.

## Закрытие DEV-02.3

15.12.2026 владелец утвердил итоговый аудит и разрешил merge с сохранением истории. Foundation CI на `b67af69e8055039f326a01c60caafc3bd96f2952`: [push #92](https://github.com/akkunov/build-control/actions/runs/49490251967) и [PR #93](https://github.com/akkunov/build-control/actions/runs/49490263418) success. PR №10 merged (merge commit, no squash/rebase) на `7ab89c794a83d8d705361edec631aca197d5ef7e`; родители `d1ee827` и `b67af69`. [Foundation CI main #94](https://github.com/akkunov/build-control/actions/runs/49491215466) — success. DEV-02.3 **ACCEPTED**: 196/196 ACTIVE, 2 VISUAL_PASS + 194 ACCEPTED_DEVIATION, PASS_SCOPED_WITH_LIMITATIONS. Ручной screen reader NOT_RUN, production AT-48 NOT_RUN_APP, DD-01 DEFERRED_BY_OWNER, финансы PAUSED. Следующий разрешённый шаг: DEV-02.4.0 Source Preflight без реализации и изменений Figma. Документационный коммит закрытия требует собственного CI.
