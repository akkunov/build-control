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
