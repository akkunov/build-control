# DEV-03.2 — Package A checkpoint

Status: PARTIAL_NATIVE_AUDIT. Baseline main 9fd3a0a38997130f6db19c8291b669cbf288452a; Foundation CI #341 success. Owner approved refinement without merge.

## Native measurements

Read-only DS08 file 8nFkMjwsxsNKbEZ0WgTU5j, node 23:48304: header 1368×64, horizontal padding 24, vertical padding 8, gap 12, icon controls 40×40 radius 8, icons 20×20, search 320×40, role Inter Regular 14/20, avatar 32×32. Node 23:48211: collapsed sidebar 72×960, padding horizontal 12 vertical 16, gap 8, rail items 48×48 radius 8, icons 24×24.

Dark native resolved colors: surface #17212E, border #35465B, control border #8193A9, secondary text #B8C6D8, active surface #1C3356, active text #93C5FD, brand #2563EB. Map to existing semantic tokens before changing CSS.

Historical native evidence DEV-03.1-ds08-native.json retained: expanded director 23:49897 sidebar 224×960, brand 198×36, nav rows 198×36 or 40, account 198×36, header 1216×64. Mobile director 23:50071 header 390×82, bottom navigation 390×70. Historical geometry is not a fresh live measurement.

## Limitations and decisions

Figma Starter MCP quota exhausted before expanded/mobile detail read. No Figma mutation. Preserve accessible target sizes and wrapping; do not blindly reduce interactive targets to reference row heights. Finance excluded under BUS-05. Search/profile/notifications preview-only. Exact parity, React implementation and regression tests NOT_RUN. Next: inspect React source, map semantic tokens, implement shared shell and compact preferences with existing components; verify all existing configurations and add targeted tests. No merge.
