# Настройки директора

> [Все файлы и продолжение](../design/README.md) · [Директор · DIR](../design/director/README.md) · [Версии Figma](../design/VERSIONS.md)
> Отчёт зафиксирован на дату этапа. Упоминания предыдущего файла, связи и локальных проверок относятся к тому моменту. Ссылки ведут в актуальные файлы. `.foundation-cache` остаётся на исходном компьютере.


## Сотрудники, права и делегирование · 1.1

DIRECTOR-SETTINGS-01 · 27.12.2026, Бишкек. По поручению владельца доработан прототип настроек в существующем файле BUILD CONTROL. Страница «01 · Desktop» содержит обе ширины. [Карта всех состояний и маршруты для демонстрации](DIRECTOR-SETTINGS-01-map.md).

| Начало маршрута | Компьютер | Телефон |
|---|---|---|
| Сотрудники | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31303) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31655) |
| Права по ролям | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31377) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31729) |
| Делегирование | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31390) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31742) |
| Проверка лимита | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31410) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31762) |
| История доступа | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31444) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=202-31796) |

### Что проверить на показе

1. В списке сотрудников выберите «Выдать доступ» → «Айзада Асанова» → «ЖК Панорама». Сверьте роль, объект, последствия и причину. После подтверждения откройте новую запись из списка. Отмена до подтверждения возвращает к сотруднику.
2. У прораба №02 сравните доступы к ЖК Ала-Тоо и ЖК Панорама. В ЖК Ала-Тоо он также назначен ответственным. Отзыв одного назначения не снимает эту ответственность. Замена ответственного относится к карточке объекта.
3. Сравните, что разрешено каждой из четырёх ролей. В карточке Нурлана Исаева выберите нужную роль, проверьте второе назначение перед отзывом.
4. В «Делегировании» проверьте правило по гипсовой штукатурке. Пример с планом 50 мешков, пределом 60 и отклонением 10 % даёт верхнюю границу 55. При 20 уже учтённых мешках остаётся 35. Ещё 36 требуют согласования. В расчёт входят незавершённые обязательства.
5. Сравните отказ при нулевом лимите, запрет на передачу, истечение срока и досрочный отзыв. Отзыв отдельного правила сохраняет назначение. Снятие запрета само по себе не выдаёт разрешения.
6. Перейдите к сверке И-021. Свою недостачу нельзя подтвердить единолично даже при совмещении ролей. Откройте пример конфликта версий через карту и проверьте повторное подтверждение после сравнения.

### Основания и границы

