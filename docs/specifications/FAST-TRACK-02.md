# FAST-TRACK-02 — Hybrid Development & Local QA

Owner approved 16.12.2026. Limited exception to DEV-TOOLING-01 PAUSED: one local QA runner and evidence assembly. No broader tooling automation, no financial operations, no Figma changes.

1. Assistant creates an isolated implementation branch and publishes a review candidate.
2. Owner pulls the branch in WebStorm, uses exact repository engines, installs lockfile dependencies and browser once, then runs `pnpm qa:shell`.
3. Runner writes a fresh temporary evidence directory containing report.json, per-step logs with SHA-256, and shell/manifest.json + screenshots if the browser suite succeeds. It refuses tracked edits or version mismatch, stops on first failure, does not run database migrations, and returns nonzero on failure. Untracked historical evidence is not deleted.
4. Return evidence directory as ZIP plus local SHA. Assistant verifies evidence integrity and checks remote Foundation CI. Do not treat local scoped PASS as full CI, visual acceptance, production authorization or merge approval.
5. Retain previous evidence unchanged. Only merge with explicit owner permission.

PowerShell, existing checkout:
```powershell
git fetch origin
git switch feat/dev-03-2-shell-refinement
git pull --ff-only
node -v
pnpm -v
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm qa:shell
```

Use the exact Evidence directory printed by the runner to archive it. Node 24.24.0 and pnpm 12.28.0 at this checkpoint.
