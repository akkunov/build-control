# DEV-01.2c — отчёт о проверке

- Статус задачи **ACCEPTED**. Владелец утвердил реализованный архитектурный объём 13.12.2026. Push CI и PR CI прошли на проверенном HEAD `dbfece2be7372158fbd07850b66620f9c5875be2`. PR №4 переведён в Ready for Review и слит merge-коммитом `c5567062b56ca2ee21f74713db22276f3a49c454` с сохранением родителей. [Push run](https://github.com/akkunov/build-control/actions/runs/49099570186), [PR run](https://github.com/akkunov/build-control/actions/runs/49099574880), [PR №4](https://github.com/akkunov/build-control/pull/4), [CI интеграционной ветки](https://github.com/akkunov/build-control/actions/runs/49100470678).
- Ветка `feat/dev-01-2c-security-ci` создана в чистом клоне от `5af0977b94140efbcb4a746b366e0cffbb416317`, merge PR №3. В исходном рабочем каталоге HEAD `809eed3`, ветка `feat/dev-01-2b-internationalization`, remote `origin` указывает на `akkunov/build-control`.
- Зависимость — реализованный [DEV-01.2b](DEV-01.2b.md), [PR №3](https://github.com/akkunov/build-control/pull/3). OPS и AT приложения вне области задачи.
- Пути изменений — `.gitleaksignore`, `.github/workflows/ci.yml`, `scripts/test-gitleaks.sh`, настоящий отчёт, `docs/specifications/DEV-01.2c.md`, `docs/PROJECT-STATE.md`, `docs/tasks/registry.json`.

## Причина сбоя

[Исходный job](https://github.com/akkunov/build-control/actions/runs/48848256883/job/150206437774) завершил десятикоммитное сканирование Gitleaks 8.30.1 с кодом 1. Чистый клон с GitHub и явное сканирование проверенного SHA дали один и тот же набор из 2485 полных исторических отпечатков. Все относятся к `generic-api-key` в `77ffdc93b34a7ba0b33dcd0f0dc952fa732b750b`. Подтверждено **2485 ложноположительных срабатываний и 0 секретов среди срабатываний**. 2485 уникальных отпечатков соответствуют 2474 различным значениям, 11 групп повторяются по два раза.

| Путь в `design/figma` | Число | Источник значения |
| --- | ---: | --- |
| `raw/auth/components.json` | 1741 | Поле `key` экспорта компонентов Figma |
| `raw/auth/component-sets.json` | 204 | Поле `key` экспорта наборов компонентов |
| `raw/auth/variables.json` | 225 | Поле `key` переменных |
| `raw/director/variables.json` | 229 | Поле `key` переменных |
| `raw/auth/styles.json` | 17 | Поле `key` стилей |
| `raw/director/styles.json` | 49 | Поле `key` стилей |
| `raw/auth/collections.json` | 7 | Поле `key` коллекций переменных |
| `raw/director/collections.json` | 6 | Поле `key` коллекций переменных |
| `SHA256SUMS.json` | 7 | SHA-256 файлов HANDOFF, все семь пересчитаны из исторических Git blob |

Для каждого совпадения сопоставлены диапазон сканера, строка и поле исходного структурного JSON. В Figma-экспорте совпадения охватывают 40 шестнадцатеричных символов поля `key` структурных сущностей. Figma описывает `key` как идентификатор модели компонента. Для манифеста проверено равенство каждого совпавшего хеша и SHA-256 содержимого файла, указанного в свойстве JSON. [Figma Component types](https://developers.figma.com/docs/rest-api/component-types/).

Исключения заданы только как `commit:path:rule:line` для этих 2485 совпадений. Тест создаёт новый Git-коммит с синтетическим `key` по ранее отмеченному пути и проверяет специальный код обнаружения и правило. Полный локальный классифицированный отчёт `.foundation-cache/dev-01-2c-classified.json` содержит поля правила, пути, коммита, отпечатка, строки, типа и группы повтора. Значения не записаны в классифицированный отчёт.

В исходном рабочем каталоге `--all` охватывает ещё локальную линию DEV-01.2 до публикации LFS. Получено 10 955 отпечатков, включая 8470 дополнительных из `962c64a`: повтор импорта (2485) и дерево AUTH (5985). Сопоставление полей и точных значений показало, что в дереве повторяются ключи из структурных файлов того же пакета. Хеш восстановленного LFS-объекта дерева подтверждает его тождественность историческому блобу. Локальная линия не входит в чистый клон с GitHub, поэтому дополнительные отпечатки не включены в исключения. Отдельный локальный отчёт — `.foundation-cache/dev-01-2c-all-classified.json`.

При консолидации восстановленный `design/figma/raw/auth/nodes.json` отдельно проверен командой `gitleaks dir --redact=100 --report-format=json --report-path=<local-report> design/figma/raw/auth/nodes.json` (8.30.1). Сканер прочитал 112,61 МБ и вернул 1 с 5979 срабатываниями. Каждое совпало по правилу и строке с ранее проверенным идентификатором в байтово идентичном историческом Git blob. Прямое сканирование файла дало на шесть совпадений меньше сканирования Git patch; все его совпадения входят в уже классифицированный набор. Подтверждённых секретов среди результатов отдельного сканирования — 0. Локальный отчёт без значений — `.foundation-cache/dev-01-2c-lfs-classified.json`. Исключения Gitleaks не расширялись.

## Dependency security

`pnpm audit --json` и `pnpm audit --dev --json` вернули пять moderate, `pnpm audit --prod --json` — 0. Все пять проходят через `prisma → @prisma/dev`. Полный аудит также показывает peer-цепочку от `@prisma/client`; она помечена development. В production-графе аудит не обнаружил эти пакеты как уязвимые цепочки.

| Advisory | Версия | Применимость к development |
| --- | --- | --- |
| [GHSA-92pp-h63x-v22m](https://github.com/advisories/GHSA-92pp-h63x-v22m) | `@hono/node-server@1.19.11` | Обход middleware у HTTP-сервера при использовании `serveStatic`. |
| [GHSA-frvp-7c67-39w9](https://github.com/advisories/GHSA-frvp-7c67-39w9) | `@hono/node-server@1.19.11` | Чтение за пределами каталога при раздаче файлов на Windows. |
| [GHSA-rmxm-3fg6-px4f](https://github.com/advisories/GHSA-rmxm-3fg6-px4f) | `@hono/node-server@1.19.11` | Обход middleware при повторном декодировании пути статического файла. |
| [GHSA-jpvv-r467-5p4w](https://github.com/advisories/GHSA-jpvv-r467-5p4w) | `@hono/node-server@1.19.11` | Обход ограничений пути за reverse proxy. |
| [GHSA-5qjj-4xww-7phc](https://github.com/advisories/GHSA-5qjj-4xww-7phc) | `valibot@1.2.0` | Исключение при обработке недоверенных ключей через `record` и `flatten`. |

CI вызывает Prisma generate и миграции на отдельном PostgreSQL. Признаков запуска `prisma dev` в workflow нет. Экспозиция development HTTP-сервера или обработка недоверенного ввода через указанные API остаются условиями применимости. Lockfile сохранён. При обновлении Prisma следует повторить аудит и проверить совместимость генератора, миграций и runtime-клиента.

## Ветки

`git ls-remote --symref origin HEAD 'refs/heads/*'` подтвердил default `feat/dev-00-1-foundation` на `5af0977` и `main` на `2f4e1bb`. Расхождение `origin/main...origin/HEAD` равно `0 8`; `main` предок default. PR №2 и №3 видны как merge-коммиты актуальной линии. Branch API вернул `protected=false` для обеих веток. Запрос эффективных правил вернул HTTP 403, поэтому их полный состав требует доступа владельца.

До консолидации повторная проверка Branch Protection и Rulesets API вернула HTTP 403 с требованием GitHub Pro для приватного репозитория. После включения подходящего тарифа владелец может в Settings → Branches → Add branch protection rule для точного шаблона `main` включить обязательный PR и обязательную проверку `foundation` приложения GitHub Actions (workflow Foundation CI). Для строгой проверки требуется актуальная база PR. Отключённые разрешения force push и удаления ветки сохраняют историю. [Инструкция GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule).

1. После одобрения исправления и отдельного разрешения на консолидацию сверить refs, защиту и правила обеих веток. Зафиксировать текущие SHA и нужные approvals/status checks.
2. Провести DEV-01.2c через один PR в текущую интеграционную ветку и проверить CI итогового SHA. Перенести интеграционный tip в `main` через проверяемый PR с сохранением истории. Повторно подтвердить ancestry и отсутствие неожиданной разницы.
3. После зелёного CI на `main` и разрешения владельца настроить требуемые проверки на `main`, затем сменить default. Обновить базу активных PR. Старую ветку сохранить до проверки ссылок, CI и локальных клонов. Удаление требует отдельного разрешения.

## Проверки

Все этапы ниже подтверждены на Ubuntu 24.04 в [журнале Foundation CI](https://github.com/akkunov/build-control/actions/runs/49099239497/job/151033306957). Дополнительно целостность LFS, все 224 SHA-256, frozen install, аудит и оба сценария Gitleaks проверены локально в чистом клоне. Git подтвердил идентичность манифеста HANDOFF между `77ffdc9` и `5af0977`, а восстановленный файл AUTH совпал с историческим Git blob из `962c64a`. `git diff --check` прошёл.

| Gate | Среда и команда | Результат |
| --- | --- | --- |
| Git LFS checkout | Чистый клон с GitHub, checkout с отключёнными локальными hook, `git lfs fsck` | PASS, LFS-объект восстановлен |
| 224 SHA-256 HANDOFF | `node packages/design-tokens/generate.mjs --check` в чистом клоне | PASS |
| Frozen lockfile | Node 24.24.0, pnpm 12.28.0, `pnpm install --frozen-lockfile` | PASS |
| Dependency audit | `pnpm audit --audit-level high` | PASS, пять moderate |
| Gitleaks | Полная история GitHub, Gitleaks 8.30.1 и `.gitleaksignore` | PASS, 0 оставшихся совпадений |
| Тест обнаружения | `bash scripts/test-gitleaks.sh <scanner>` | PASS, один синтетический отпечаток |
| Prisma generate | `pnpm db:generate` | PASS, Prisma Client 7.8.0 |
| Format check | `pnpm format:check` | PASS |
| Lint | `pnpm lint` | PASS |
| Typecheck | `pnpm typecheck` | PASS |
| Unit и проверка источников | `pnpm test` | PASS, API 2/2, Figma exporter 4/4 |
| Design Tokens | `pnpm test:tokens` в составе `pnpm test` | PASS, 4/4 и сверка генерации |
| Internationalization | `pnpm test:i18n` в составе `pnpm test` | PASS, 5/5 |
| Production build | `pnpm build` | PASS, 2/2 задач сборки |
| PostgreSQL Integration | `pnpm test:integration` | PASS, миграции, rollback и runtime grants |
| HTTP smoke | `pnpm test:smoke` | PASS |
| Playwright Chromium RU/KY | `pnpm test:i18n:browser` | PASS, восемь сочетаний viewport и темы, сохранение выбора после перезапуска |
