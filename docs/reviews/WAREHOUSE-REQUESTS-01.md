# WAREHOUSE-REQUESTS-01 — Заявки и резерв кладовщика

28 декабря 2026 · IN_REVIEW · На проверке у владельца

[Заявки и резерв](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357567) · [Телефон](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357831) · [Прототип](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357567&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) · [Карта сценариев](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357671&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357671&page-id=1%3A160&hide-ui=1) · [Карта всех экранов](WAREHOUSE-REQUESTS-01-map.md) · [Кабинет WH](../design/warehouse/README.md)

## Что изменилось

На странице «01 · Desktop» в рабочем WH справа от поступлений добавлены 115 состояний и пять карт в светлой и тёмной темах для экранов шириной 1440 и 390 пикселей. В [кратком списке заявок](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2001-42821) нажмите «Все заявки». Из [остатков](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134499) можно управлять резервом Р-012, из [поступления П-019](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275074) перейти к обновлённому остатку по З-041. Сохранены короткие пути с главной к выдаче и работе с дефицитом.

## Правила учёта

По [BUS-05, OPS-10–12](../specifications/BUS-05.md) и [проверке DEV-09.3](DEV-09.3.md) разделены согласованная потребность, физический остаток, резерв и отправка. См. [заявки](../../packages/contracts/src/requests.ts) и [операции с резервом](../../packages/contracts/src/reservations.ts). До согласования склад не обеспечивает спорную строку. Приоритет сам по себе не позволяет занять запас другой заявки. Сценарий разрешения и исполнения переноса в 056–060 предложен для обсуждения. В контракте резервов предусмотрены создание, снятие и истечение, отдельной команды переноса нет.

Пример [З-041](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357578) по ЖК Ала-Тоо требует 20 мешков гипсовой штукатурки к 26 декабря. Резерв 12 входит в эти 20. В [расчёте по работе](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357580) остаётся 100 − 40 − 18 − 10 − 20 = 12 мешков по норме. В пути по другой отправке Д-036 уже учтены 10. До полного обеспечения З-041 осталось отложить ещё 8.

Каждая строка ниже описывает самостоятельный исход. В пути учтена только З-041.

| Сценарий | На месте в А-01 | Резерв З-041 | Резерв З-052 | Свободно | В пути |
|---|---|---|---|---|---|
| [Исходное состояние](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357589) | 26 | 12 | 0 | 14 | 0 |
| [Добавить 8](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357597) | 26 | 20 | 0 | 6 | 0 |
| [Добавить 4](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357600) | 26 | 16 | 0 | 10 | 0 |
| [Снять 4 из 12](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357615) | 26 | 8 | 0 | 18 | 0 |
| [Отправить 8 из 12](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357636) | 18 | 4 | 0 | 14 | 8 |
| [Не хватает двух](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357622) | 26 | 12 | 8 | 6 | 0 |
| [Отложить свободные 6](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357624) | 26 | 18 | 8 | 0 | 0 |
| [Перенести 2 с разрешения](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357631) | 26 | 20 | 6 | 0 | 0 |
| [Пополнить склад по П-019](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357669) | 30 | 12 | 0 | 18 | 0 |
| [Дополнить резерв после П-019](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357696) | 30 | 20 | 0 | 10 | 0 |

## Проверка владельцем

1. [Журнал](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357567&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) → З-041 → «Дополнить резерв на 8» → «Проверить резерв». Сравните полный и частичный варианты, ошибку дробного количества и создание первого резерва. Проверьте [согласование прямой передачи](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357582) и [дополнительный запрос](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357583).
2. [Резерв Р-012](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357589&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) → [снятие](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357609). Для изменения количества требуется причина. Сопоставьте полный и частичный возврат в свободный запас. При [истечении срока](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357617) отправка сразу блокируется. Свободный остаток меняется после проверки на сервере. Затем можно выбрать [новый срок](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357688).
3. [Дефицит](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357622&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) → «Проверить резерв на 6». Сравните [пополнение](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357625), [разрешение прораба](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357630) и [отказ](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357679). После переноса по З-052 остаётся шесть мешков, ещё два нужно обеспечить. При отказе все восемь сохраняются за З-052.
4. [Сборка](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357633&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) → «Собрать часть». Сверьте выезд восьми мешков, остаток четырёх и [ограничение на снятие](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357694). В варианте с отправкой всех 12 откройте [оставшиеся восемь](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357637) и сравните резервирование остатка с [отменой неотправленной части](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357690). Получение подтверждает бригадир. Возврат материала не открывает повторную выдачу автоматически.
5. [Две строки](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357644&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) → выбор ячейки и пересчёт. У цемента и грунтовки разные единицы. Доступны только два из пяти литров, возврат В-014 ещё в пути. В [заявке на дрель](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357651&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357567&page-id=1%3A160&hide-ui=1) сравните доступный и занятый номера. Срок резерва и срок возврата инструмента учитываются отдельно.
6. [Связь и доступ](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2016-357675&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2016%3A357671&page-id=1%3A160&hide-ui=1) → проверьте ручное возобновление черновика, получение результата без повторного резервирования, новую редакцию строки, завершение сеанса и отзыв назначения.

