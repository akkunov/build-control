# WAREHOUSE-MOVES-01 — Кладовщик · Перемещения 1.0

29.12.2026 · IN_REVIEW · [Перемещения](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434341) · [Телефон](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434639) · [Прототип](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434341&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2025%3A434341&page-id=1%3A160&hide-ui=1) · [Карта сценариев](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434483&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2025%3A434483&page-id=1%3A160&hide-ui=1)

[Все экраны и входы](WAREHOUSE-MOVES-01-map.md) · [Кабинет WH](../design/warehouse/README.md) · [Версии](../design/VERSIONS.md) · [Предыдущий раздел](WAREHOUSE-HANDOVER-01.md)

## Задача и границы

По поручению владельца доработан раздел «Перемещения» существующего файла WH на странице «01 · Desktop». В истории Figma сохранена версия [«Кладовщик · Перемещения · 29.12.2026»](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434341&version-id=2438127517689192034) `2438127517689192034`. В [сводке 061](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2001-42858) нажмите «Все перемещения». Из [действий с остатками](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134493) откройте «Переместить». По [З-044](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357582) и [прямой передаче](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2023-242532) нажмите «Ход передачи».

В [журнале](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434341) открыты В-014, Д-036 и З-044. Фильтр «Мне» отделяет работу кладовщика от наблюдения. После [обновления журнала](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434345) в 15:45 появляется М-025. Поиск, история, состояния без результатов, черновики, ошибки и доступ собраны на [карте 130](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434483). Макеты на русском языке, обе темы для 1440 и 390. Для каждой ширины и темы есть запуски с журнала и карты.

Основания — [BUS-05](../specifications/BUS-05.md), [LC-F01 и LC-F02](../acceptance/LIFECYCLE-01.md), [решения владельца](../specifications/APPROVALS.md). Принятые зависимости — [DEV-09.3](DEV-09.3.md), [DEV-09.4](DEV-09.4.md), [DEV-09.7](DEV-09.7.md), [DEV-09.8](DEV-09.8.md), [DEV-10.1](DEV-10.1.md), [DEV-10.2](DEV-10.2.md), [DEV-11.1](DEV-11.1.md). В рабочей копии приложения проверены `packages/contracts/src/reservations.ts` и `apps/api/src/modules/transfers/custody.ts`. Имена, номера, время и количества в примерах демонстрационные. Новых правил, прав доступа и финансовых операций нет.

## М-024 · отправка штукатурки

Кладовщик №01 выбирает свободный запас в А-01. Для склада ЖК Ала-Тоо подготовлены 6 мешков. Столбец «Вне А-01» включает уже принятые мешки, груз в пути и карантин. Строки с отменой и выездом показывают разные решения на этапе подготовки.

| Этап | В А-01 | Закреплено в А-01 | Свободно в А-01 | Вне А-01 |
|---|---:|---:|---:|---:|
| [До подготовки](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434363) | 26 | 12 | 14 | 0 |
| [После подготовки](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434377) | 26 | 18 | 8 | 0 |
| [Если отменили](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434379) | 26 | 12 | 14 | 0 |
| [Если отправили](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434381) | 20 | 12 | 8 | 6 |
| [После довоза](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434387) | 20 | 12 | 8 | 6 |

До выезда можно снять удержание М-024. Резерв 12 мешков за З-041 остаётся. После отправки [отмена закрыта](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434389). Получатель №02 учёл [4 пригодных и 1 повреждённый](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434384), затем подтвердил ещё 1. На исходном складе 20, в С-01 принято 5, изолирован 1. Расход равен нулю.

## М-025 · приёмка цемента

На [проверке груза](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434395) выберите «9 из 10, один повреждён». Сначала [примите 8 пригодных](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434411), отдельным действием [изолируйте 1](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434412), затем [подтвердите довоз](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434416). Указанные остатки относятся к цементу. Поступление П-018 и штукатурка из М-024 в этот расчёт не входят.

| Вариант после подтверждения | Пригодно | Карантин | В пути | Свободно с учётом 32 в Б-02 |
|---|---:|---:|---:|---:|
| [Полная поставка](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434399) | 10 | 0 | 0 | 42 |
| [Без повреждений, недовоз](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434403) | 9 | 0 | 1 | 41 |
| [Без повреждений, после довоза](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434405) | 10 | 0 | 0 | 42 |
| [С повреждением, после изоляции](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434414) | 8 | 1 | 1 | 40 |
| [С повреждением, после довоза](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434418) | 9 | 1 | 0 | 41 |

Повреждённый мешок остаётся на учёте до решения о пригодности. Варианты не складываются. Ветка с [превышением количества](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434420) блокирует приём излишка, а [закрытая зона](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434413) оставляет открытым вопрос размещения.

## Сопутствующие маршруты

- [З-044 и СГ-003](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434422). Прямая передача 8 л с Ала-Тоо на Панораму учитывает потребность получателя, доступный запас и решение директора. Получатель подтверждает 5 и ещё 3 л. Складской остаток не меняется.
- [М-019](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434431). Передачу четырёх креплений между бригадами одного объекта согласует прораб. У кладовщика показаны состояния документа. [Смена работы внутри бригады](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434436) сохраняет держателя.
- [В-014](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434437) ведёт к приёмке 6 л с Арчи. [Д-036](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434443) показывает 7 пригодных, 1 в карантине и 2 в пути. В [сервисе](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434444) инструмент остаётся под учётом до осмотра.
- [Перенос перед закрытием](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434447). После возврата 35 и решения по 5 в карантине к 730 мешкам добавляется 40. В [центре](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434449) 770, расход 220, потери по акту 10. Инструмент отдельно. Движение после пересчёта требует [повторной сверки](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434450). Закрытие объекта не выполняется.
- [Черновик осмотра](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434468) не меняет остатки. При потере ответа на [отправку](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434470) или [приёмку](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2025-434473) предусмотрена проверка записи перед повтором. Также показаны пересчёт, смена ответственного, конфликт состояния, отсутствие доступа и завершённая сессия.

