# DEV-02.4.1 — Overlay Foundation: document-state checkpoint

15.12.2026. Статус **IN_PROGRESS / PARTIAL_IMPLEMENTATION**, не приёмка всего DEV-02.4.1. PR №11 draft. Контракт [DEV-02.4.1](../specifications/DEV-02.4.1.md), approved Preflight [REV-01](DEV-02.4-PREFLIGHT-REV01.md). Baseline branch 0111b51f290ddc77a1d04796050fde4bb710d9f1, main 5eec951fa9ef1ec289df0965b05c267ff7d757dd.

## Native feasibility

Локальный реальный Chromium 144.0.7559.96 (headless, Python Playwright, page.set_content), isolated fixture без React: внешний trigger; outer/inner dialog с кнопками; отдельный body button; высокий документ. showModal и вложенные modal работают; initial focus firstInner; Escape закрывает inner, outer остаётся open, фокус возвращается на innerTrigger; preventDefault cancel оставляет outer открытым; outer.close восстанавливает trigger. Попытка focus на body button вне modal не срабатывает; перенос в descendant host внутри modal позволяет focus. После Tab с последней кнопки document.activeElement.id становится пустым, следующий Tab возвращает firstInner. Native showModal не предотвращает scroll wheel на фоне: scrollY достиг 600. Эти последние три результата — ограничения native, не дефекты реализации. Cross-browser/React/axe ещё NOT_RUN. Native-first сохраняется, но необходимы explicit trap, document scroll lock и descendant host. Не добавлять react-dom peer dependency до фактической потребности и отдельного dependency review.

## Реализовано

- packages/ui/src/overlay/document-state.ts: документный WeakMap stack по symbol, top predicate, защита от дубликатов, idempotent release и удаление по идентификатору независимо от порядка; документный scroll lock с refcount, inline overflow-x/y и padding-right, сохранением приоритета, расчётом gutter и восстановлением после последнего release. Не публичный API.
- scripts/overlay-document-state-browser.mjs: реальный Chromium regression. Доступен через pnpm test:overlay:document-state; добавлен отдельный CI step после существующего Data Display browser gate. Старые проверки не удалены. Source/test blobs совпали с локальными: c11b791d630f32368857b9952194f8db4d5fdf94 / b068376841743a9a95825321bfa2e272dbd858aa.

## Фактические проверки

Локальная среда изолирована от полного repo: Node 22.16.0, TypeScript 5.8.3, playwright-core 1.57.0-beta-1764944708000 (предустановленный локальный драйвер), Chromium 144.0.7559.96. Закреплённые версии проекта Node 24.24.0, pnpm 12.28.0, TS 6.0.3, Playwright 1.65.2 локально недоступны; pnpm отсутствует, прямой git ls-remote не разрешает github.com. Публикация через GitHub connector. Не изменены lockfile и dependencies.

- tsc --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2022 --module ES2022 --lib ES2022,DOM --outDir /tmp/bc-overlay/dist /tmp/bc-overlay/document-state.ts: exit 0.
- Python Playwright equivalent fixture: 13/13 assertions true (firstTop, nestedTop, documentIsolation, duplicateRejected, outOfOrder, cleanup, remount, locked, refcount, restored, relock, wheelBlocked, wheelRestored), exit 0.
- BC_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium node --test scripts/overlay-document-state-browser.mjs: 1/1 test suite PASS, 13 checks; exit 0. ExperimentalWarning stripTypeScriptTypes on Node 22. No skips. Published test blob matches executed file.

## Open gates

Full repo lint/typecheck/test/build/format, frozen install, existing Controls/Data Display regression and Foundation CI on final head: not locally run. Actual classic scrollbar layout compensation, touch scroll, viewport resize and other browser behavior not yet verified; style ownership during concurrent external inline changes requires lifecycle contract. Native feasibility fixture is diagnostic, not full acceptance; no 20-combination matrix. Controlled lifecycle, focus trap/restore/fallback, dismissal, host, React SSR/hydration, Scrim/Backdrop and StrictMode integration NOT_STARTED in this checkpoint. AT-48 NOT_RUN_APP, manual screen reader NOT_RUN. Raw PNG archives not yet in repo. No changes to Figma or financial scope; no merge.

Следующая операция в рамках той же DEV-02.4.1: verify CI, implement and test native modal lifecycle and focus/dismissal integration, then host and Backdrop, without advancing to DEV-02.4.2 before foundation gate.

## Checkpoint 02 — Native Modal Lifecycle / Focus / Dismissal

15.12.2026. Статус **IN_PROGRESS / PARTIAL_IMPLEMENTATION**. Владелец разрешил продолжение DEV-02.4.1; переход к DEV-02.4.2 и merge не разрешены.

### CI предыдущего checkpoint

