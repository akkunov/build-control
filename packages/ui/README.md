# @build-control/ui

Строгий React UI для web и Storybook, React 19.3.1 объявлен peer dependency. Вызывающий пакет подключает `@build-control/design-tokens/tokens.css`, при необходимости `typography.css` и `@build-control/ui/foundation.css`.

```tsx
import { Icon } from "@build-control/ui";
import { icon_arrow_left } from "@build-control/ui/icons";

<Icon icon={icon_arrow_left} label={translatedLabel} />;
<Icon icon={icon_arrow_left} decorative />;
```

Именованный импорт поддерживает удаление неиспользованных определений сборщиком. `IconDefinition` и `IconName` экспортируются из корня. `iconNames` из `./icons` содержит типизированный список. Исходный viewBox и размер по умолчанию — 24 × 24. Контролы DS-05 используют размещение 16 или 20 px согласно Figma. Цвет наследуется через `currentColor`; выбирайте семантический токен по контексту. Определения содержат исходный путь и SHA-256. Генерация — `pnpm design:generate`, проверка — `pnpm test:design`.

`./theme` содержит `ThemePreference`, `themePreferences`, `parseThemePreference`, `resolveTheme` и `themeBootstrap`. `./theme-client` содержит `useDocumentTheme`, который синхронизирует `data-theme` с предпочтением и отслеживает системную тему в нужном режиме. Вызывающее приложение управляет предпочтением и локализованными подписями. `Icon` и чистые функции темы доступны при SSR.

## Controls

Импортируйте примитивы и типы props из `@build-control/ui`. Подключите CSS токенов, `typography.css` и `fonts.css` в корне приложения. У всех примитивов refs и события выводятся из соответствующего HTML-элемента. Текст приходит из словарей вызывающего кода.

| Экспорт | Контракт |
| --- | --- |
| `Button` | `variant` primary/secondary/destructive/ghost, `size` s/m/l, `icon`, `loading`. Нативный button, по умолчанию type=button. |
| `IconButton` | Обязательные `label` и `icon`; secondary/ghost, s/m/l, loading. |
| `Input` | `label`, `density` desktop/mobile, `helperText`, `error`, `trailingIcon`. Нативные value/defaultValue, name, required, readOnly, autoComplete и ref. |
| `Select` | `options` с value/label/disabled, `label`, `placeholder`, `helperText`, `error`, density. Для readOnly передайте управляемое value; оно отправляется формой. Пустое значение зарезервировано для placeholder. |
| `Checkbox` | `label`, density, `indeterminate` и нативные checked/defaultChecked. Mixed отдельно от checked; вызывающий код обновляет indeterminate при смене состояния. |
| `Radio` / `RadioGroup` | Нативные radio с общим name. Группа получает options, label, density, value либо defaultValue и onValueChange для управляемого режима. `RadioGroup` передаёт ref на fieldset. |
| `Switch` | Нативный checkbox с ролью switch, label, density и checked/defaultChecked. |

Select и Checkbox содержат client boundary для событий readOnly и DOM indeterminate. Набор иконок для Controls доступен из `./control-icons`, полный каталог — из `./icons`. Карта соответствия — [AUTH DS-05](../../docs/reviews/DEV-02.2-figma-map.json).

## Data Display

Импорты и типы доступны из `@build-control/ui`. Строки, включая доступные имена, передаются из словаря потребителя. Входные количества можно передавать строками с сохранением точности.

| Экспорт | Контракт |
| --- | --- |
| `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, `CardActions` | Общая поверхность и области, `CardTitle.as` задаёт уровень заголовка h2–h6. |
| `KpiCard` | `title`, `value`, опциональные `icon`, `detail`, `detailIcon`, `trend`. |
| `ProjectCard` | `title`, `description`, `icon`, слоты `status`, `progress`, `owner`. |
| `BrigadeCard`, `MaterialCard` | Готовые подписи, контакт или количество, состояние и тон от потребителя. Brigade принимает `initials` и `density`. |
| `Badge` | `variant` neutral/info/review/success/danger, локализованные `children`, `icon` для переопределения или `false` для отключения иконки. |
| `TableCell`, `TableRow` | Нативные `td`/`th` и `tr`. Варианты ячейки text/number/status/caption, `tone` secondary/success, `scope` для заголовка; `selected`, `density` и opt-in `layout="record"` для строки. `TableRowSummary` — вертикальная композиция title/description/value внутри нативной ячейки. |
| `DataTable<Row>` | `columns` — непустой кортеж с ID, `header` и `cell(row)`, `sortLabel` включает сортировку колонки. `getRowId(row)` возвращает непустой уникальный стабильный ID. `sorting` и `selection` управляемые. `state`, `filters`, `pagination` и `mobileRecord` задаются потребителем. |
| `MobileRecord` | Заголовок и описание, действия, пары `details`, `value` и `status`; опциональный `statusTone` задаёт семантический тон текстового статуса. Badge сохраняет собственную семантику. |
| `Pagination` | `page`, `pageSize`, `totalItems`, `onPageChange`, опциональные `pageSizes` и `onPageSizeChange`, локализованные `labels`. При уменьшении набора отображается допустимая страница без автоматического callback. |
| `InlineFilters` | Управляемые `search` и список `filters`, глобальный `disabled`, локализованные подписи и `onApply`/`onReset`. |
| `Progress` | `label`, `value`, `density`, опциональный `valueText` для ARIA и видимой подписи. Конечные значения ограничиваются 0–100, NaN и Infinity приводятся к 0. |
| `EmptyState`, `LoadingState` | Готовые `title` и `description`, опциональное действие у Empty State. Варианты Empty State no-data/no-results/error, `layout` standalone/embedded (по умолчанию standalone), Loading State inline/page/embedded. `embedded` — неблокирующая композиция внутри контейнера без собственной рамки, с описанием Body Default. |

Задавайте `state.kind` как `empty`, `loading` или `error` и передавайте соответствующую композицию в `content`. Desktop сохраняет таблицу, ниже 48 rem при наличии `mobileRecord` активируется список. В возвращаемой мобильной записи показывайте те же значимые данные и действия. Для локальной прокрутки передавайте `scrollLabel`, чтобы регион получил доступное имя и место в порядке Tab. Колбэки DataTable, Pagination и Inline Filters используются в клиентской композиции. HTML разметка поддерживает SSR и последующую гидратацию.

[Контракт DEV-02.3](../../docs/specifications/DEV-02.3.md) · [Карта AUTH → React](../../docs/reviews/DEV-02.3-figma-map.json).
