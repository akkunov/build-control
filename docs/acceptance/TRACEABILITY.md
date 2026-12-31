# Матрица трассировки BUS-05 → задачи → локальные доказательства

LOCAL_PASS означает проверку локального приложения. [Исходный отчёт RC-1](../reviews/DEV-12.4.md) · [повторная проверка этапа 21](../reviews/ROLE-PILOT-21.md). Последний столбец содержит основные маркеры. `scripts/pilot-evidence.mjs` также проверяет дополнительные журналы, все шаги LC-01–15, 32 сочетания ролей, 64 восстановления сети, 8 обзоров и 12 вариантов закрытия. Для каждого AT сборщик сохраняет все совпадения с номерами строк в `pilot-evidence.json` и `AT-01-48.md`.

| AT | Критерий BUS-05 | Ожидание BUS-05 | Задачи | Статус | Команда | Маркеры журнала |
|---|---|---|---|---|---|---|
| AT-01 | Создание объекта и назначение ролей | Области проверяются сервером | DEV-04.1, DEV-04.3, DEV-05.1 | LOCAL_PASS | pnpm run test:access:e2e | DIR-02/03 HTTPS, DIR-15 HTTPS |
| AT-02 | Чужой tenant/объект/бригада, прямой API и экспорт | Доступ запрещён, данные не утекли | DEV-04.1, DEV-04.2, DEV-04.3, DEV-04.5, DEV-05.1, DEV-08.2, DEV-11.2, DEV-11.3, DEV-12.3 | LOCAL_PASS | pnpm test:integration | RBAC tenant, scope, OPS-20 AT-02/47 |
| AT-03 | Назначения сверх плана | Блок без новой согласованной ревизии | DEV-05.2, DEV-05.3 | LOCAL_PASS | pnpm test:integration | OPS-03: concurrent 60 + 60 / 100, OPS-02/06: critical hold, verified closure and independent plan revision |
| AT-04 | Сдача 100, принятие 80, исправление 20 | 100 принято, не 120 | DEV-07.2, DEV-07.3 | LOCAL_PASS | pnpm run test:lifecycle | LC-07 700/80/20/0/200/0/0/80, LC-08 700/60/20/0/220/0/0/100 |
| AT-05 | Повтор принятия той же строки/сегмента | Дубль заблокирован | DEV-07.2, DEV-07.3 | LOCAL_PASS | pnpm test:integration | OPS-05: race, replay, unique segment |
| AT-06 | Технический отказ при расходе | Подтверждённый расход не возвращён | DEV-07.2, DEV-09.6 | LOCAL_PASS | pnpm test:integration | OPS-14 AT-06/19/20/21/22/23/24 |
| AT-07 | Изменение утверждённой нормы | История не пересчитана | DEV-08.1, DEV-09.1 | LOCAL_PASS | pnpm test:integration | OPS-09 AT-07/08 |
| AT-08 | Материал без нормы | Ручная потребность с основанием | DEV-08.1, DEV-09.1 | LOCAL_PASS | pnpm test:integration | OPS-09 AT-07/08 |
| AT-09 | Заявка в пределах делегирования | Директор не получает запрос | DEV-04.3, DEV-09.2, DEV-11.3 | LOCAL_PASS | pnpm test:integration | OPS-21 AT-09/47 |
| AT-10 | Дробление сверхлимитной потребности | Накопительный контроль | DEV-09.2 | LOCAL_PASS | pnpm test:integration | OPS-10 AT-09/10/11 |
| AT-11 | Две согласованные заявки на одну потребность | Не создано двойное право выдачи | DEV-09.2 | LOCAL_PASS | pnpm test:integration | OPS-10 AT-09/10/11 |
| AT-12 | Резерв 300 из 1 000 | Физически 1 000, свободно 700 | DEV-08.3, DEV-09.3 | LOCAL_PASS | pnpm test:integration | OPS-11 AT-12/13/14 |
| AT-13 | Дефицит | Частичный резерв, остаток потребности сохранён | DEV-09.3 | LOCAL_PASS | pnpm test:integration | OPS-11 AT-12/13/14 |
| AT-14 | Истечение резерва одновременно с отправкой | Без двойного освобождения и выдачи | DEV-09.3, DEV-09.4, DEV-12.3 | LOCAL_PASS | pnpm test:integration | OPS-11 AT-12/13/14 |
| AT-15 | Выдача 300, приём 280 | В транзите 20 | DEV-09.4 | LOCAL_PASS | pnpm test:integration | OPS-12 AT-14/15/16/17 LC-F01 |
| AT-16 | Повтор receipt / превышение отправленного | Дубль отсутствует / блокировка | DEV-09.4 | LOCAL_PASS | pnpm test:integration | OPS-12 AT-14/15/16/17 LC-F01 |
| AT-17 | Отмена после отправки | Транзит не исчезает | DEV-09.4 | LOCAL_PASS | pnpm test:integration | OPS-12 AT-14/15/16/17 LC-F01 |
| AT-18 | Распределение по работам | Общий запас не изменён | DEV-09.5 | LOCAL_PASS | pnpm test:integration | OPS-13 AT-18/19 |
| AT-19 | Расход из распределённого запаса | Блокировки не дублируются | DEV-09.5, DEV-09.6 | LOCAL_PASS | pnpm test:integration | OPS-13 AT-18/19 |
| AT-20 | Частичное подтверждение расхода | Списана только проверенная часть | DEV-09.6 | LOCAL_PASS | pnpm test:integration | OPS-14 AT-06/19/20/21/22/23/24 |
| AT-21 | Пакет обычных отчётов с одним конфликтом | Валидные проведены, конфликт явно отражён | DEV-09.6 | LOCAL_PASS | pnpm test:integration | OPS-14 AT-06/19/20/21/22/23/24 |
| AT-22 | Два одновременных списания/выдачи | Отрицательного остатка нет | DEV-08.3, DEV-09.6, DEV-12.3 | LOCAL_PASS | pnpm test:integration | Inventory AT-12/22/34/40/44, OPS-14 AT-06/19/20/21/22/23/24 |
| AT-23 | Норма превышена, факт подтверждён | Факт сохранён, решение отдельно | DEV-09.6, DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-14 AT-06/19/20/21/22/23/24 |
| AT-24 | Расход больше учётного запаса | Спорное заявление, проведение блокируется | DEV-09.6, DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-14 AT-06/19/20/21/22/23/24 |
| AT-25 | Прямой возврат/передача | Баланс сохраняется, фиктивного склада нет | DEV-09.7 | LOCAL_PASS | pnpm test:integration | OPS-15 AT-25/26/30, AT-25 direct transfer |
| AT-26 | Повреждённая часть возврата | Карантин, не доступна к выдаче | DEV-09.7, DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-15 AT-25/26/30, AT-25 direct transfer |
| AT-27 | Самостоятельное списание собственной недостачи | Единоличное решение запрещено | DEV-04.3, DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-17 AT-27/28 |
| AT-28 | Найден материал до списания недостачи | Нет нового фиктивного прихода | DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-17 AT-27/28 |
| AT-29 | Повторное проведение корректировки | Дублирование исключено | DEV-09.8 | LOCAL_PASS | pnpm test:integration | OPS-17 AT-26/29/38/39 |
| AT-30 | Смена ответственного | Сверка, передача, история | DEV-05.3, DEV-08.2, DEV-09.7 | LOCAL_PASS | pnpm test:integration | AT-30: both crew histories, AT-30: 60 minus 10 |
| AT-31 | Индивидуальный инструмент выдан дважды | Второй переход запрещён | DEV-10.1 | LOCAL_PASS | pnpm test:integration | OPS-18 AT-31 |
| AT-32 | Завершение работы с инструментом | Инструмент остаётся на учёте | DEV-10.1 | LOCAL_PASS | pnpm run test:auth:manual | OPS-18 AT-32 HTTPS full acceptance 5/5, tool remains with borrower |
| AT-33 | Поломка, ремонт, проверка | Выдача блокируется до пригодности | DEV-10.2 | LOCAL_PASS | pnpm test:integration | OPS-18 AT-33 overdue, fault, quarantine, repair, inspection, rollback, restoration and independent write-off |
| AT-34 | Начальные остатки импортированы повторно | Дубль заблокирован | DEV-08.3, DEV-11.1 | LOCAL_PASS | pnpm test:integration | OPS-19 AT-34/35/36/38/39 |
| AT-35 | Полная инвентаризация, часть не проверена | Закрытие запрещено | DEV-11.1 | LOCAL_PASS | pnpm test:integration | OPS-19 AT-34/35/36/38/39 |
| AT-36 | Конкурентное движение в проверяемой позиции | Блокировка или новый снимок | DEV-11.1, DEV-12.3 | LOCAL_PASS | pnpm test:integration | OPS-19 AT-34/35/36/38/39 |
| AT-37 | Расход заявлен до пересчёта | Нет двойной недостачи, проверка отчёта | DEV-11.1 | LOCAL_PASS | pnpm test:integration | OPS-19 AT-37 |
| AT-38 | Излишек найден в другой зоне | Сверка передачи, не автоматический приход | DEV-09.8, DEV-11.1 | LOCAL_PASS | pnpm test:integration | OPS-17 AT-26/29/38/39, OPS-17 duplicate surplus |
| AT-39 | Необъяснённый излишек | Недоступен до подтверждённой корректировки | DEV-09.8, DEV-11.1 | LOCAL_PASS | pnpm test:integration | OPS-17 AT-26/29/38/39, OPS-17 duplicate surplus |
| AT-40 | Отчёты и восстановление проекций | Исходные факты и итоги совпадают | DEV-08.3, DEV-11.2 | LOCAL_PASS | pnpm test:integration | OPS-20 AT-02/40 |
| AT-41 | Нулевой объём/разные единицы | Нет ложного 100% или суммы единиц | DEV-05.2, DEV-06.1, DEV-11.2 | LOCAL_PASS | pnpm test:integration | OPS-20 AT-41 totals separated by material and unit, OPS-20 R04 verified and unposted quantities, zero allowance |
| AT-42 | Закрытие объекта с транзитом/спором | Список блокеров, закрытие запрещено | DEV-11.4 | LOCAL_PASS | pnpm test:integration | OPS-22 AT-42 TRANSIT, OPS-22 AT-42 REQUEST, OPS-22 AT-42 EXCEPTION |
| AT-43 | Сквозной LC-01–15 | Сумма 1 000, инструмент 1, 100 м² принято | DEV-11.4, DEV-12.2 | LOCAL_PASS | pnpm run test:lifecycle | LC-14 0/0/0/0/220/10/770/100, LC-15 AT-43 AT-46 |
| AT-44 | Повтор команды, другой payload | Идентичный повтор безопасен, другой — 409 | DEV-04.4, DEV-08.3, DEV-12.3 | LOCAL_PASS | pnpm run test:assurance | AT-44 concurrent CREATE x4 + changed payload 409 |
| AT-45 | Офлайн-черновик и конфликт версий | Нет проведения без сервера, конфликт виден | DEV-07.1, DEV-12.3 | LOCAL_PASS | pnpm run test:access:e2e | AT-45: offline draft, conflict, confirmed retry, foreman review and attachment |
| AT-46 | Любая операционная команда | Нет начисления, денег, финансовой проводки | DEV-12.2 | LOCAL_PASS | pnpm run test:lifecycle | LC-14 0/0/0/0/220/10/770/100, LC-15 AT-43 AT-46 |
| AT-47 | Сбой уведомления/экспорта | Факты сохранены, повтор задачи безопасен | DEV-04.4, DEV-11.3, DEV-12.3 | LOCAL_PASS | pnpm test:integration | OPS-20 AT-02/47, OPS-21 AT-09/47 |
| AT-48 | Роли, темы, RU/KY и размеры | Доступность, правильные строки и навигация | DEV-02.1, DEV-02.2, DEV-02.3, DEV-02.4, DEV-02.5, DEV-03.1, DEV-04.2, DEV-12.1 | LOCAL_PASS | pnpm run test:auth:e2e | AT-48-DIR-ru-light-390 |