## Проверки

Windows, Figma Desktop, Node.js v24.24.0. Рабочие материалы в основной локальной копии `.foundation-cache/wh-moves-01`. Входной экспорт `../wh-handover-01/after.fig` с SHA-256 `61429055255295e9b118be7be4b8598d367eb9cc31739ab88f595a66c2fde4fc`. Финальный `after.fig` с SHA-256 `71d2611fb827e81ac528f47932ac0ef155238658f322bcc3efad360cbf66dc97`. Архив `WH-Moves-QA.zip` с SHA-256 `5b8e8a3d52ba320cb21ad4aa8179ab01fa35d285b2c678f98c2ad6462a1f38a3`. Экспорты и служебные файлы не публиковались.

| Проверка | Ожидание | Наблюдение | Команда или свидетельство | Статус |
|---|---|---|---|
| Сохранность | Все прежние узлы и переходы WH | 225 287 проверенных узлов по ID, родителю, имени, типу, тексту, геометрии, компоненту и действиям. Сохранены 43388 интерактивных областей. | `node scan.cjs after after`, `node verify.cjs` | PASS |
| Полнота | 129 рабочих экранов и 6 карт в каждом варианте | 540 фреймов. С 001 и 130 достижимы все 135 в каждом варианте. 540 переключателей темы, 64 входа, 8 208 новых областей с действиями. | `verified.json`, `by-key.json` | PASS |
| Связи | 72 сценария на четырёх вариантах | 288 прохождений, 1 004 шага, 360 сверок значений и 372 проверки отсутствия прямых переходов. | `node routes.cjs` по экспорту | PASS |
| Варианты | Одинаковые данные и цели действий в содержимом | Сопоставлены 9 808 подписей и 2 544 действия. В 12 мобильных макетах подсказка поиска короче. | `node parity.cjs` | PASS |
| Количества и управление | Доли соответствуют значениям, размеры проверены | 124 диаграммы, 344 сегмента, 8 144 зоны от 24 × 24, 1 060 кнопок высотой от 44. | `node amounts.cjs` | PASS |
| Геометрия | Границы и пересечения | 10 888 текстовых слоёв, 8 144 области без обхода содержимого экземпляров компонентов. В каждой группе выходов за границы и пересечений не найдено. Входы с 16 прежних экранов в четырёх вариантах проверены отдельно. | `node layout.cjs`, `node entry.cjs` | PASS |
| Снимки | Размеры по фреймам | 78 разных PNG. Просмотрены миниатюры 78 снимков с обеих ширин и тем. Отдельно проверен экран 067 в тёмной теме 390 в исходном размере. | `node png.cjs`, `node sheet.cjs` | Проверена выборка |
| Прототип | Загрузка точек запуска и переходы | 60 точек старта на странице, из них 8 новых. В проигрывателе 1440 с главной через 061 и «Все перемещения» проверены М-024 до 042, М-025 через 004 до 071 со сменой темы на 067 и З-044 от 074 до 078 в тёмной теме. После проверки открыт журнал 001. | Проигрыватель Figma Desktop | Проверена выборка |
| Документы | Соответствие экспорту и реестрам | 7 разделов, 3 216 уникальных ссылок на фреймы в основных строках карт WH. | `node validate.cjs`, `git diff --check` по документам этапа | PASS |
| OPS-07, OPS-11, OPS-12, OPS-15–19 и AT-25, AT-26, AT-30 | Проверки приложения | Серверные права, учёт, транзакции, гонки, повтор, аудит и работа без сети не исполнялись. | Вне задачи на дизайн | NOT_RUN_APP |

## Состояние и следующий шаг

База дизайна и HEAD `design/director-figma` — `e54d551e291a3a12f7eee8827fd9b7bcb5ef41fd`. [Foundation CI №683](https://github.com/akkunov/build-control/actions/runs/52270858369) успешен для этой базы. В основной рабочей копии `codex/director-visual-05` на `9f49bd1fbdf8d19d8b8f1dc1138043dfc3129ade` сохранены локальные изменения. В ветке дизайна обновлены `docs/design`, отчёт, карта, `docs/PROJECT-STATE.md` и `docs/tasks/registry.json`. В основной рабочей копии сохранена локальная запись о дизайне в отчёте, реестре и PROJECT-STATE. Код приложения, зависимости, ADR и права доступа не менялись. Коммитов, публикации, PR, слияния и развёртывания не было. CI для новых правок, линтер, типы, тесты и сборка приложения не запускались.

Figma автоматически добавила шесть точек запуска при связывании экранов. Сборка была повторена. На новых фреймах установлены восемь именованных точек, все 52 прежние сохранены. Во время выгрузки редактор предупреждал о связи. Затем предупреждение исчезло, в сохранённой версии найден экран 001. В проигрывателе Figma открылись новые экраны. Проверка всех маршрутов вручную и на физическом телефоне не проводилась. Следующий шаг — проверка владельцем М-024, М-025 и прямой передачи З-044. Следующий раздел не выбран.