- По [решению владельца C4](../specifications/APPROVALS.md#dev-042-c4--account-lifecycle) учётные записи, блокировка входа, назначение ролей и восстановление пароля относятся к системному администратору. В кабинете директора есть путь для случая, когда человека нет в списке. Приглашения, сообщения, пароли и реальные команды из прототипа не отправляются.
- [BUS-05, §§09 и 15](../specifications/BUS-05.md), [DEV-04.3](DEV-04.3.md), [DEV-05.1](DEV-05.1.md), локальные контракты `packages/contracts/src/access.ts`, проверка лимитов `apps/api/src/modules/access/delegation.ts`. DEV-04.2, DEV-04.3 и DEV-12.4 приняты по реестру. Роли ограничены организацией, объектами, бригадами и складами. Учитываются основания, срок, период, единица, более строгое ограничение и запрет. Для перемещения проверяются обе стороны.
- Макеты содержат примеры сотрудников, причин и дат. Лимиты и периоды не утверждены как значения по умолчанию. Поля и развилки в Figma используют фиксированные варианты. Новые маршруты могут начинаться с исходных демонстрационных данных. Журнал отражает историю доступа, отдельный раздел общего аудита не менялся.
- Ошибки загрузки, пустые состояния, отсутствие связи, потеря прав, ожидание ответа и конфликт версий открываются через карту без создания реальных ошибок. Автономная карта `.foundation-cache/director-settings/Settings.html` воспроизводит содержание и основные развилки локально. Точные макеты остаются в Figma.

### Проверка и состояние

| Что проверено | Ожидание | Результат | Чем проверено |
|---|---|---|---|
| Комплект 1.1 | 162 состояния в двух темах при ширине 1440 и 390 | 648 фреймов. Повторно сверены все четыре списка ID. | Figma Desktop, `audit-prototype.js`, `figma-ids.json` |
| Маршруты | 16 сценариев × 4 варианта | 64 цепочки проверены по связям прототипа. Все шаги на месте. | Чтение реакций в Figma |
| Переходы 1.1 | Цель существует, ширина совпадает, смена темы сохраняет состояние | Проверено 10 956 адресатов с учётом повторяющегося меню, включая 648 переключений темы. Нерабочих ссылок и переходов на себя не найдено. | `final-check.js` |
| Совместимость с 1.0 | Сохранить 48 фреймов и прежние связи | Сохранены 626 переходов. На 24 экранах настроек добавлены 48 кнопок входа. Остальные разделы не редактировались. | `verify-v1.js`, `entry-points.js`, повторное чтение в Figma |
| Компоновка | Контент помещается в контейнерах, шрифты доступны | Проверено 13 234 текстовых слоя в области содержимого. Пропавших шрифтов и выходов за проверенные границы не обнаружено. Визуально просмотрены 10 экранов. | Автоматическая проверка размеров и выборочный просмотр изображений из Figma |
| Права и примеры | 36 действий без финансов, четыре роли, причины и ограничения | 144 позиции, 12 полей причины. Примеры и ограничения прошли проверку. | `node check-data.mjs` |
| Отдельные состояния | Открываются по прямым ссылкам | 14 из 162 состояний относятся к отдельным примерам загрузки, ошибок и конфликта версий. Для них есть входы из карты. | Обход от списка сотрудников, карта экранов |
| Резервная копия | Читать содержимое сохранённого архива | Проверено чтение всех четырёх записей, включая `canvas.fig`. Повторный импорт не выполнялся. | Экспорт Figma Desktop, чтение архива Windows |
| Документация | Ссылки ведут к нужным ID, реестр читается | Все 648 ID в таблице совпадают с выгрузкой из редактора по порядку и вариантам. Проверены локальные пути, контрольные суммы, JSON и отсутствие ошибок в diff. | Node.js, `ConvertFrom-Json`, `git diff --check` |
| Приложение, CI | Вне объёма задачи | NOT_RUN | Изменения касаются только дизайна и отчётов |

После первой проверки убраны четыре перехода на себя в меню истории доступа. В двух состояниях ввода лимитов увеличен отступ между полями во всех четырёх вариантах. Проверка связей не заменяет ручное прохождение каждого действия. В автономной карте отдельно опробованы поиск, мобильный вид, тёмная тема и превышение лимита.

Локальные файлы находятся в `.foundation-cache/director-settings/` и не отслеживаются Git. Резервная копия всего документа `BUILD-CONTROL-settings-1.1-20261227.fig` занимает 17 719 459 байт. SHA-256 `7E47B6D0594BE92C5B119BB648CBD20D413D9A9D4F68D25455E6D9F17D817EEB`. Результаты проверки и контрольные суммы хранятся в `qa-results.json`. Для повторной проверки в исходном файле локальный плагин `code.js` содержит только проверку. Генерацию фреймов повторять не нужно.

Локальная ветка `codex/director-visual-05`, проверенный HEAD `9f49bd1fbdf8d19d8b8f1dc1138043dfc3129ade`, Windows, Figma Desktop, Node 24.24.0. Исходный код приложения, зависимости, сервер, данные и исходные спецификации не изменялись. В рабочей копии сохранились прежние изменения приложения. GitHub Actions и проверки приложения NOT_RUN. Доказательства относятся к дизайну, приёмка приложения и разрешение пилота из них не следуют. Публикации в Git, PR и слияния не было.

**Статус IN_REVIEW.** Проектирование завершено, приёмка владельцем ожидается. Figma Desktop предупреждала о задержке синхронизации. Проверку через подключение Figma ограничил лимит Starter. Доступность новых фреймов на другом устройстве не подтверждена. Следующий шаг — проверить открытие списка по ссылке после синхронизации и пройти с владельцем выдачу доступа, отзыв и проверку лимита.

## Настройки 1.0 · Исходный срез

26.12.2026 · Figma Desktop · 01 · Desktop. Локальная база codex/director-visual-05, 9f49bd1fbdf8d19d8b8f1dc1138043dfc3129ade. Отдельное разрешение владельца на добавление новых макетов. Синхронизация с облаком не подтверждена.

| Сценарий | 1440 светлая | 1440 тёмная | 390 светлая | 390 тёмная |
|---|---|---|---|---|
| Настройки | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-21074) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-23384) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25790) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26804) |
| Сотрудники и доступ | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-21290) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-23608) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25898) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26920) |
| Прораб №02 | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-21491) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-23817) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25991) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27021) |
| Полномочия | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-21679) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24013) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26071) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27109) |
| Исключения | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-21867) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24209) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26151) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27197) |
| Уведомления | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-22055) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24405) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26231) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27285) |
| Срочные события | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-22243) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24601) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26311) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27373) |
| Оформление | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-22416) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24782) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26376) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27446) |
| Профиль | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-22591) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-24965) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26443) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27521) |
| Разделы кабинета | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-22791) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25173) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26535) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27621) |
| Кладовщик | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-23008) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25398) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26644) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27738) |
| Бригадир | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-23196) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-25594) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-26724) | [Открыть](https://www.figma.com/design/kD3Gfl1narqxE67yn0EIYg/BUILD-CONTROL-DIR?node-id=199-27826) |

Проверьте «Сотрудники и доступ» → «Прораб №02» → «Полномочия прораба» → «Выход за полномочия» → «Стяжка пола». В «Оформлении» смените тему и откройте обзор стройки.

В Figma Desktop проверены 48 фреймов, 626 переходов, из них 256 в предыдущие разделы. Проверка адресатов, ширины, темы внешних переходов и границ описаний не выявила ошибок. Визуальная проверка выборочная. Прежние экраны не менялись, вход по ссылкам. Роли и правила показаны для ознакомления, изменение прав не моделировалось. Приложение и CI не проверялись. Приёмка ожидается. Далее проверить облачную синхронизацию и прототип с владельцем.

На момент среза 1.0 локальный плагин без сетевого доступа находился в `.foundation-cache/director-settings`. Для 1.1 точка входа обновлена, подробности приведены выше.
