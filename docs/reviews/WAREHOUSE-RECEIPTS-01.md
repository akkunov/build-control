# WAREHOUSE-RECEIPTS-01 — Поступления кладовщика

28 декабря 2026 · IN_REVIEW · На проверке у владельца

[Поступления](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275014) · [Телефон](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275256) · [Прототип](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275014&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) · [Карта сценариев](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275118&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275118&page-id=1%3A160&hide-ui=1) · [Карта всех экранов](WAREHOUSE-RECEIPTS-01-map.md) · [Кабинет WH](../design/warehouse/README.md)

## Что изменилось

На странице «01 · Desktop» в рабочем WH справа от каталога добавлены 105 состояний и пять карт. Светлая и тёмная темы, ширины 1440 и 390 пикселей. В [кратком списке поступлений](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2001-42847) нажмите «Все поступления». По П-018 из [остатков](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134513) и [каталога](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2009-198912) можно сразу открыть сверку поставки. С главной по-прежнему доступны короткий путь приёмки и черновик.

## Правила учёта

По [BUS-05, OPS-08, OPS-12, OPS-17 и OPS-20](../specifications/BUS-05.md) кладовщик сверяет основание внешнего прихода, материал, единицу, место, фактическое количество и состояние. Проверка повторного документа и проверка результата после потери связи показаны отдельно. Корректировка сохраняет исходную запись. Права действуют в назначенной области. Финансовые документы не создаются. Данные о движениях и типы операций сопоставлены с [контрактом склада](../../packages/contracts/src/storage.ts).

В [журнале](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275014) внешняя поставка П-018 показана отдельно от [возврата В-014](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2001-42859) и [отправки Д-036](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134502). До подтверждения на месте 32 мешка цемента в Б-02. Каждая строка таблицы описывает самостоятельный вариант П-018.

| Сценарий | Принято | В А-02 | В карантине | На месте | Свободно |
|---|---|---|---|---|---|
| [Полная приёмка](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275033) | 24 | 24 | 0 | 56 | 56 |
| [Один не доставлен, один порван](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275042) | 23 | 22 | 1 | 55 | 54 |
| [Частичная приёмка](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275048) | 23 | 23 | 0 | 55 | 55 |
| [После довоза одного мешка](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275050) | 23 + 1 | 24 | 0 | 56 | 56 |
| [Одно повреждение](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275054) | 24 | 23 | 1 | 56 | 55 |
| [Нет поставки](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275052) | 0 | 0 | 0 | 32 | 32 |

## Проверка владельцем

