# DEV-02.4.2c/d — Package A Decision implementation

Status: IMPLEMENTED_PENDING_QA. 15.12.2026. Parent 1986e095896fb81188fd989a229ceb974b5ef353; branch feat/dev-02-4-overlay-feedback, PR #11. Scope 8 Confirmation and 16 Alert Dialog variants; excluded four Confirm payment variants. Root map and FAST-TRACK-01 geometry reviewed; original PNG and descendant fidelity not verified in this session.

- Shared DecisionSurface uses native OverlaySurface, header/footer, existing icons, tokens and controls. Optional Footer button refs implement initial safe focus. No domain operations or automatic acceptance; pending guard, controlled close, explicit error retry. Rejection fixture uses native required Input and caller-owned value; this is not an approved domain validation rule.
- AlertDialog destructive requires cancel; info/warning/error single action. Role alertdialog; Confirmation role dialog. Both disable outside dismissal; Escape permitted when idle, blocked pending. Visual composition is provisional until raw Figma comparison.
- Test gate pnpm test:overlay:decision: SSR/hydration, RU/KY × Light/Dark × desktop/mobile × 1440/320, initial safe focus, required field, outside click, pending disabled/duplicate guards, error and retry, cancellation and restoration, axe, 48 PNG count. Focused screenshots record initial focus; final visual calibration may require neutral capture with separately tested focus. Existing Dialog test unchanged.
- Local formatter, lint, typecheck, browser execution NOT_RUN (locked dependencies unavailable). Full CI pending on publication; no runtime or visual PASS for 24 new variants. Previous Dialog runtime evidence remains valid at prior SHA only. Raw source PNG required for combined visual gate. No merge, Figma change, dependency or financial effect.

## Source refinement follow-up

Original PNGs restored; audit and historical Dialog measurements in [DEV-02.4.2-source-audit.md](DEV-02.4.2-source-audit.md). CI #264/#265 failed only formatting; exact CI formatter output applied 3b87fa5. Push #266 success (Decision 17/17, 48 PNG); PR #267 success. New candidate retains all gates and adds Package A artifact upload (best-effort; counts mandatory). New runtime and visual checks NOT_RUN at publication. No prior result overwritten.
