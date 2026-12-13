# BUILD CONTROL · Storybook

Из корня монорепозитория выполните `pnpm storybook`. Storybook доступен на http://127.0.0.1:6006. В панели инструментов выберите RU или KY, системную, светлую или тёмную тему и ширину 320, 390, 768, 1024 или 1440 px. Навигация Storybook содержит демонстрации токенов и типографики, галерею иконок и объединённый пример темы.

`pnpm build:storybook` собирает статические файлы в `apps/storybook/dist`. После production-сборки web и Storybook команда `pnpm test:design:browser` проверяет обе поверхности в Chromium и записывает скриншоты. Путь вывода можно задать через `BC_DESIGN_ARTIFACTS`.

Storybook 11.0.5, React Vite 11.0.5 и Vite 8.4.2 закреплены в lockfile. Источник UI — проверенные переменные, TEXT styles и SVG HANDOFF. Статическая сборка выдаёт локальный Inter Variable 4.1 с хешем в имени файла и OFL-уведомление `/licenses/Inter-OFL-1.1.txt`. В production-хостинге хешированные WOFF2 можно отдавать с `Cache-Control: public, max-age=31536000, immutable`. `pnpm test:fonts:browser` проверяет локальное использование Inter даже при блокировке внешней сети. Источник Figma остаётся доступен для отдельной визуальной сверки.
