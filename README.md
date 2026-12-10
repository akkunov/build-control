# BUILD CONTROL — DEV-00 v1.1 · Token Optimized Edition передачи Codex

Пакет документации, не готовый репозиторий и не сгенерированное приложение. 42 задачи в DAG, BUS-05 и LIFECYCLE-01 приложены без изменений. Финансы не подключаются. Подготовлен 10.12.2026.

## Как начать (Windows)
1. Создай пустой private GitHub repository `build-control` (без генерации conflicting README) или используй существующий, если он уже создан. Не удаляй существующий код. Клонируй в отдельную папку (например D:\build-control); URL бери из своего GitHub, здесь он не выдуман.
2. Распакуй ZIP. Скопируй **содержимое** папки `BUILD_CONTROL_DEV-00_v1.1` в корень репозитория; если файлы уже есть, сравни их вручную, не перезаписывай без проверки. `AGENTS.md` должен быть непосредственно в корне, `docs/` рядом.
3. Открой весь repo в Codex (локальный workspace) или подключи GitHub и выбери этот repo. Для удалённого Codex предварительно commit/push именно этот пакет в согласованную ветку; не клади пароли в prompt. Ничего не запускай на production.
4. Отправь содержимое `CODEX-START.txt`. Codex должен выполнить только DEV-00.1, используя компактный контекст и полную постановку с F-01–10. Если работа уже началась, сначала сравни актуальные статусы, не перезаписывай реализацию и не сбрасывай реестр. Не начинай весь план одновременно.
5. После PASS и приёмки владельца — DEV-01.1, офлайн-экспорт DS. Следующая версия пакета отдельно; здесь экспортера нет.

## Файлы
- `AGENTS.md` — постоянные правила для агента.
- `docs/DEV-PLAN.md` — мастер-план и gates.
- `docs/architecture/MONOREPO.md` — архитектура, ADR proposals, границы.
- `docs/architecture/STACK.md` — источники версий + registry preflight.
- `docs/tasks/REGISTRY.md`, `registry.json` — реестр и зависимости.
- `docs/tasks/DEV-00.1-CODEX.md` — первая реализация.
- `docs/acceptance/TRACEABILITY.md` — связь 22 OPS/48 AT.
- `docs/specifications/BUS-05.md`, `APPROVALS.md` — неизменённый контракт и решения.
- `docs/acceptance/LIFECYCLE-01.md`, `reference/` — исходная модель и evidence; не production.
- `docs/design/CLEAN-05.1-preliminary.md` — историческая карта, не визуальный PASS.
- `SOURCE-HASHES.json`, `PACKAGE-VALIDATION.json` — проверка исходников, DAG, coverage, упаковки.

Ограничения: версии exact после registry check и тестов на машине разработки; GitHub не изменялся, зависимости не установлены, app/CI ещё не запущены. AUTH provider и hosting не выбраны. Финансовый BUS-02 остаётся в исходных материалах, не переносим в активный код. Файлы Figma не изменялись. Принятие спецификации и модели не заменяет production acceptance.


## Новое в v1.1
- Короткий AGENTS; полный технический стандарт `docs/architecture/ENGINEERING-POLICY.md` (перенесены исходные правила, изменён только порядок чтения). Архив старого AGENTS — для сравнения, не рабочая инструкция.
- `docs/PROJECT-STATE.md`, `docs/CONTEXT-MAP.md`, `docs/TOKEN-POLICY.md`, 42 адресных контекста `docs/tasks/context/`, `docs/reviews/REPORT-TEMPLATE.md`.
- В следующей сессии достаточно указать ID; `python scripts/task-context.py DEV-01.1 --registry` покажет актуальную запись без всего реестра. `CODEX-START.txt` для первой задачи.
- `PACKAGE-VALIDATION.json` — фактическая проверка упаковки, сохранности и контекстов. Экономия измеряется в реальном Codex; здесь только размеры текста. Нормализатор Figma остаётся в DEV-01.2, не реализован.
