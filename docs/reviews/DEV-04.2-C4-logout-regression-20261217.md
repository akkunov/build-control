# DEV-04.2 C4 — исправление logout regression (17.12.2026)

Статус: IN_PROGRESS, повтор настоящего runtime gate ожидается. Parent `55ce02001249b2863901d658d06733961a9f5f6b`, draft PR #17, без merge.

Источник: [Вставленный Markdown(20261217-084641).md](https://chatgpt.com/library?file_id=libfile_b32396aa7ce4819195c44517660936bc&account_id=personal), 11 349 байт. Это выполнение владельцем, не новый агентский runtime PASS.

17.12.2026 owner QA на 55ce020: fresh frozen install, Prisma Generate, API/Web builds и восемь миграций + повтор no-op PASS, disposable cleanup PASS. test:auth:e2e FAIL в PostgreSQL assertion 401 != 200 до HTTPS. Найдена ошибка регрессии: membership уже деактивирован до ожидания 200. Кандидат переносит проверку сохранения активной сессии перед деактивацией, после неё требует 401; дополнительно проверяет отсутствие Set-Cookie и сохранение DB session на отклонённом logout. Runtime нового кандидата NOT_RUN; C4 IN_PROGRESS, merge не разрешён.

## Причина и исправление

В исходном PostgreSQL тесте membershipA переведён в isActive:false, после чего session правильно возвращает 401. Следующая регрессия malformed logout ошибочно ожидала 200 той же сессии без восстановления membership. Вывод владельца: dist-test/test/postgres.integration.js:373, actual 401 / expected 200. Backend в этом исправлении не меняется.

Проверка malformed logout на активной сессии выполняется до deactivation: 400, нет Set-Cookie, DB session count=1, session=200. После deactivation снова требуются 400 для malformed logout, count=1 и session=401; корректный logout должен удалить сессию, count=0, replay=401. Это сохраняет deny-by-default и расширяет негативное покрытие, не включает неактивный membership ради теста.

| Gate | Результат |
| --- | --- |
| Owner frozen install / Generate / API build / Web build | PASS на 55ce020 |
| Owner 8 миграций / повтор no-op | PASS |
| Owner PostgreSQL integration | FAIL, неверное ожидаемое значение теста |
| Owner HTTPS browser / новые 72 UI конфигурации | NOT_RUN, выполнение остановилось раньше |
| Owner disposable container/network/volume cleanup | PASS |
| Targeted Prettier / ESLint / TypeScript test project | PASS на исправлении, exit 0 |
| Исправленный PostgreSQL / HTTPS runtime | NOT_RUN в sandbox; требуется повтор владельцем |

Исторические Evidence не изменены. Frozen-install блокер снят именно выполнением владельца; ограничение sandbox агента не изменилось. Production/MFA/operator/visual acceptance/CI gates остаются открытыми. Следующий шаг — выполнить test:auth:e2e на новой ревизии; после успешного PostgreSQL harness перейдёт к настоящим HTTPS browser-проверкам. Финансы и DEV-TOOLING-01 PAUSED.
