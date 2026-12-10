# BUILD CONTROL — AGENTS.md v1.1

## Контекст и порядок работы
- Одна задача за раз. Прочитай `docs/PROJECT-STATE.md`, `docs/specifications/APPROVALS.md` и `docs/tasks/context/<TASK>.md`. Если ID не задан, не начинай реализацию самовольно.
- Проверяй запись задачи и принятые зависимости в `docs/tasks/registry.json` целевым запросом; `docs/CONTEXT-MAP.md` указывает источники. Для DEV-00.1 обязательно полное `docs/tasks/DEV-00.1-CODEX.md`.
- `docs/architecture/ENGINEERING-POLICY.md` — обязательный полный стандарт; прочитай общие §§1–3, 6 и дополнительные §§4–5 по контракту задачи. `docs/TOKEN-POLICY.md` регулирует только объём контекста. При сомнении прочитай полный исходный раздел, а не угадывай.
- Истина: утверждения владельца и LC-F01/F02 > BUS-05 > LIFECYCLE-01 (эталон) > архитектурные предложения > Figma. Не изменяй исходники; не придумывай бизнес-правила. Финансы не подключать. Директор — контроль исключений. Простой каталог, полная периодическая инвентаризация, R01–R06.

## Неприкосновенные инженерные ограничения
- Один Next.js web, NestJS modular monolith, PostgreSQL, общий UI; domain независим от ORM/HTTP, UI независим от бизнес-модулей. Typed OpenAPI, strict TS, без обхода типизации. Точные стабильные версии и frozen lockfile; без force/peer ignore.
- Tenant + scope + actor из проверенной сессии, deny by default, server-side на чтении/записи/экспорте/файлах/повторе. Изоляция FK, независимость проверяющего; private attachments, no secrets.
- Decimal/NUMERIC и единицы; append-only ledger, no negative stock, без двойных holds/принятых сегментов. Резерв не движение; выдача в транзит не расход; возвратное имущество не расходуется. Расход, приёмка и отклонение независимы. Atomic facts/projections/audit/outbox, version/idempotency, стабильные блокировки; real PG rollback/races; LC-F01/F02 и восемь блокеров закрытия.
- Figma read-only export, существующие DS/ID и экраны сохранять. Figma RU-only, приложение RU/KY, Light/Dark, responsive, a11y и все состояния. Не выдумывать токены; без fake visual/native PASS. Offline — только черновики/кэш; окончательная команда сервером.

## Git, тесты и завершение
- Сначала status/branch/HEAD/remote, scope и критерии. Не затирай изменения пользователя, не делай destructive reset/clean/force push. Один узкий PR; merge/deploy/внешние изменения только по явному разрешению.
- Targeted tests в процессе; все обязательные gates из задачи, инженерной политики и применимого CI перед завершением. Не ослабляй тесты ради токенов. NOT_RUN/BLOCKED честно; модельный PASS не application PASS.
- Отчёт в `docs/reviews/<TASK>.md` по `docs/reviews/REPORT-TEMPLATE.md`; обнови текущую задачу в реестре и PROJECT-STATE фактами. Не помечай принятой без владельца. Краткая сводка в чат, полные доказательства на диске. Стоп после задачи; следующая — только после gate и приёмки.
- Отчёты и пользовательский UI на русском, код/коммиты на английском. Не перечитывай всё подряд; см. TOKEN-POLICY. При угрозе корректности расширяй контекст без лимита.
