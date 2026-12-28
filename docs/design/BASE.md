# Общий файл · Дизайн-система и авторизация

[Все кабинеты](README.md) · [Контрольные версии](VERSIONS.md) · [Как разделили файлы](../reviews/DIRECTOR-DIR-01.md)

Рабочий файл называется «BUILD CONTROL — Modern Enterprise UI/UX v1.0» без суффикса роли. В нём хранятся общие материалы. Рабочие экраны директора, прораба и бригадира находятся соответственно в DIR, eng и BRG.

## Вход и общие состояния

| Группа | Основа | Компьютер | Телефон |
|---|---|---|---|
| AUTH-01 · Вход | [Компонент](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-35942) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-36177) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-36678) |
| AUTH-02 · Состояния входа | [Компонент](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-36931) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-39008) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-42733) |
| AUTH-03 · Отказ в доступе | [Компонент](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=35-44722) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=35-44893) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=35-45106) |
| AUTH-04 · Нет связи и очередь | [Компонент](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=36-45319) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=36-49300) | [Открыть](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=36-52441) |

## Дизайн-система

- [DS-01 и DS-02 · Базовые стили и типографика](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-79)
- [DS-03 · Сетки и отступы](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-208)
- [Компьютер](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-293)
- [Телефон](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-294)
- [Планшет](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=12-295)
- [DS-04 · Иконки](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=17-3761)
- [DS-05 · Поля и элементы управления](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=20-6000)
- [Проверка DS-05](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=20-12283)
- [DS-06 · Отображение данных](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=21-14506)
- [Проверка DS-06](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=21-20849)
- [DS-07 · Диалоги и панели](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=22-23988)
- [Проверка DS-07](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=22-34127)
- [DS-08 · Навигация и оболочка](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=23-37471)
- [Проверка DS-08](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=23-48874)
- [DS-09 · Системные состояния](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=24-53514)
- [Проверка DS-09](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=24-60059)
- [DS-10 · Темы](https://www.figma.com/design/8nFkMjwsxsNKbEZ0WgTU5j/BUILD-CONTROL?node-id=34-35680)

В ролевых файлах есть локальные компоненты и меню. Для продолжения используйте компоненты нужной роли. Проверяйте новый экран рядом с его соседями на обеих ширинах, в светлой и тёмной теме. Сохранение версий не публикует библиотеку компонентов.
