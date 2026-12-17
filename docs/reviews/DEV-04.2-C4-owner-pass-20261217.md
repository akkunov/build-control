# DEV-04.2 C4 — owner runtime PASS, 17.12.2026

Проверенный SHA: `40ebf955698dd4f4ff6617782d42e6628c13ea99`, draft PR #17. Источник — вывод владельца в текущем чате, запуск `pnpm test:auth:e2e` в `D:\build-control-c4-qa55ce`, Node 24.24.0. Это подтверждение выполнения владельцем, не новый запуск агентом. Исходный текст содержит Markdown-экранирование; raw-файл и SHA-256 не предоставлены, их проверка не заявляется.

17.12.2026: owner runtime gate PASS на 40ebf955698dd4f4ff6617782d42e6628c13ea99. Восемь миграций и повтор no-op PASS; PostgreSQL integration 1/1 (70504.6811 ms; suite 71521.1253 ms), admin/business HTTPS regression и 72 RU/KY × theme × viewport UI конфигурации PASS. Disabled auth 404 / opt-in anonymous 401; live/ready 200/200 до остановки БД, 200/503 после; disposable container/network/volume cleanup PASS. Источник — предоставленный владельцем вывод консоли, не агентский повтор; числовой exit code явно не выведен. CI #432/#433 FAIL на том же SHA. C4 LOCAL_PASS для проверенного scope, полный DEV-04.2 IN_PROGRESS, финальная visual/KY приёмка и production gates открыты; no merge.

| Проверка | Наблюдаемый результат |
| --- | --- |
| Точная ревизия | git switch --detach 40ebf95, HEAD подтверждён выводом |
| PostgreSQL / миграции | Docker Healthy; все 8 migration.sql применены, повторный deploy — no pending migrations |
| Real PostgreSQL regression | 1/1 PASS, 0 failed/skipped; owner connection, rollback, runtime denied write, IAM constraints/roles, profiles/IAM resolution, auth grants, реальные сессии, Nest HTTP/throttle, admin isolation/revocation, password change, identity administration/recovery |
| Исправление malformed logout | Интеграционный тест, содержащий отдельные active/deactivated проверки, завершился PASS; прежний FAIL 401 != 200 сохранён в предыдущем отчёте |
| Admin HTTPS UI | admin-anonymous, admin-recovery, admin-authenticated — по 12 конфигураций, 36 суммарно, axe/keyboard/geometry PASS |
| Admin HTTPS lifecycle | session isolation, create, roles, logout, recovery, revoke, deactivate и replay PASS |
| Business HTTPS UI | business-anonymous, business-authenticated, business-password — по 12 конфигураций, 36 суммарно, axe/keyboard/geometry PASS |
| Business HTTPS lifecycle | anonymous, wrong password, login, secure cookie, reload, logout, revoke-all, password change и replay PASS |
| Default-disabled runtime | auth disabled 404; local opt-in anonymous 401 |
| Health | до остановки БД live/ready=200/200; после ready=503, live=200; WARN readiness ожидаем и не является падением теста |
| Cleanup | PostgreSQL остановлен; container, network и volume удалены |
| Exit code | Число явно не напечатано; полный показанный путь дошёл до cleanup без ошибки. PASS относится к наблюдаемым assertions и сообщениям harness |

Frozen install, Prisma Generate и API/Web builds ранее подтверждены владельцем на 55ce020; между ним и 40ebf95 изменены только тест и документация. Отдельный свежий прогон этих команд на 40ebf95 не заявляется. Агентские format/lint/test-typecheck исправления — PASS, см. предыдущий regression report.

[CI #432](https://github.com/akkunov/build-control/actions/runs/50013838745) и [#433](https://github.com/akkunov/build-control/actions/runs/50013848061) на 40ebf95 — завершённые FAIL. Ранее billing/spending-limit блокер подтверждён через браузер для #429; причина #432/#433 отдельно не подтверждена. Успешный локальный runtime не заменяет remote gate. Свежий CI для документационного commit проверяется отдельно; документ фиксирует проверенный parent, опубликованный SHA указан в PR/чате.

## Статус и следующий шаг

C4 runtime LOCAL_PASS в перечисленном scope. Это не owner acceptance всего DEV-04.2, не Figma pixel-perfect, не полная tenant/object авторизация DEV-04.3 и не production AT-01–48 PASS. Остаются: успешный CI, итоговая visual/KY/ручная доступностная приёмка, deployment closure и 5 dev Moderate advisories, операторская выдача recovery-кодов/DB grants review/TLS/edge/load, метод и recovery MFA системного администратора до production. Локальный режим без MFA утверждён. Финансы и DEV-TOOLING-01 PAUSED, Figma read-only. Следующий шаг — итоговая приёмка auth scope и закрытие обязательных gates; DEV-04.3 не начат. Merge/deploy не выполнялись.
