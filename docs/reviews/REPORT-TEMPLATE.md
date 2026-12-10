# <TASK> — review

- Status: IN_REVIEW / BLOCKED (PASS отдельных проверок не равен принятию задачи).
- Branch / base SHA / head SHA: фактические значения; после commit уточнить SHA в PR/чате, не создавать самоссылку в том же commit.
- Scope, changed paths, decisions/ADR, out-of-scope: коротко.
- Dependencies: принятие и ссылки на evidence.

| Gate / OPS / AT | Expected | Actual | Command / test path | Exit / status | Evidence |
|---|---|---|---|---|---|
| ... | ... | ... | ... | PASS / FAIL / NOT_RUN / N/A (причина) | ... |

Указать реальную среду, версии/lockfile (если менялись), безопасность, warnings/skips, source hashes, git diff --check и остаточные риски. Полные логи — отдельные локальные файлы/CI artifacts без секретов; ссылки и воспроизводимые команды здесь. Не подменять production evidence модельными проверками. Незакрытые обязательные gates — BLOCKED. PR только при разрешённом remote; merge/deploy не выполнять. Обновить реестр и PROJECT-STATE, следующий шаг только после приёмки.

## Compact chat report
```text
TASK: <ID>
STATUS: IN_REVIEW | BLOCKED
BRANCH / SHA: ...
CHANGES: ...
CHECKS: lint ...; typecheck ...; tests ...; build ...; task gates ...
OPS/AT: реальные evidence / NOT_RUN_APP
BLOCKERS / RISKS: ...
REPORT / PR: ...
NEXT: ... (после приёмки)
```
