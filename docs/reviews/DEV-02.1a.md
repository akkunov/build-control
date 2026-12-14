# DEV-02.1a — локальный Inter Variable

- Статус **ACCEPTED**. Владелец принял реализованный архитектурный объём после независимой технической проверки. HEAD `14b6c0bb6f5d5e9037d12bc0e9f9aeec4645f000` слит с разрешения владельца, CI main на `e5acdc4419dd9068a286b5b66a9b5eafb69e75f3` прошёл. [PR №8](https://github.com/akkunov/build-control/pull/8) · [Push CI](https://github.com/akkunov/build-control/actions/runs/49138513980) · [PR CI](https://github.com/akkunov/build-control/actions/runs/49138585701) · [CI main](https://github.com/akkunov/build-control/actions/runs/49139367293).
- Владелец подтвердил ручную приёмку DEV-02.1 **10/10 PASS** в архитектурном объёме. Проверенный HEAD PR №7 `8048dc0244f9d02c20c4ace953419a61a6dd0bba` прошёл push и PR CI. После разрешённого слияния прошёл итоговый CI main. [PR №7](https://github.com/akkunov/build-control/pull/7) · [Push CI](https://github.com/akkunov/build-control/actions/runs/49105493717) · [PR CI](https://github.com/akkunov/build-control/actions/runs/49105500327) · [CI main](https://github.com/akkunov/build-control/actions/runs/49137069463).
- DEV-02.1a зависит от DEV-02.1 и добавлен отдельной зависимостью DEV-02.2. Другие рёбра DAG сохранены. Production AT-48 остаётся `NOT_RUN_APP`.

## Поставка и совместимость

Официальный стабильный релиз **Inter 4.1**. Из оригинального архива сопоставлены `web/InterVariable.woff2` и `LICENSE.txt`; оба совпали с файлами тега `v4.1` и опубликованными Git blob. WOFF2 **352 240 байт**, SHA-256 `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3`. Лицензия — **SIL OFL 1.1**, оригинальный notice сохранён и включён в deployable web и статический Storybook. OFL разрешает поставку с программой при сохранении notice и лицензии, самостоятельная продажа шрифта запрещена. WOFF2 поставляется без изменений. [Релиз Inter](https://github.com/rsms/inter/releases/tag/v4.1) · [Сайт семейства](https://rsms.me/inter/) · [Оригинальная лицензия](https://github.com/rsms/inter/blob/v4.1/LICENSE.txt) · [Локальный manifest](../../packages/design-tokens/fonts/manifest.json).

OpenType сообщает family **Inter Variable**, subfamily **Regular**, PostScript **InterVariable**, embedded version **4.001;git-9221beed3**. Ось `wght` 100–900, default 400. Ось `opsz` 14–32, default 14. CSS регистрирует face как `Inter`, как в исходных TEXT, и обслуживает 400/500/600/700 одним URL. Генератор добавляет `font-optical-sizing: none`, поскольку Figma export не содержит opsz. Это фиксирует default 14 и сохраняет исходные Figma IDs, размеры, веса, трекинг, регистр, line height и межабзацные отступы. Полное совпадение с оптическими настройками живой Figma требует отдельной сверки.

Web и Storybook импортируют `@build-control/design-tokens/fonts.css`. Бандлеры читают один файл из workspace, дают ему хешированное имя и не загружают шрифты в процессе сборки. Next подтвердил `max-age=31536000, immutable`; Vite preview подтвердил ETag/HTTP 304. Для Storybook production хостинг может выставить immutable на хешированный WOFF2. `font-display: swap` оставляет текст читаемым до прихода файла. Preload не добавлен. В Chromium с блокировкой внешних URL обе сборки вернули один WOFF2, HTTP 200, 352 240 байт. Локальный прирост передачи при холодном запросе — 352 540 байт с учётом оценки заголовков Chromium Resource Timing.

## Метрики и сравнение с DEV-02.1

Сравнены холодные локальные контексты Chromium Windows в Light, фотофиксированы также обе темы. В DEV-02.1 CDP показал Segoe UI, после загрузки — Inter Variable. CSS-метрики исходных стилей сохранены. В кыргызском примере 390 px заголовок перешёл с двух строк на три. Длина строки Caption изменилась, высота осталась 16 px, горизонтального overflow нет.

| Ширина / язык | Caption, ширина строки до → после, px | Высота документа до → после, px | Сумма стартовых layout shifts с Inter |
|---|---:|---:|---:|
| 390 / RU | 225,83 → 244,27 | 3561 → 3622 | 0,042 |
| 390 / KY | 206,98 → 226,75 | 3561 → 3578 | 0,082 |
| 1440 / RU | 225,83 → 244,27 | 1357 → 1425 | 0,016 |
| 1440 / KY | 206,98 → 226,75 | 1277 → 1261 | 0,012 |

До подключения webfont стартовый сдвиг был 0 в этих прогонах. У Inter холодный WOFF2 в Storybook на loopback занял 4–23 мс. При искусственной задержке 300 мс ресурс пришёл за 319–340 мс, а измеренный стартовый сдвиг в этих примерах не превысил 0,082. Это сравнение демонстрационных страниц, без утверждения production CLS. [Предыдущие снимки DEV-02.1](DEV-02.1.md#скриншоты-storybook).

## Проверки

| Gate | Команда и факты |
|---|---|
| Frozen install и advisory audit | `pnpm install --frozen-lockfile`, `pnpm audit --audit-level high`. Lockfile байтово прежний. Пять известных moderate только в development-цепочке Prisma |
| Лицензия, бинарные метаданные и cmap | `pnpm test:fonts` — 3/3. 188 различных кодовых точек. Включены оба алфавита, Ё/ё, Ө/ө/Ү/ү/Ң/ң, ASCII 32–126, интерфейсные пробелы, математические знаки и пунктуация |
| Font-specific Chromium | `pnpm test:fonts:browser`. CDP подтвердил фактические глифы Inter без системного fallback для RU/KY. Storybook проверен на 400/500/600/700, web на используемых 400/700. Проверены MIME, хеш ответа, локальный origin, HTTP-кеш и байты OFL в сборках |
| Design Foundation, i18n, unit, tokens | `pnpm test:design`, `pnpm test`. Проверяется 34 TEXT, 122 SVG, 239 переменных, 7 коллекций, 170 CSS-свойств, 69 пар, 138 алиасов и 224 SHA-256 HANDOFF. Figma и оригинальные файлы токенов не изменились |
| Матрица Chromium | `pnpm test:design:browser`, `pnpm test:i18n:browser`. 20 сочетаний RU/KY × Light/Dark × 320/390/768/1024/1440. Loaded Inter проверен после `document.fonts.ready`. Независимость темы, SSR, гидратация и overflow проверены |
| Остальные обязательные проверки | Foundation CI фиксирует Git LFS, Gitleaks и его регрессию, Prisma generate, формат, lint, типы, web/API и Storybook production build, PostgreSQL integration и HTTP smoke. Итоговые ссылки в PR |

## Новые скриншоты Storybook

| Канва | 390 × 900 | 1440 × 960 |
|---|---|---|
| RU Light | [PNG](assets/DEV-02.1a/ru-light-390.png) | [PNG](assets/DEV-02.1a/ru-light-1440.png) |
| RU Dark | [PNG](assets/DEV-02.1a/ru-dark-390.png) | [PNG](assets/DEV-02.1a/ru-dark-1440.png) |
| KY Light | [PNG](assets/DEV-02.1a/ky-light-390.png) | [PNG](assets/DEV-02.1a/ky-light-1440.png) |
| KY Dark | [PNG](assets/DEV-02.1a/ky-dark-390.png) | [PNG](assets/DEV-02.1a/ky-dark-1440.png) |

Снимки сделаны после загрузки Inter из статической сборки. Visual review исходной Figma остаётся отдельным gate.
