# DEV-04.2 C4 — пакет итоговой приёмки (17.12.2026)

**Рекомендация: READY_FOR_OWNER_REVIEW для локального C4, с явно перечисленными ограничениями. Владелец ещё не принял пакет; DEV-04.2 IN_PROGRESS.** Merge, production и DEV-04.3 не разрешены.

## Основание

Проверенный parent `fb77f085cec06752f0f21c9228678b34d75b7923`, draft PR #17, база — неслитый PR #15. Сравнение `40ebf95...fb77f08` показало изменения только четырёх документов, исходники не изменялись после owner runtime PASS. Исторические проверки не повторялись без новой причины. Прочитаны AGENTS, PROJECT-STATE, DEV-PLAN, registry, APPROVALS, FAST-TRACK-01, актуальная спецификация и review. Дополнительно проверены local auth environment/runtime, admin QA bootstrap, HTTP facade, Better Auth config, password change service и SQL function; состав App Router и RU/KY auth/admin словари.

## Матрица приёмки

| Область | Подтверждение | Статус |
| --- | --- | --- |
| Сборки, типы, lint, i18n, supply-chain lock | Агентские проверки + owner fresh frozen install/Generate/API/Web build | PASS в ранее указанном scope/SHA |
| IAM и настоящие сессии | Owner PostgreSQL 1/1; issuance/use проверяют IAM, отказы неактивному membership | PASS |
| SystemAdmin | Отдельные sessions/cookie и assignment; authority не даёт business-object доступ | PASS для QA lifecycle |
| Восстановление | Одноразовый код, hash/digest, expiry/limits, атомарность и отзыв сессий | Owner PostgreSQL и HTTPS PASS; операторская production-процедура OPEN |
| Смена пароля/отзыв/logout | Проверка текущего пароля, session-bound CAS, rollback/audit/replay и admin command lock | Owner PostgreSQL/HTTPS PASS |
| Защита маршрутов | Exact Origin/JSON, allowlist facades, generic errors/no-store, native handler/signup не опубликованы | Статически подтверждено, HTTP негативные проверки PASS |
| Разделение БД | Проверки runtime/auth/identity grants, отсутствие прямого credential UPDATE у auth; fixed-schema SECURITY DEFINER function | Локальные grant/rollback assertions PASS; production ownership/grant review OPEN |
| RU/KY, темы, размеры | 24 HTTP + 72 HTTPS UI конфигурации, axe/keyboard/geometry, типографика DS Inter | PASS автоматизированного scope; это не human linguistic или pixel parity PASS |
| CI | #434/#435 на 7661723: 8/8 jobs, 131 success steps, 0 failed в каждом | PASS; 9 skipped — только artifact-recovery fallback |
| Default-disabled/local-only | Local auth отвергает production/non-loopback; admin-qa требует NODE_ENV=test, явный opt-in и disposable loopback DB | Код и owner disabled 404/opt-in 401 PASS |
| Production release | MFA/реальные TLS/edge/load/operator/deployment closure не выполнены | BLOCKED, production не принимается |

На момент начала этой проверки #436/#437 на документационном fb77f08 выполнялись; PASS для них не заявляется. Локальные runtime assertions выполнены владельцем, не агентом; в присланном выводе числовой exit code отдельно не напечатан. Подробности и ссылки: [owner PASS](DEV-04.2-C4-owner-pass-20261217.md), [QA и архив](DEV-04.2-C4-QA-20261217.md), [история](DEV-04.2.md).

## Открытые требования и разграничение scope

1. **C4 и полный DEV-04.2 — разные объёмы приёмки.** В deliverable DEV-04.2 указаны AUTH-01–04. App Router содержит login/admin, но отдельные gate/evidence для AUTH-03 Access Denied и AUTH-04 Offline/Sync в текущем auth-пакете не подтверждены. Это пробел покрытия, а не доказательство неисправности C4. Нельзя молча перенести эти требования в DEV-04.3/DEV-07 или объявить выполненными. Следующий план должен явно уточнить их реализацию и связь с RBAC/offline.
2. DEV-04.1 в registry — IN_PROGRESS, PR #15 не слит. Приёмка dependency не подменяется тем, что C4 был разрешён как отдельный пакет. Полный DEV-04.2 нельзя автоматически закрыть.
3. AUTH-01 Desktop отличается от сохранённого Figma reference: компактная одиночная карточка до 440px вместо двухпанельной композиции с формой 480px. Email/password соответствует утверждённому auth-контракту; финансовые слоганы источника не переносятся. Точная визуальная приёмка владельцем открыта. Реальная admin/recovery/password UI проверена функционально и axe, но отдельная ручная визуальная приёмка ещё не выполнена.
4. KY словари совпадают по ключам/ICU и отрендерены. Специализированные термины (например, «Системалык башкаруу», «Кампа башчысы», «Сессияларды жокко чыгаруу») требуют подтверждения владельца/носителя языка; автоматизированные проверки его не заменяют. Изменений словаря без подтверждения не вносилось.
5. Manual screen reader, Safari и физические мобильные устройства не проверены. Это сохраняемые открытые проверки, а не скрытый waiver.
6. 5 Moderate в dev-цепочке Prisma остаются после triage; production audit дал 0 advisories. Продукционный состав зависимостей и совместимое устранение dev findings ещё требуют проверки; новые overrides/обновления не вводились.
7. MFA локально не нужен по решению владельца; для system administrator перед production обязателен. Метод, enrollment, challenge/session boundary, recovery/removal и реальные тесты не спроектированы/не приняты. Операторская выдача recovery-кода, bootstrap/runbook, deployment roles/backup/DB grants, TLS/edge/multi-instance/load — отдельные открытые production gates.

## Решение, предлагаемое владельцу

Принять **технический локальный scope C4 с указанными ограничениями**, сохранить отсутствие production/merge-разрешения. Это не закрывает полный DEV-04.2, AUTH-03/04, dependency DEV-04.1 и перечисленные открытые требования. В случае подтверждения записать ровно этот объём в APPROVALS; до подтверждения статус остаётся READY_FOR_OWNER_REVIEW / IN_PROGRESS. После приёмки — согласовать конкретный остаток DEV-04.2; DEV-04.3 пока не начинать. Исходники Figma и исторические Evidence не изменялись.
