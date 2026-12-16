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

## Checkpoint 03 — React surface / descendant host / Scrim

15.12.2026. **IN_PROGRESS / IMPLEMENTED_PENDING_CI**. Предыдущий native DOM checkpoint: Foundation CI #137/#138 на 70290bc остановились на форматировании modal-lifecycle.ts. Диагностический CI diff edfbe38 сохранил fail-closed format gate; точное изменение union type на bd57d47. Foundation CI push #141 (49501899083) и PR #142 (49501909731) на bd57d4700520e513ffc6039e5a43d08d08086932 success. Полная предыдущая регрессия на этом SHA подтверждена.

### Реализация нового среза

- packages/ui/src/overlay/overlay-foundation.tsx: внутренний OverlaySurface, React client boundary, controlled open, committed options через layout effects и refs, dispose, accessible name union (label/labelledBy), optional description, role dialog/alertdialog. ParentReady context ожидает вход родителя в native top layer перед открытием вложенного dialog. SSR/первый hydration render не передают native open; lifecycle открывает через showModal. Не добавлять этот срез в публичный index до gate.
- Descendant host — отдельный DOM-контейнер внутри native dialog, отдельный от scrollable panel; hostContent slot рендерит descendants без body portal или createPortal. Позиционирование/коллизии будущего Popover отдельно; настоящий произвольный Portal API не реализован. Без react-dom dependency в UI. Фиксированный native surface, ограничение по viewport и scrollable panel.
- overlay-foundation.module.css: локальная semantic CSS custom property --bc-overlay-scrim, color-mix(in srgb, var(--bc-primitive-0f1724) 56%, transparent), одинаковая альфа Light/Dark; transparent без заливки. Используется approved primitive, не --bc-surface-canvas. Native backdrop каждого modal может накладываться при нескольких модальных слоях. Это новая техническая деталь, визуальная приёмка nested композиции отдельно. Generated tokens и Figma без изменений.
- apps/storybook/src/overlay-foundation.fixture.tsx: test-only localized fixture (прямой относительный импорт внутреннего UI файла только для теста, не production consumer), словари RU/KY, nested modal, controlled refusal/acceptance, host, unmount, initial open.
- scripts/overlay-react-browser.mjs: SSR Vite fixture + hydrateRoot with root StrictMode, 20 RU/KY × Light/Dark × 320/390/768/1024/1440 combinations, pixel probe contrasting white, computed alpha, viewport bounds, keyboard, host, focus restoration, axe and cleanup; отдельный initial nested SSR/unmount test. Добавлены pnpm test:overlay:react и CI step. Это тесты, ожидающие реального запуска, не результат.
- CI formatting diagnostics расширены на новые CSS/TSX/fixture. PR #153 на bcb65c5 failure на formatting (overlay-foundation.tsx, overlay-react-browser.mjs); точный diff применён в 2bb2c2b и f431db8. CI #155/#156 на f431db8 на момент опроса in_progress; итоговый documentation HEAD проверять отдельно.

### Локальные доказательства

- Повторный strict tsc для текущих трёх DOM .ts modules: exit 0. BC_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium node --test scripts/overlay-document-state-browser.mjs scripts/overlay-modal-browser.mjs: 6/6 tests, 0 fail, 0 skipped. Blob modal-lifecycle.ts совпал с GitHub 710bd5956671f768250a630a1883e7933f796e14.
- Chromium 144.0.7559.96, isolated Python Playwright fixture: 10/10 theme/viewport scenarios (2 themes × 5 widths). CSS blob aa915ddde68049a161ac91091cc9c87b78ef4cee совпадает с GitHub. Реальный screenshot pixel (контрастный белый probe) соответствует 56% compositing с #0F1724 в обеих темах, Transparent возвращает baseline. Проверены ширина, отсутствие horizontal document overflow, вертикальный скролл длинной панели, focusable host descendant. Локальная fixture использует исходные значения нужных токенов, не полный generated CSS и не React. Не считать это 20/20 React visual gate.
- Закреплённые React/React DOM/Playwright/TS/pnpm версии в локальном контейнере недоступны. React integration test, SSR/hydration, StrictMode, axe и full new CI пока NOT_VERIFIED. Проверки старого SHA не переносятся на новый. Touch scrolling, classic scrollbar compensation, nested scrim compositing, cross-browser и production AT-48/manual screen reader остаются открытыми. Финансы, новые зависимости, lockfile и Figma не менялись. Raw PNG остаются вне GitHub. PR №11 draft, merge не выполнен.

## Checkpoint 04 — Foundation acceptance hotfix and additional browser regressions

