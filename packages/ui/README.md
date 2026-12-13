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
