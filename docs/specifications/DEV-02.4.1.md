# DEV-02.4.1 — Overlay Foundation

Дата: 15.12.2026. Предыдущий этап DEV-02.3 ACCEPTED. Владелец утвердил DEV-02.4.0 Source Preflight с ограничениями и решения по Backdrop/Scrim и вложенному Menu Item. Scope DEV-02.4: 196 NEW, 16 Error State REGRESSION, 16 REUSE (8 Loading, 8 Empty State), 4 EXCLUDED_FINANCE, 236 DEFERRED. Первичный исторический map не перезаписывать.

## Границы DEV-02.4.1

Только инфраструктура Overlay: lifecycle, stack, portal/host, focus management, scroll lock, dismissal, Backdrop. UI Dialog/Alert Dialog/Drawer/Bottom Sheet и Popover используют эту инфраструктуру в следующих срезах; не считать их готовыми в DEV-02.4.1. Toast, Skeleton, прочие Feedback — позже. Не вводить финансовые сценарии, внешние зависимости, доменные API или изменения Figma. Пакет packages/ui остаётся независимым от app/features/API; RU/KY строки от потребителя. SSR и hydration без доступа к document при render.

## Предлагаемая реализация: native dialog feasibility spike

Сначала реальный браузерный spike native HTMLDialogElement.showModal/close с контролируемым open, nested modal, focus restore, cancel, top layer, backdrop, scroll lock и portalled немодальным дочерним overlay. Выбрать native-first только после тестов; не смешивать top layer с обычным body portal для содержимого внутри модального окна. Если native не покрывает сценарий, документировать альтернативу и её a11y/SSR последствия до реализации. React DOM portal требует прямой peer dependency при использовании createPortal; не полагаться на транзитивную зависимость. Любое изменение dependency declaration/lockfile проходит отдельный review. На этом checkpoint новых зависимостей нет.

## Инварианты инфраструктуры

- Управляемый open: единственный источник истины у потребителя. Запрос закрытия — onOpenChange(false, reason); причины escape, outside, close-button, programmatic (названия API предварительные). Закрытие через отменяемый cancel не меняет состояние самовольно; повторный запрос не дублирует действие. Не применять внешнее бизнес-действие из lifecycle.
- Stack scoped к Document: регистрация/удаление по стабильному ID, без дублей в StrictMode. Только верхний слой реагирует на Escape/outside. Вложенный слой восстанавливает фокус на его триггер внутри родительского слоя; родительский — на исходный trigger. При отсутствии/недоступности триггера использовать явно заданный доступный fallback, не фокусировать detached/hidden/inert DOM.
- Modal: доступное имя через aria-labelledby либо aria-label; description по необходимости; role dialog/alertdialog согласно семантике. Фокус при открытии — указанный initialFocus, подходящий focusable, иначе контейнер tabindex=-1. Tab/Shift+Tab не покидают topmost modal; background inert. Не ставить aria-hidden на предка активного диалога. Nonmodal popover не создаёт trap и не блокирует скролл. Escape должен закрывать только верхний dismissible слой; недоступный для dismiss верхний слой не пропускает Escape к нижнему.
- Outside dismissal: политика зависит от вида окна; destructive/alert dialog по умолчанию не закрывается кликом вне. Pointerdown/up должны относиться к одному допустимому outside-target, drag из панели наружу не закрывает. Клавиатурные действия и внутренний клик не запускают outside callback.
- Scroll lock: документный счётчик открытых modal; сохранять исходные inline styles, компенсировать scrollbar без layout shift; unlock только после последней modal. Cleanup при unmount, route change и StrictMode. Проверить мобильную прокрутку внутри панели и отсутствие утечки блокировки. Не фиксировать viewport высотой из Figma.
- Host/Portal: browser-only lifecycle, SSR безопасен, нет случайного hydration mismatch; theme/dir/lang наследуются от корректного host. Native top layer и вложенные popover требуют отдельного теста. Не вводить произвольные z-index для преодоления top layer.
- Backdrop: Dimmed цвет verified primitive --bc-primitive-0f1724 с opacity заливки 0.56 в Light/Dark по решению владельца; не применять opacity к panel/children. Transparent не рисует заливку, но не отменяет modal input blocking. Использовать локальную семантическую CSS custom property Overlay/Scrim, не править Figma и generated tokens; отдельный глобальный токен только через контракт генератора при необходимости. Отклонение Dark 1→0.56 задокументировано, runtime screenshot ещё NOT_RUN.
- Геометрия: покрытие viewport, responsive, safe area, max-height/overflow внутри панели, reduced-motion, без horizontal overflow. Не копировать ошибочные денежные demo-строки из Figma в Storybook.

## Gate DEV-02.4.1

Реальные тесты (не только mock): single/nested modal, upper-layer Escape, blocked dismissal, initial and restored focus, fallback after trigger removed, Tab/Shift+Tab, pointer drag/outside, document scroll lock refcount and cleanup, portal/top-layer composition, controlled open, StrictMode, SSR/hydration, transparent and dimmed pixel alpha, theme inheritance, reduced motion. Browser matrix RU/KY × Light/Dark × 320/390/768/1024/1440 (20 combinations). Проверить axe и отсутствие overflow. Manual screen reader остаётся NOT_RUN до реальной проверки; production AT-48 NOT_RUN_APP. Дальнейшие family-specific visual comparisons отдельными этапами.

Общие gates: pnpm lint, typecheck, test, build, format:check, frozen install, existing Controls/Data Display regression, Foundation CI push/PR на точном SHA. Не утверждать PASS без запуска. Предыдущие evidence сохраняются. Merge/deploy не разрешены.

## Состояние

Архитектурный контракт подготовлен; native feasibility spike completed with limitations. Document stack и scroll lock реализованы, предыдущий CI #119/#120 success. Внутренний native modal lifecycle, focus cycle/restore/fallback, dismissal и очистка DOM-потомков реализованы, isolated Chromium regression 6/6 PASS; полный CI нового checkpoint ещё не подтверждён. React lifecycle integration, descendant host и Backdrop реализованы; native CSS pixel test 10/10 PASS, React SSR/StrictMode и full matrix gate ожидают CI. Предыдущие DOM CI #141/#142 PASS. [Checkpoint](../reviews/DEV-02.4.1.md). Предложенные имена API, native-first и пять viewport — технические решения для проверки, не утверждение готовности. Source Preflight: отдельный отчёт REV-01; raw архивы пока не опубликованы в GitHub. 