15.12.2026. **IN_PROGRESS / PENDING_FINAL_CI**. Foundation CI #155/#156 and #161/#162 failed at React gate. Push #155 logs report all 20 localized viewport/theme combinations PASS; Node totals 21 pass / 1 fail (including parent suite), failing test initial nested SSR/ancestor close, expected trigger but active element test ID null. #161/#162 on 17b49b0 likewise failed at React gate. Previous format/lint/typecheck and DOM tests passed before React gate. No tests removed or assertions weakened.

### Focus restore correction

Ordinary body/html without explicit tabindex may be document.activeElement even without a meaningful restore target. tryFocus incorrectly returned true and could bypass fallback. Local direct regression failed true !== false on old implementation. Added guard rejecting ambient body/html absent tabindex; explicit tabindex remains allowed. Existing React assertion unchanged. Focus blob 719db3fcd6f5119789c2f4b1b105ac4533f74661, commit d35459a. Added regression for initial no-trigger nested close in 02f795d. Original full React suite requires rerun.

### Additional actual browser evidence

- Isolated strict tsc --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2023 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --noEmit packages/ui/src/overlay/*.ts: exit 0.
- BC_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium node --test scripts/overlay-document-state-browser.mjs scripts/overlay-modal-browser.mjs: 8/8 PASS, no skips, exit 0, Chromium 144.0.7559.96 / Node 22.16.0. Includes new no-trigger fallback and nested scrim/touch tests. Browser test blob 02e5bd65446da11cef677405103f30febcee9fe9 (f5f757f) matches local executed file. Native fixture uses actual CSS and minimal verified token values, not full React.
- Nested scrim observed screenshot RGB on white probe: baseline (255,255,255), single (120,125,132), double (60,68,78), identical Light/Dark. Two Dimmed layers composite to 1 - (1 - 0.56)^2 = 0.8064, while inner Transparent leaves parent Dimmed unchanged. This is the native composition behavior, not a change to the approved 56% per-layer value; document for owner acceptance. After both close baseline returns.
- Native mobile touch emulation with CDP Input.dispatchTouchEvent: internal panel scrollTop 371 px, document scrollY 0 while modal open, backdrop swipe no dismissal or scroll, after close document scrollY 387 px (diagnostic run); regression asserts directional/nonzero outcomes rather than exact scroll distance. Physical mobile Safari/other browser not tested.
- Real classic scrollbar in headed Chromium via Xvfb: gutter 15 → 0 → 15 px; padding-right 7 → 22 → 7 px; content width 986 → 986 → 986 px. BC_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium xvfb-run -a node --test scripts/overlay-scroll-gutter-browser.mjs: 1/1 PASS, exit 0, no skip; published exact blob 43e2f9fadd250d6757f5aa03ab86e14d3a93889b (1ba60d9). New pnpm test:overlay:scroll-gutter, CI step xvfb-run -a pnpm test:overlay:scroll-gutter (189cd91). Real gutter >0 required, fail closed.

### Gates

The 20/20 React matrix was green on the failing historical SHA, not transferred as final acceptance. New CI #164/#165 on 02f795d observed in progress at documentation time; newer head contains additional regression gates. Verify exact final SHA push and PR before acceptance. Local React/locked dependency versions still unavailable. No Figma/generated-token/lockfile/dependency changes; no public API expansion, no financial effects, no merge. Manual screen reader and production AT-48 remain NOT_RUN, physical touch device and cross-browser behavior not covered; raw PNG archives not yet in GitHub. Native descendant host is not a universal Portal API. DEV-02.4.2 remains blocked until Foundation gate and owner acceptance.

## Final acceptance

15.12.2026. **ACCEPTED — automated Chromium foundation scope**. Owner agreed to proceed to DEV-02.4.2. Exact tested SHA 65d6c4b6f99639a57b80b0bbe483e2200b0f327d: [push #178](https://github.com/akkunov/build-control/actions/runs/49504835858), [PR #179](https://github.com/akkunov/build-control/actions/runs/49504848769), both completed success, 33 steps each. Log totals for each: document state 1/1, modal lifecycle 7/7 (including nested scrim/touch), headed gutter 1/1, React 22/22 (20 matrix children, parent and initial nested SSR test), 31/31, 0 failures/skips. Existing full-project gates passed. All previous failed and successful evidence retained. Five moderate dependency advisories reported, high-level audit gate passed; separate review before production. Manual screen reader, Safari/other browsers, physical touch devices, production AT-48 NOT_RUN. Native descendant slot is not universal portal. Family-specific PNG fidelity pending; Figma source, scope and lockfile unchanged. No merge authorization; PR #11 remains draft. DEV-02.4.2 may start.
