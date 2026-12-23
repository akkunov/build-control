# DEV-09.6 — проверка расхода бригады

ACCEPTED · fd344d4 · 23.12.2026 · codex/dev-09-6-consumption. База 30a3fc5940f70049397cbaa1f978a462a85370bd, принятие [DEV-09.5](DEV-09.5.md) записано в 2a06e8c. Итоговые SHA в чате и локальном checkpoint.txt.

В apps/api добавлены миграция 34, модуль consumption и проверки доступа. В packages/contracts и packages/api-client обновлён типизированный контракт. В apps/web/src/app/brigades бригадир указывает фактический расход при отчёте, прораб проверяет его отдельно от приёмки работ. Директор рассматривает подтверждённый перерасход. Возвраты и прямые передачи остаются для DEV-09.7.

Подсказка рассчитывается по закреплённой норме. Расход без нормы, превышение и повторное заявление требуют пояснения. Черновик не блокирует запас. Уточнение сохраняет блокировку, подтверждение наличия снимает её без списания. В пакетной проверке каждая строка выполняется в отдельной транзакции. Решение директора не меняет проводку.

| Проверка | Ожидание | Факт | Команда | Итог | Доказательство |
| --- | --- | --- | --- | --- | --- |
| OPS-14 | Частичное списание | Из 8 г списано 5 г, осталось 3 г | pnpm run test:auth:manual | PASS | scripts/director-demo.mjs, scripts/requests-browser.mjs, visual/OPS-14-* |
| AT-06/19/20/21/22/23/24 | Независимость приёмки, контроль остатков, исключений и повторов | Заявка на 999 осталась спорной. Из 20 подтверждённых при норме 2 превышение 18. После списания 38 остаток 247 из 285, заблокировано 110, свободно 137 | pnpm test:integration | PASS | apps/api/test/consumption.integration.ts |
| Пакет и конкуренция | Ошибка изолирована, повтор без двойного движения | Успех, конфликт версии, неверное количество, успех. Гонка подтверждений списала остаток один раз | pnpm test:integration | PASS | pnpm_test-integration.log |
| Целостность | Откат при сбое outbox, изоляция арендаторов и ролей | Проверено на PostgreSQL с 34 миграциями | pnpm test:integration | PASS | apps/api/test/consumption.integration.ts |

Windows, Node 24.24.0, pnpm 12.28.0. Lockfile без изменений. Локальные логи в .foundation-cache/dev096, итоговые коды в final.csv, контрольные суммы в sha256.csv.

- Пройдены pnpm install --offline --frozen-lockfile, db:generate, build, build:storybook, lint, typecheck, test, test:smoke, test:integration и node scripts/generate-access-client.mjs --check.
- Пройдены test:auth:e2e, test:access:e2e для четырёх ролей и test:auth:manual. Проверены формы бригадира и прораба, панель директора в RU/KY, обе темы, 390/768/1440 px, горизонтальное переполнение и axe в панели.
- Пройдены проверки i18n, design, fonts, controls, data-display, браузерные проверки компонентов, shell и auth. Для процесса overlay использован DPIUNAWARE.
- Контроль перед публикацией включает pnpm format:check, git diff --cached --check и Gitleaks по индексу. Git LFS fsck, Gitleaks по истории и контрольной фикстуре, pnpm audit --audit-level high прошли. В audit.json одно предупреждение low и пять moderate через @prisma/dev к @hono/node-server, hono и valibot.

Использованы локальные материалы DirectorQA98/crew114.js. Лимит Figma Starter помешал сверить последнюю облачную версию. Мобильные размеры проверены в Chromium, физический телефон — NOT_RUN. GitHub Actions — NOT_RUN по указанию владельца, публикация с [skip ci] без PR, слияния и развёртывания. Следующий шаг — приёмка владельцем.
