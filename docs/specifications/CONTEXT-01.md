# CONTEXT-01 — Persistent Development Context

15.12.2026. Owner authorized persistent recovery. Auxiliary process, not a new application task in the 43-task DAG. FAST-TRACK-01 remains active.

## Recovery

At the beginning of a new session or on «Продолжай разработку BUILD CONTROL»:

1. Read AGENTS.md. Check current main and active branch refs, HEAD, open PRs, CI by exact SHA and actual diff. If local access exists, check git status and remote without exposing credentials. Do not claim access to the owner's local copy from a connector.
2. Read docs/PROJECT-STATE.md, docs/DEV-PLAN.md, docs/tasks/registry.json, docs/specifications/APPROVALS.md and docs/specifications/FAST-TRACK-01.md from the active branch. Read applicable task context, specification, engineering policy and recent reviews.
3. Reconcile docs with real GitHub state. Distinguish branch head, PR merge checkout SHA, CI status and historical evidence. Do not turn NOT_RUN/BLOCKED into PASS. If active scope is ambiguous, resolve from approvals and PRs rather than guess.
4. Recover last accepted task, active package, branch/HEAD, PR, verified CI, completed work, outstanding gates, blockers and next authorized step. Report unavailable local-only evidence and environment limitations.
5. Continue the last authorized unfinished step independently through GitHub, without repeating accepted phases or demanding intermediate approval inside an approved batch. Do not bypass a package gate, invent business rules or expand scope. If a reference is unavailable, independent authorized work may proceed, but visual acceptance stays pending.

## Persistence

After a significant checkpoint, before ending a long session or on a blocker, update PROJECT-STATE; update registry only for verified changes and APPROVALS only for explicit owner decisions. Store detailed review in docs/reviews: exact tested SHA, CI run links/results, commands and exit codes, environment, remaining checks, evidence paths/checksums, known deviations and next step. Keep historical evidence immutable. For local-only archives record name, checksum and availability. Never include secrets.

Publish coherent fast-forward commits, verify current parent, no force push. A document may record verified parent SHA; report newly published SHA separately, avoiding self-referential commits. Fresh CI is a separate gate.

## Constraints and verification

Finance and DEV-TOOLING-01 PAUSED. Figma read-only, new Figma RU-only, application RU/KY, Light/Dark, desktop/mobile. Existing engineering rules and BUS-05 remain mandatory. No merge/deploy without explicit owner permission. Do not redirect to OpenCode.

User creates a new chat inside the project and sends the prompt in CODEX-START.txt. No automatic chat creation or guaranteed memory. The protocol requires GitHub access. Real cross-chat smoke remains NOT_RUN until a new user-created chat verifies recovery.

Check GitHub read-back, document references and diff, then CI for the new revision. No runtime/dependency/workflow change. Resume Package A after this auxiliary task.