1. [Сверка П-018](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275025&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) → «Начать приёмку» → «Сверить итог». Сопоставьте подтверждение и [остаток после поступления](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134514). При пересчёте Б-02 новая партия может пройти в доступную А-02.
2. [Расхождение](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275036&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) → «Недовоз и повреждение». Проверьте описание, ошибку передачи вложения, повтор и отдельную отправку с одной фотографией. Сопоставьте [карантин](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275043) и [остаток](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2006-134515). Излишек изолируется до решения. Приведён вариант приостановки всей накладной при излишке.
3. [Новое поступление](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275058&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) → «Материалы по накладной». Сверьте номер, дату и отправителя. При совпадении № 482 открывается П-018. По № 483 в примере грунтовка растёт с 2 до 9,5 л, штукатурка с 26 до 30 мешков. Свободно 18 мешков при резерве 12. Возврат В-014 не прибавлен.
4. [Инструмент](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275080&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) → «Указать номера». ИНВ-0206 занят другим инструментом, повтор номера ИНВ-0411 в партии блокируется. Сравните обе [принятые единицы](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275086).
5. [Исправление количества](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275091&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275014&page-id=1%3A160&hide-ui=1) → «Сверить изменение». При недостаче один мешок удерживается до отдельного решения. Сравните [подтверждение](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275096), [отклонение](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275097) и [нехватку остатка](https://www.figma.com/design/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275093). Из исходного поступления доступно создание запроса. Решение показано как ответ другого сотрудника.
6. [Черновики и сеть](https://www.figma.com/proto/P7guuTQOnHeEwVSnmM6oWg/BUILD-CONTROL-WH?node-id=2012-275122&scaling=min-zoom&content-scaling=fixed&starting-point-node-id=2012%3A275118&page-id=1%3A160&hide-ui=1) → «Нет ответа после подтверждения». Убедитесь, что можно запросить результат без повторного прихода. Проверьте отсутствие автоматической отправки после восстановления соединения и скрытие документов при отзыве назначения.

## Проверки и ограничения

- Версия WH 2437971112167715161 «Кладовщик · Поступления · 28.12.2026 · Приёмка, расхождения и корректировки». Ветка design/director-figma, исходный HEAD a52e2295df79f2c21936fa8754de8d6e269be8f7. Обновлены навигация и карта WH в docs/design, реестр, PROJECT-STATE, этот отчёт и карта. Изменения других задач сохранены. Решение владельца о приёмке не принималось.
- Windows, Figma Desktop, Node.js v24.24.0. После достижения лимита вызовов Figma MCP использован локальный плагин без сетевого доступа. Материалы проверки находятся в `D:\build-control\.foundation-cache\wh-receipts-01`. Оставлены функции просмотра и экспорта.

| Проверка | Результат | Свидетельство | Статус |
|---|---|---|---|
| Сохранность | 19 854 прежних действий, заменено 0, удалено узлов 0. Добавлены 28 кнопок на семи прежних экранах с учётом обеих тем и ширин. Сверены все 1 184 прежних макета. | `node scan.cjs pre` и `node scan.cjs final`, `node originals.cjs pre final` | 0 |
| Новые экраны | 440 новых макетов, 10 304 текстовых слоёв, 3 990 экземпляров компонентов, 7 260 действий внутри новых фреймов. Проверены темы и ширины, имена, границы и активные зоны. Все 110 экранов доступны с карты 096 в каждом варианте. | `node verify.cjs` и `node icons.cjs final` | 0 |
| Маршруты | 208 маршрутов, 1136 шагов, 360 проверок величин и доступа, 140 отдельных проверок остатков и количеств. Также проверены меню (2 624 переходов), 28 входов из главной, остатков и каталога и все точки старта. Минимальный расчётный контраст текста на сплошной подложке 5,17 к 1. | `node checks.cjs`, `node links.cjs`, `node quantities.cjs`, `node geometry.cjs` | 0 |
| Локальный просмотр | Файл WH-Receipts-Review.zip с четырьмя разделами. Сверены 1 624 изображения и страница просмотра, проверено 80 маршрутов в автономном режиме. Прежние снимки повторно использованы там, где макеты не менялись. | `node review.cjs`, `node test-review.cjs`, `pack.ps1` | 0 |
| Визуальный просмотр | В плеере Figma проверен вход с главной через «Поступления» и «Все поступления» в новый журнал. Визуально сверены экран 001 на ПК и в тёмной теме на телефоне, мобильный вход Г051, карточка П-018, выбор расхождения, вложения, итог с карантином, расчёт по двум позициям в обеих ширинах, инвентарные номера, корректировка, неизвестный результат и карта. Сценарии внутри приёмки проверены по графу из файла и в автономном просмотре. | Figma Desktop и выборочные снимки | Выборочно |
| Ссылки | Проверены новые ссылки, структура карт, идентификаторы и неизменность регистраций других файлов. | `node validate-docs.cjs`, `git diff --check` | 0 |

| Файл | SHA-256 |
|---|---|
| pre.fig | `59a442aeb3117731f71b341b3384716571b78f51f5ae7bbc861334a4a84e7ad0` |
| final.fig | `72f68424b09e5ab3ec7e18c063df3828eb0708bf9217e609d816a1dfb4a7b014` |
| WH-Receipts.zip | `4a3173bfaf908de59107e703e3d87c4b9fdfcc192df805957ae6e7b2479ceb42` |
| WH-Receipts-Review.zip | `fa7bd065dc4dd7acd34808e479d752d3662fd80464e37ee23ae7b03bf522c0f7` |

Данные в прототипе иллюстративные. Поставщик, номера внешних накладных, П-016, П-017, П-019, П-020, К-018 и варианты исходов используются для проверки интерфейса. Изменения между независимыми примерами не накапливаются. Поля, фото, файлы, проверка и считывание номеров показывают заранее подготовленные значения. Подтверждения и передача документов не меняют данные приложения. Полный ручной обход и испытания на физическом телефоне не проводились.

Приложение и зависимости не менялись. Линтер, типы, сборка, тесты приложения, CI, OPS и AT — NOT_RUN_APP. Внешние Git-операции, PR и развёртывание не выполнялись.
