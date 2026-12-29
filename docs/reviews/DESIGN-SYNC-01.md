# DESIGN-SYNC-01 — Передача дизайна через GitHub и Figma

28.12.2026 · **IN_REVIEW** · [Продолжить в GitHub](https://github.com/akkunov/build-control/tree/design/director-figma/docs/design) · [Запрос для рабочего компьютера](https://github.com/akkunov/build-control/blob/design/director-figma/docs/design/CODEX-START.txt) · [Последний экран BRG](https://www.figma.com/design/2AYMLYUWltjuA8o3b94FWs/BUILD-CONTROL-BRG?node-id=2012-401169)

Владелец поручил сохранить документацию дизайна, отправить её на GitHub и синхронизировать Figma для работы с другого компьютера. Последняя задача — [«Мои результаты»](BRIGADIER-RESULTS-01.md). Статус приёмки макетов оставлен за владельцем.

## Публикация

- Репозиторий `akkunov/build-control`, ветка `design/director-figma`, предыдущая версия `0ce0aa9feda0f67f03365db3e8f27ecb13150b0d`.
- [feb016ea70bf4d88c172b43d7cfcf650afd88ca9](https://github.com/akkunov/build-control/commit/feb016ea70bf4d88c172b43d7cfcf650afd88ca9) — 56 документов. Оглавление, 24 раздела в трёх кабинетах, дизайн-система и авторизация, девять сквозных сценариев, 20 пар отчётов и карт, JSON-каталог, реестр и точка продолжения.
- [a52e2295df79f2c21936fa8754de8d6e269be8f7](https://github.com/akkunov/build-control/commit/a52e2295df79f2c21936fa8754de8d6e269be8f7) — уточнение проверки пяти идентификаторов Figma и подтверждающий отчёт. Итоговое дерево `759d7e94ac1befe497895e3f580042b8541d23c6`. [Запуск Foundation CI](https://github.com/akkunov/build-control/actions/runs/52214707339) — SUCCESS.
- Для Git по HTTPS не было активного входа на запись. Ветка опубликована через подключённый GitHub с проверкой ожидаемого предка перед каждым обновлением. Удалённые изменения получены обратно через Git. Локальная ветка дизайна и `origin/design/director-figma` указывают на одно дерево и коммит. Временная рабочая копия снята после сверки.
- `main` на GitHub осталась на `812aab0c8c96c9ac1c5cced60bc8b070d5e764e8`. В корне приложения осталась `codex/director-visual-05` с HEAD `9f49bd1fbdf8d19d8b8f1dc1138043dfc3129ade`. В этой рабочей копии дополнены только запись о передаче в PROJECT-STATE, список `design_checkpoints` и этот отчёт. Инженерные задачи, пользовательские изменения и индекс приложения сохранены. Новых PR, слияния и развёртывания нет.

## Версии в Figma

| Файл | Версия в истории Figma | Локальная выгрузка в `.foundation-cache` | SHA-256 |
|---|---|---|---|
| [Общий](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-79) | `2437860624139150694` | `director-dir/main1.fig` | `461a2433debd549bcb2bfc885efac7e1f829f8230ceebf3c4c4a600ca3f49cb8` |
| [DIR](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=208-225924) | `2437573668317632768` | `director-dir/dir1.fig` | `a6d16f3a9eb39a89a4d6611d74565122a5dae9063abd4394567b48f01269a52d` |
| [eng](https://www.figma.com/design/qqWvGa5azPOp51Bj8srb9S/BUILD-CONTROL-eng?node-id=208-259021) | `2437641855153708402` | `foreman-powers/after.fig` | `90ec6d0c6bf3fcfceb0487d03dfd15e5a06cbf5f1626154f84c2deca67d581d6` |
| [BRG](https://www.figma.com/design/2AYMLYUWltjuA8o3b94FWs/BUILD-CONTROL-BRG?node-id=2001-41988) | `2437853622244298208` | `brigadier-results/after.fig` | `810d9ed7cb62cb2b7eb8237682bc56509d24851f243ce0bf1da89db3c054f3a3` |

Figma подтвердила четыре вызова `save_file_version`. В Figma Desktop проверена запись «28.12.2026 · Бригадир · Мои результаты · Для продолжения работы» с указанием ветки и папки. Выбран экран 001 в текущей версии BRG, 1440 × 960. В сводке видны 100 м², 16 дверей и 80 м² на проверке. Изменение прав, публикация библиотек и правки фреймов не выполнялись. В публичный репозиторий не добавлялись локальные .fig, снимки, черновики и архивы проверок. Сравнение каждого удалённого фрейма по пикселям не проводилось. Тариф Starter ограничил повторное чтение через MCP. Для массовой сверки адресов использованы индексы сохранённых выгрузок.

## Проверки и ограничения

Windows, Git 2.56.1.windows.2, Node.js 24.24.0, Gitleaks 8.30.1. Зависимости и lockfile не менялись.

| Проверка | Ожидание | Факт | Команда или подтверждение | Итог |
|---|---|---|---|---|
| Публикация | Ветка обновлена без перезаписи | SHA, предок и дерево совпали. Чистая выборочная копия содержит все 57 изменённых файлов | `git ls-remote origin refs/heads/design/director-figma refs/heads/main`, `git fetch --no-tags`, `git clone --depth 1 --single-branch --branch design/director-figma --sparse --filter=blob:none` | 0 |
| Ссылки | Все ID и адреса разрешаются | 20 463 ссылки, 14 514 разных узлов с общими элементами и ранними экранами. Исправлено 511 адресов. Проверена 521 внутренняя ссылка, включая 14 якорей | `node .foundation-cache/design-check-20261228.cjs`, [каталог](https://github.com/akkunov/build-control/blob/design/director-figma/docs/design/figma.json) | 0 |
| Карты | Две темы и ширины 1440 и 390 | В 24 разделах 14 088 актуальных вариантов, включая обе редакции настроек. DIR — 4 356, eng — 4 608, BRG — 5 124 | Сверены по индексам узлов и картам. Список после повторного скачивания в `.foundation-cache/verified-transfer-20261228.json` | 0 |
| Первое сканирование | Разобраны все находки | [Запуск 52214303562](https://github.com/akkunov/build-control/actions/runs/52214303562/job/161465193401) указал на 5 строк каталога. Каждая содержит только ID из пути URL Figma | Сверены строки 13, 22, 125, 254, 371 файла `docs/design/figma.json` в `feb016e` с адресами и идентификаторами сохранённых файлов | 1 до уточнения |
| Повторное сканирование | Проверяются все новые записи | История после второго коммита — 423 локальных коммита без находок. Контрольная строка обнаружена. Те же пять значений в новом изолированном коммите также обнаружены | `gitleaks git --redact=100 --log-opts=--all --gitleaks-ignore-path=.gitleaksignore`, `bash scripts/test-gitleaks.sh` с тем же сканером. Исключения ограничены точными отпечатками первого коммита | 0, контрольное обнаружение 42 |
| Формат и состав | Вне документации только точные записи сканера | Список задач приложения сохранён, JSON прочитан, рабочие файлы исключены из публикации | `git diff --check 0ce0aa9 a52e229`, `git diff --check` | 0 |
| GitHub Actions | Проверка конечного SHA | 9 из 9 заданий завершились успешно. Пропущены лишь резервные шаги для случая ошибки загрузки артефактов | [Foundation CI №682](https://github.com/akkunov/build-control/actions/runs/52214707339) | SUCCESS |
| Локальные проверки приложения | Вне задачи передачи дизайна | Новых тестов приложения на рабочей ветке локально не запускалось. Результаты CI относятся только к ветке дизайна | Изменений приложения нет | NOT_RUN_APP |

[Отчёт в опубликованной версии](https://github.com/akkunov/build-control/blob/a52e2295df79f2c21936fa8754de8d6e269be8f7/docs/reviews/DESIGN-SYNC-01.md) · [Связи между ролями](https://github.com/akkunov/build-control/blob/design/director-figma/docs/design/FLOWS.md) · [Версии и восстановление](https://github.com/akkunov/build-control/blob/design/director-figma/docs/design/VERSIONS.md)

**Следующий шаг** — на рабочем компьютере войти в Figma с доступом к исходным файлам, открыть «Мои результаты» и вставить стартовый запрос в новый чат вместе с выбранной задачей. Новый раздел, приёмка макетов и переход к следующему пакету не утверждались.
