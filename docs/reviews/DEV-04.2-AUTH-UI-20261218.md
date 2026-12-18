# DEV-04.2 — AUTH-01 и ручной HTTPS QA, 18.12.2026

Статус: **IN_PROGRESS / TECHNICAL_GATE_PASS / OWNER_VISUAL_REVIEW_PENDING**. Ветка feat/dev-04-2-rev-01-better-auth, draft PR №17. Parent: 89db96893b235f9a42fdce00c97f694d84cef5d1. Визуальной приёмки и merge нет.

## Проблема и исправление

Упрощённое QA-оформление /login и /admin не соответствовало полноэкранному AUTH-01. Функциональные и axe-проверки не доказывали визуальное соответствие. По HTTP поля намеренно отключены для сохранения безопасного auth-контракта; пригодного для ручной проверки запуска HTTPS не было.

Восстановлены desktop split 640/800, фирменный знак, иллюстрация пяти зданий, карточка 480 px и мобильная форма без карточки с боковыми отступами 16 px, Inter, RU/KY, Light/Dark. Общий AuthFrame переиспользован обоими экранами; административный каталог после входа имеет отдельную широкую компоновку. Поля растянуты на доступную ширину через существующий DS parameter control-field-max-inline-size. Добавлены placeholders, показ/скрытие пароля, ошибки пустых полей и фокус первого невалидного поля. Иконки ошибки и показа пароля не перекрываются. Нативные select заменены компактными переключателями только на auth-экранах; остальные экраны сохраняют действующий контракт управления настройками.

Существующие HTTP guards и API security не отключены. Команда qa:auth генерирует Prisma, собирает web/API, создаёт одноразовую PostgreSQL на loopback и открывает два отдельных browser contexts с настоящими учётными записями сотрудника и администратора. Пароли случайные, заполняются в полях без submit и не сохраняются в файлах/логах. Точное SPKI-доверие применяется только к одноразовым сертификатам в тестовом Chromium; системный trust не меняется. См. [инструкцию](DEV-04.2-local-auth-QA.md).

## Источник и осознанные ограничения

Сверка выполнена с неизменёнными design/figma/assets/references/AUTH-01-desktop.png и AUTH-01-mobile.png и предоставленными владельцем изображениями. Использованы существующие DS tokens, без правок Figma или финансового модуля. Репозиторный экспорт использует синий primary, отличающийся от фиолетового на более старом скриншоте владельца. Пиксельное совпадение со всеми версиями не заявляется.

Поле оставлено «Электронная почта»: существующий backend не поддерживает телефонный вход. Финансовая строка и обещания платежей из старого hero не добавлены при PAUSED финансовом модуле. Это сохранение утверждённых бизнес-ограничений, а не полное текстовое воспроизведение старых изображений. Кыргызский текст остаётся предложением для проверки владельцем.

## Проверки

- Prisma Generate, API typecheck/build, общий typecheck/test/build — PASS локально.
- Последовательные Web build, auth HTTP preview 24 конфигурации, настоящий HTTPS proxy preference test, production smoke и i18n browser — PASS после восстановления подключения.
- Последние format/lint — PASS; на проверенном source SHA общий CI также подтвердил frozen install, format/lint/typecheck/test/build, secret scan, dependency audit и общие browser regressions.
- Существующая HTTP fail-closed защита: disabled credentials и отсутствие auth requests во всех 24 конфигурациях; axe/keyboard/геометрия PASS.
- Локальный PostgreSQL остаётся BLOCKED_ENV (restricted token 87/3; Docker daemon недоступен), но проверка реально выполнена на CI: миграции/noop, PostgreSQL invariants, 84 HTTPS UI-конфигурации, auth/security regression и manual stand employee/admin login, password visibility, logout — PASS. Это результат настоящего приложения/БД, без mocked sessions.
- Взаимное наложение build и browser QA ранее вызвало отсутствие .next/BUILD_ID; после восстановления проверки повторены последовательно и прошли. Ошибки в промежуточных логах сохранены в истории gate-results.json.
- Fresh frozen install здесь не выполнен из-за sandbox lock; использованы ранее установленные pinned dependencies. CI обязан выполнить frozen install самостоятельно.

## Evidence и следующий шаг

[История запусков](assets/DEV-04.2/AUTH-UI-20261218/gate-results.json), [SHA-256 и размеры 24 PNG](assets/DEV-04.2/AUTH-UI-20261218/screenshots.json). Сохранены все 24 скриншота HTTP preview; они показывают заблокированные поля по контракту и не являются доказательством HTTPS login.

![Desktop login, light](assets/DEV-04.2/AUTH-UI-20261218/login-ru-light-1440.png)

![Mobile login, dark](assets/DEV-04.2/AUTH-UI-20261218/login-ru-dark-390.png)

Проверенный source SHA `1baf34b23c971e3a7907e7a9c6c9b5e93711393b`; [Foundation CI 9/9 PASS](https://github.com/akkunov/build-control/actions/runs/50216048111). [CI metadata](assets/DEV-04.2/AUTH-UI-20261218/ci-results.json), [полный auth-qa log](assets/DEV-04.2/AUTH-UI-20261218/auth-qa-ci.log), [архив CI screenshots](https://github.com/akkunov/build-control/actions/runs/50216048111/artifacts/17192075736). Получить архив в локальный sandbox для дополнительного просмотра не удалось из-за ошибки TLS в Invoke-WebRequest; скриншоты доступны в GitHub artifact. Локальные HTTP desktop/mobile изображения были просмотрены до публикации. Не подменять визуальную приёмку одним a11y PASS.

Следующий шаг — визуальная приёмка владельцем и проверка KY терминологии. DEV-04.2 остаётся IN_PROGRESS; DEV-04.3 и merge не выполнять. MFA администратора перед production обязательно. Последующая фиксация этого отчёта меняет только документацию/evidence; исходники runtime/UI соответствуют указанному проверенному SHA.