Foundation CI push #117 / PR #118 на bdf7932 завершились failure на Check formatting: scripts/overlay-document-state-browser.mjs, Prettier exit 1. Остальные последующие gates в этих запусках не выполнялись. Исправлено на c2fa4601bf95c37ce48f6abd17e9364033211563: выражения упрощены без удаления утверждений. Foundation CI push #119 (49499474718) / PR #120 (49499482847) success. Это CI только предыдущего среза, не доказательство нового lifecycle.

### Изменения и решения

- packages/ui/src/overlay/focus.ts: initial focus, доступность HTMLElement в текущем Document, пропуск hidden/inert/disabled, исключение внутренних дочерних dialog из Tab-кандидатов, порядок tabindex и групп radio, циклический Tab/Shift+Tab, fallback на нативный dialog и восстановление через tryFocus.
- packages/ui/src/overlay/modal-lifecycle.ts: внутренний createModalLifecycle, единственный controller на dialog; controlled setOpen, onOpenChange(false, reason), requestClose и idempotent dispose. Escape предотвращает native default, повтор клавиши не дублирует запрос; нижний слой не реагирует; native cancel и method=dialog требуют решения потребителя. Outside требует совпадающего pointerdown/up на backdrop с проверкой геометрии и последующего click; по умолчанию outside закрытие выключено. Unexpected native close освобождает ресурсы, уведомляет programmatic. Прямое изменение open/show/close потребителем не является поддерживаемым controlled API.
- Диагностикой выявлено: при закрытии родительского native dialog до вложенного inner.open=true, innerRects=0, scroll lock сохранялся. Добавлена очистка зарегистрированных DOM-потомков в обратном порядке; уведомление programmatic после очистки при controlled close, без уведомлений при dispose. Закрытый/закрывающийся предок запрещает открытие потомка. При дальнейшем React integration требуется синхронизация состояния потомков с закрытием предка; пока проверены DOM-descendant modal, не произвольные sibling portal.
- scripts/overlay-modal-browser.mjs: пять тестов в реальном Chromium, изолированная HTML fixture и data-URL загрузка фактических модулей без сети. Package command pnpm test:overlay:modal; отдельный Foundation CI step. Existing document-state test и все предыдущие gates сохранены.
- В публичный index.ts новые API не экспортированы. Ни Figma, ни generated tokens, ни зависимости/lockfile не изменены.

### Локальная проверка

- tsc --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2023 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --noEmit packages/ui/src/overlay/*.ts: exit 0 в локальном изолированном каталоге.
- BC_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium node --test scripts/overlay-document-state-browser.mjs scripts/overlay-modal-browser.mjs: 6 tests PASS, 0 fail, 0 skipped, exit 0. Chromium 144.0.7559.96, Node 22.16.0 / TS 5.8.3 / локальный драйвер Playwright; версии проекта проверяет CI. Проверены 5 новых сценариев плюс прежний Document State: controlled close (включая отказ потребителя, form dismissal и repeat Escape), focus cycle/radio/disabled/hidden/inert, nested modal/fallback/cleanup, outside drag/click-through, native cancel/unexpected close и закрытие предка/размонтирование. Отключение cycleTab в локальной мутации дало ожидаемое падение проверки; мутация не опубликована.
- Сверка Git blob локальных и опубликованных файлов: focus.ts bf8c82aa81adcb5b71dcfdc816dec647318b7076; modal-lifecycle.ts 46337a8038e62997b7f3c96952e9e52477a493fa; overlay-modal-browser.mjs d94306bba1ccac2c2d6b35d9729cbbb5622ed9fd. Коммиты 3deb8ea, 310873c, 4f10def; test command 8abc474, CI step 1b02f6a.
- Форматирование Prettier проекта и full-repo gates на новом HEAD локально NOT_RUN: закреплённые версии недоступны, npm registry DNS недоступен. Foundation CI #127/#128 на 1b02f6a на момент опроса in_progress. Финальный SHA требуется проверять отдельно.

### Оставшиеся gates

Только внутренний DOM runtime, не React component acceptance. Host/Portal и взаимодействие native top layer с nonmodal дочерними overlay, React controlled state/StrictMode/SSR/hydration, Scrim/Backdrop и его pixel alpha, responsive geometry, touch-scroll и classic scrollbar compensation, axe и матрица 20 сочетаний — NOT_RUN. Focus traversal ограничен текущими HTML controls в light DOM; Shadow DOM, iframe, сложные composite widgets и взаимодействие с nonmodal overlay не заявлены покрытыми. Доступность всех будущих компонентов проверять на реальных историях. Не считать manual screen reader или production AT-48 принятыми. Финансы исключены, raw Figma PNG пока вне repo, merge не выполнен.

Следующий срез в DEV-02.4.1 после проверки CI: React lifecycle integration + descendant host + Backdrop/Scrim и полный набор acceptance. Не переходить к DEV-02.4.2 до foundation gate.
