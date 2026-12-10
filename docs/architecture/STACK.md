# Матрица версий · 10.12.2026

Публичные источники проверены 10.12.2026, но кэш GitHub и npm различается. Не является lockfile или доказательством совместной сборки. Стартовая линия ниже — proposal, DEV-00.1 разрешает точные stable pins и фиксирует результаты. При несовместимости не использовать --force, prerelease, overrides без ADR.

| Пакет | Наблюдение источников | Выбор / gate |
|---|---|---|
| Node.js | 26 LTS; 26.15.0 от 09.12 | 26.15.0 кандидат, проверить все engines; если блокер — поддерживаемый 24 LTS с ADR |
| next | GitHub 16.5.0, registry snapshot 16.4.6 | 16.x newest patched stable registry, подтвердить security advisories |
| react, react-dom | GitHub 19.3.1 | одинаковые exact stable 19.x, совместимые с Next и Storybook |
| typescript | npm 7.0.2, старый GitHub snapshot 6.0.3 | 7.x только если Nest/Prisma/ESLint/Storybook поддерживают, иначе compatible stable 6.x и ADR |
| @nestjs/core/common/platform-express | GitHub snapshot 11.1.28, не свежий | согласованный stable 11.x; проверить peer; 12 не утверждён |
| PostgreSQL | 19.0 GA 19.11; 18.7 поддерживается | 18.7, последующие security minor; не 19 без compatibility check |
| prisma, @prisma/client, @prisma/adapter-pg, pg | ORM 7 supported; документы 8 различаются (RC vs GA PostgreSQL), новый API | stable 7.x matched packages (7.10.0 наблюдаемая линия), 8 не подключать автоматически; проверить поддержку runtime/DB, raw locks, interactive transactions, migration |
| pnpm | официальная current line 12; snapshots 12.11.2/12.28.0 | newest stable 12.x совместимый с Node, packageManager exact |
| turbo | GitHub 2.10.8 устаревший; npm виден 2.11.x | stable 2.x, lockfile/CI |
| storybook, @storybook/react-vite | официальный релиз 11, org npm 11.0.3 | stable 11.x совместимые peers при DEV-02; fallback поддерживаемая линия с ADR |
| vitest | GitHub 4.1.10 stale | latest compatible stable 4.x/актуальная линия после registry check |
| @playwright/test | GitHub 1.62.1 stale, alpha 1.66 не стабильная | stable 1.x, browser binaries pin via lock |
| ESLint, typescript-eslint, prettier | точные версии не подтверждены | выбрать совместимый stable набор; flat config, no next lint |
| TanStack Query/Table, RHF, Zod, next-intl, Lucide, headless primitives | не устанавливаются до нужной задачи | stable versions at introduction, document engines/peers/licence |

Источники: https://nodejs.org/en/about/previous-releases ; https://nodejs.org/en/blog/release ; https://github.com/vercel/next.js/releases/latest ; https://registry.npmjs.org/next/latest ; https://nextjs.org/support-policy ; https://github.com/react/react/releases/latest ; https://www.npmjs.com/package/typescript ; https://github.com/nestjs/nest/releases ; https://www.postgresql.org/support/versioning/ ; https://www.prisma.io/docs/orm/release-status ; https://www.prisma.io/docs/orm/v7/reference/system-requirements ; https://www.prisma.io/changelog/2026-12-04 ; https://github.com/pnpm/pnpm/blob/main/pnpm/docs/installation.md ; https://github.com/pnpm/pnpm/releases ; https://github.com/vercel/turborepo/releases ; https://storybook.js.org/releases/11.0 ; https://www.npmjs.com/org/storybook ; https://github.com/vitest-dev/vitest/releases ; https://github.com/microsoft/playwright/releases ; https://nextjs.org/docs/app/getting-started/installation .

## Исполнимый registry preflight (PowerShell; `npm view` только читает metadata)
```powershell
node --version
npm --version
git --version
docker compose version
$packages = @('next','react','react-dom','typescript','@nestjs/core','@nestjs/common','@nestjs/platform-express','@nestjs/cli','prisma','@prisma/client','@prisma/adapter-pg','pg','pnpm','turbo','eslint','eslint-config-next','typescript-eslint','prettier','vitest','@playwright/test','storybook','@storybook/react-vite')
foreach ($p in $packages) {
  Write-Host "=== $p ==="
  npm view $p dist-tags --json
  if ($LASTEXITCODE -ne 0) { throw "Registry lookup failed: $p" }
  npm view "${p}@latest" version engines peerDependencies --json
  if ($LASTEXITCODE -ne 0) { throw "Metadata lookup failed: $p" }
}
# Отдельно получать metadata выбранных точных версий, особенно Prisma 7:
npm view prisma@7 version engines --json
npm view @prisma/client@7 version engines peerDependencies --json
npm view @prisma/adapter-pg@7 version engines peerDependencies --json
```
Проверить `npm view <pkg>@<selected-exact> version engines peerDependencies deprecated --json`, release notes, security advisories; сохранить exact versions + UTC date + sources в `docs/architecture/VERSIONS-LOCK.md`. React pair и Nest packages согласованы; Prisma CLI/client/adapter одной compatible 7.x линии; проверить Node native engines. `pnpm install --frozen-lockfile` в чистом checkout, `pnpm why`, audit, lint/typecheck/build/test, DB integration. Lockfile единственный, pin Node `.node-version`, `engines`, `packageManager`, container image exact tag/digest. Не ставить глобальный latest без пина; `npm install -g pnpm@<verified>` или approved local manager. Не устанавливать пока лишние пакеты.
