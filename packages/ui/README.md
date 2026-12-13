# @build-control/ui

Строгий React UI для web и Storybook, React 19.3.1 объявлен peer dependency. Вызывающий пакет подключает `@build-control/design-tokens/tokens.css`, при необходимости `typography.css` и `@build-control/ui/foundation.css`.

```tsx
import { Icon } from "@build-control/ui";
import { icon_arrow_left } from "@build-control/ui/icons";

<Icon icon={icon_arrow_left} label={translatedLabel} />;
<Icon icon={icon_arrow_left} decorative />;
```

Именованный импорт поддерживает удаление неиспользованных определений сборщиком. `IconDefinition` и `IconName` экспортируются из корня. `iconNames` из `./icons` содержит типизированный список. Единственный подтверждённый размер SVG — 24 × 24. Цвет наследуется через `currentColor`; выбирайте семантический токен по контексту. Определения содержат исходный путь и SHA-256. Генерация — `pnpm design:generate`, проверка — `pnpm test:design`.

`./theme` содержит `ThemePreference`, `themePreferences`, `parseThemePreference`, `resolveTheme` и `themeBootstrap`. `./theme-client` содержит `useDocumentTheme`, который синхронизирует `data-theme` с предпочтением и отслеживает системную тему в нужном режиме. Вызывающее приложение управляет предпочтением и локализованными подписями. `Icon` и чистые функции темы доступны при SSR.
