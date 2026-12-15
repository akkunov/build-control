# DEV-02.3c — Visual QA RECOVERY-02

IN_REVIEW, решение по Visual Acceptance только у владельца. HEAD 8f374d5ca52559f59cff80f9d0d3aafcadadc61f, feat/dev-02-3-data-display. DD-01 DEFERRED_BY_OWNER, AT-48 NOT_RUN_APP, manual screen reader NOT_RUN, финансы PAUSED.

[RU](assets/DEV-02.3-visual/recovery-02/measurements.json) · [KY](assets/DEV-02.3-visual/recovery-02/ky/measurements.json) · [Эталоны](assets/DEV-02.3-visual/recovery-02/crops/) · [Матрица](assets/DEV-02.3-visual/recovery-02/control/matrix.json). Пути PNG внутри JSON относительно файла. 196 уникальных ACTIVE, 392 снимка. Исключены 48 финансовых и 40 отложенных. 16 PNG, 17 сумм и 224 HANDOFF подтверждены ранее. File Key отсутствует. История 0/196, 22 MISSING_REFERENCE карты и прежний FAIL форматирования сохранены. Сейчас нет пропущенных ACTIVE PNG. Разные тексты AUTH и DOM — BLOCKED_CONTENT, не PASS. Сравнение RGBA в пересечении от верхнего левого угла без масштабирования, размеры CSS. RU 196 BLOCKED_CONTENT; KY 192 BLOCKED_CONTENT, 4 DIFF; EXACT 0. Размеры совпадают RU 36, KY 26.

## Семейства: ACTIVE; пример KY Expected → Actual (Δ ширины, высоты), px

- A 52: Work Badge 20, 8:11538 118×24 → 124.89×24 (+6.89,0); Progress 20, 8:11794 240×28 → 240×28 (0,0); Pagination 12, 8:12936 131×40 → 652×60 (+521,+20).
- B 48: Table Cell 16, 8:12116 240×28 → 885.77×64 (+645.77,+36); Table Row 24, 8:12244 920×64 → 1350×64 (+430,0); Mobile Record 8, 8:12714 384×127 → 337×229 (−47,+102).
- C 44: KPI 12, 8:13156 281×134 → 337×219 (+56,+85); Project 12, 8:13342 384×195 → 337×219 (−47,+24); Brigade 8, 8:14096 384×151 → 337×219 (−47,+68); Material 12, 8:14204 384×171 → 337×195 (−47,+24).

## Причины и решения

Четыре DIFF — KY Progress 0%, 8:11794/11823/11860/11889. Desktop 4820/6720 пикселей различны в каждой теме, mobile 6020/8400. Основное отличие — фон под прозрачным Progress в Card: Light #F5F7FA → #FFFFFF, Dark #0F1724 → #17212E (точка 0,18). Остаток требует проверки. У остальных 16 Progress в AUTH подпись 0% независимо от состояния; 8:11799 в UI 25%. Pagination Middle в AUTH 1/12 против 6/12 плюс выбор размера страницы. Badge Approved 8:11562 «Баштала элек» против «Кабыл алынды». Таблицы с длинным текстом и карточки в сетке растягиваются; состав колонок и данные отличаются. Не переносить ошибки подписей и финансовые данные в UI. Согласовать идентичные данные, контейнеры и фон, обновить эталоны и повторить сравнение.

## Gate и приёмка

Node 24.24.0, pnpm 12.28.0. Все exit 0: pnpm format:check, lint, typecheck, test:data-display (4/4), test, build:storybook (warning MODULE_LEVEL_DIRECTIVE), test:data-display:browser (12/12), test:controls:browser (4/4). git diff --check 0. Матрица 20/20, axe 0, PNG 8/8 побайтно совпали. DD-02 PASS: именованный фокусируемый регион, широкая таблица без overflow документа, скрыт на 390. DD-03 PASS: отдельные h2 и вложенные h3, aria-labelledby, margin 0.

Вручную: открыть Storybook Data Display, выбрать язык, тему, viewport и story из JSON; сравнить PNG 100% по ID, начать с Progress. Проверить hover, checkbox в Data Display Material/Rows, локальный scroll на 1440, записи на 390, Feedback и Table States, заголовки и retry. Зафиксировать решение владельца.

Groq: researcher и documentation openai/gpt-oss-20b, frontend qwen/qwen3.8-27b, QA и reviewer openai/gpt-oss-120b. Reviewer проверил только measure и targets, замечаний нет. groq-visual NOT_RUN: qwen/qwen3.8-27b запрос 1221 при лимите OTPM 1000, Retry-After не указан. Автоматическое сравнение выполнено Chromium, это не модельный PASS.
- D 52: Data Table 20, 8:16620 960×437 → 1384×286.5 (+424,−150.5); Loading 8, 9:51556 139×36 → 337×214 (+198,+178); Empty 8, 9:51862 480×202 → 337×214 (−143,+12); Error 16, 9:52976 480×202 → 337×194 (−143,−8).