## OPS ownership

| OPS | Задачи |
|---|---|
| OPS-01 | DEV-04.1, DEV-04.2, DEV-04.3, DEV-05.1, DEV-12.1, DEV-12.3 |
| OPS-02 | DEV-05.2, DEV-06.1, DEV-07.3 |
| OPS-03 | DEV-05.3, DEV-06.1 |
| OPS-04 | DEV-04.5, DEV-07.1 |
| OPS-05 | DEV-06.1, DEV-07.2 |
| OPS-06 | DEV-04.5, DEV-07.3 |
| OPS-07 | DEV-08.2, DEV-08.3 |
| OPS-08 | DEV-08.1 |
| OPS-09 | DEV-09.1 |
| OPS-10 | DEV-09.2 |
| OPS-11 | DEV-09.3 |
| OPS-12 | DEV-09.4 |
| OPS-13 | DEV-08.2, DEV-08.3, DEV-09.5 |
| OPS-14 | DEV-09.6 |
| OPS-15 | DEV-09.7 |
| OPS-16 | DEV-09.7 |
| OPS-17 | DEV-04.5, DEV-09.8 |
| OPS-18 | DEV-10.1, DEV-10.2 |
| OPS-19 | DEV-08.3, DEV-11.1, DEV-12.3 |
| OPS-20 | DEV-11.2, DEV-11.3 |
| OPS-21 | DEV-04.3, DEV-04.4, DEV-09.8, DEV-11.3, DEV-12.1 |
| OPS-22 | DEV-11.4, DEV-12.2, DEV-12.3, DEV-12.4 |
