# DEV-02.2 — интерактивные Controls

База — принятый DEV-02.1a и прошедший CI `main` на `e5acdc4419dd9068a286b5b66a9b5eafb69e75f3`. В пределах задачи реализуются Button, IconButton, Input, Select, Checkbox, Radio/RadioGroup, Switch. Application Shell, Overlay, Data Display и бизнес-модули остаются за пределами работы.

## Источник и API

- AUTH DS-05, корень `8:3025`. Карта [388 вариантов](../reviews/DEV-02.2-figma-map.json) связывает компонент, набор, режим, типизированные props, CSS-состояние, слои, bindings и Storybook. Источник не модифицируется.
- `@build-control/ui` предоставляет нативные элементы, CSS Modules, refs, типизированные события и локализуемые подписи от вызывающего кода. Inter 4.1, типографика и semantic tokens приходят из действующего Foundation.
- Button по умолчанию имеет type=button, поддерживает submit/reset, отключает нативную активацию при loading и сохраняет размеры. IconButton требует доступное имя. Hover, pressed и focus работают через CSS и реальное взаимодействие.
- Input и Select объединяют label, help, error и уникальные ID. Select использует HTML single select, прогрессивно оформляет `::picker(select)` и сохраняет системную панель в браузерах без поддержки. ReadOnly Select требует управляемое значение. Нативный picker управляет фокусом, Escape, стрелками и формой.
- Checkbox использует DOM `indeterminate`, RadioGroup — fieldset/legend с нативными радио одного name, Switch — checkbox с ролью switch. Иконки и индикаторы считаются декоративными, доступные имена берутся из подписей.
- Storybook содержит Playground, матрицы семейств, оба density, текущие globals языка, темы и viewport. Состояния взаимодействия подтверждаются браузерными событиями.

## Gate

В дополнение к действующему Foundation CI проверяются генерация карты, типовые негативные сценарии, controlled/uncontrolled, формы, клавиатура, loading/disabled, picker и возврат фокуса, SSR/hydration, контраст, target size, forced colors, переносы, reduced motion и 20 сочетаний RU/KY × Light/Dark × пять ширин. Восемь снимков служат доказательством браузерного рендера. Production AT-48 остаётся `NOT_RUN_APP`. Владелец принял DEV-02.2 в объёме, зафиксированном в [Visual QA](../reviews/DEV-02.2-VISUAL-QA.md).
