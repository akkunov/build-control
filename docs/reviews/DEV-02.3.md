# DEV-02.3 — Data Display

- Статус **IN_REVIEW**. Ветка `feat/dev-02-3-data-display`, база `d1ee8273425064c04608cebd798101e23617cfd5`. HEAD и ссылки Push CI и PR CI фиксируются в GitHub.
- DEV-02.2 принят владельцем. Коммит решения `80eb08cfcf4e645022f6f11b970132a0f901bbb1`, merge `d1ee8273425064c04608cebd798101e23617cfd5`. [PR №9](https://github.com/akkunov/build-control/pull/9) · [Push CI](https://github.com/akkunov/build-control/actions/runs/49209131792) · [PR CI](https://github.com/akkunov/build-control/actions/runs/49209137880) · [Foundation CI main](https://github.com/akkunov/build-control/actions/runs/49209681523).
- Контракт среза и публичный API описаны отдельно. Production AT-48 имеет статус **NOT_RUN_APP**. Финансы **PAUSED**. [Спецификация](../specifications/DEV-02.3.md) · [API](../../packages/ui/README.md#data-display).

## Актуализация Loading

На SHA `43d2cf72ad470ae719b07d2e939a1e8740de3a68` реализован отдельный Embedded Loading и доработан Standalone Loading. Сохранённые измерения 12/12 показывают совпадение внешней геометрии и типографики, при этом все 12 остаются DEVIATION_PENDING_OWNER. Foundation CI push и PR на этом SHA прошли. [Сверка, ссылки и ограничения](DEV-02.3-VISUAL-CALIBRATION.md#актуализация--loading-refinement-и-embedded-loading). Повторный локальный прогон в сеансе актуализации не выполнялся. Статус задачи IN_REVIEW.

## Empty & Error State Refinement

Подготовлено исправление 32 ACTIVE вариантов: описание Body Default, явная композиция embedded без рамки, семантическая ошибка standalone, размер действия по density, Secondary для очистки, без лишней иконки в калибровке. Заголовок DataTable в калибровке сохраняет действие экспорта в состояниях Empty/Error/Loading. Loading не изменён. Добавлены браузерные проверки и режим из 44 уникальных ID (32 Empty/Error + 12 Loading), который сохраняет доказательства в отдельном каталоге.

Проверки нового патча и визуальные измерения пока **NOT_RUN**. Для воспроизведения после frozen install:

```powershell
pnpm build:storybook
pnpm test:data-display:browser
node scripts/data-display-calibration.mjs empty-error-refinement
node scripts/data-display-calibration-measure.mjs empty-error-refinement
```

Новые PNG и JSON не созданы в текущем сеансе. Предыдущие доказательства и статусы не изменены. DEV-02.3 IN_REVIEW, AT-48 NOT_RUN_APP, manual screen reader NOT_RUN; финансы PAUSED.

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