## Проверки и ограничения

- Версия WH 2437979606555045625 «Кладовщик · Заявки и резерв · 28.12.2026 · Обеспечение, сроки и выдача». Ветка design/director-figma, исходный HEAD a52e2295df79f2c21936fa8754de8d6e269be8f7. Обновлены навигация и карта WH в docs/design, реестр, PROJECT-STATE, этот отчёт и карта. Изменения других задач сохранены. Решение владельца о приёмке не принималось.
- Windows, Figma Desktop, Node.js v24.24.0. После достижения лимита вызовов Figma MCP использован локальный плагин без сетевого доступа. Материалы проверки находятся в `D:\build-control\.foundation-cache\wh-requests-01`. Оставлены функции просмотра и экспорта.

| Проверка | Результат | Свидетельство | Статус |
|---|---|---|---|
| Сохранность | 27 142 прежних действий, заменено 0, удалено узлов 0. Добавлены 40 кнопок на десяти прежних экранах с учётом обеих тем и ширин. Сверены все 1 624 прежних макета. | `node scan.cjs pre` и `node scan.cjs final`, `node originals.cjs pre final` | 0 |
| Новые экраны | 480 новых макетов, 11 880 текстовых слоёв, 4 140 экземпляров компонентов, 7 550 действий внутри новых фреймов. Проверены темы и ширины, имена, границы и активные зоны. Все 120 экранов доступны с карты 096 в каждом варианте. | `node verify.cjs` и `node icons.cjs final` | 0 |
| Маршруты | 256 маршрутов, 1 148 шагов, 504 проверки данных и прав доступа, 524 отдельные проверки количества и остатков. Также проверены меню (2 858 переходов), 40 входов из главной, остатков и поступлений и все точки старта. Минимальный расчётный контраст текста на сплошной подложке 5,17 к 1. | `node checks.cjs`, `node links.cjs`, `node quantities.cjs`, `node geometry.cjs` | 0 |
| Локальный просмотр | Файл WH-Requests-Review.zip с пятью разделами. Сверены 2 104 изображения и страница просмотра, проверено 120 маршрутов в автономном режиме. В Chromium проверены все 7 590 новых зон нажатия. Каждая доступна для клика в центре. Прежние снимки повторно использованы там, где макеты не менялись. | `node review.cjs`, `node review-controls.cjs`, `node test-review.cjs`, `pack.ps1` | 0 |
| Визуальный просмотр | В прототипе Figma пройден путь от главной через пункт «Заявки и резерв» и кнопку «Все заявки» к 001. По снимкам сверены входы Г028, О034, П056, журнал 001, карточка 011, резерв 021, форма 022, подтверждение 028, причина 039, истечение 048, дефицит 051, перенос 059, отправка 064, две строки 077, сверка 079, потеря ответа 085, пополнение 094 и 119, а также карта 096. Выборка включает 1440 и 390, обе темы. | Figma Desktop и выборочные снимки | Выборочно |
| Ссылки | Проверены новые ссылки, структура карт, идентификаторы и неизменность регистраций других файлов. | `node validate-docs.cjs`, `git diff --check` | 0 |

| Файл | SHA-256 |
|---|---|
| pre.fig | `72f68424b09e5ab3ec7e18c063df3828eb0708bf9217e609d816a1dfb4a7b014` |
| final.fig | `0f98156220412b333c652458c5ac69c230ac142dd3433e2344f1b241fb14cf50` |
| WH-Requests.zip | `826e6fe444142ba3cd740bb07cfab999c096cfc6c44605b02e4965cbbe6acaf8` |
| WH-Requests-Review.zip | `5050e6390abf673b1c29f8b8eef9509434ee5c724ef4f3cf6ef3c177de89d1c3` |

Данные в прототипе иллюстративные. Новые номера заявок и резервов, сроки, приоритеты, решения и варианты исходов используются для проверки интерфейса. Изменения между независимыми примерами не накапливаются. Поля, поиск, проверка количества и сверка номеров показывают заранее подготовленные значения. Подтверждения и передача документов не меняют данные приложения. Полный ручной обход и испытания на физическом телефоне не проводились.

Приложение и зависимости не менялись. Линтер, типы, сборка, тесты приложения, CI, OPS и AT — NOT_RUN_APP. Внешние Git-операции, PR и развёртывание не выполнялись.
