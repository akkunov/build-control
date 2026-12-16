# DEV-02.4.0 — Source Preflight REV-01

15.12.2026. Владелец подтвердил PASS_SCOPED_WITH_LIMITATIONS, архитектурные решения и переход к Overlay Foundation. Это не приёмка DEV-02.4 целиком. База main 5eec951fa9ef1ec289df0965b05c267ff7d757dd; предыдущий source map 5752dd89875ed65999eaef8825e95bde04489928 сохранён. [Исходный отчёт](DEV-02.4-PREFLIGHT.md), [карта 468 ID](DEV-02.4-overlay-map.json).

## Evidence

Hydrated nodes.json предоставлен владельцем: 112611961 bytes, SHA-256 362c9cf8c410f6fa66ddfb5bbd80e784ec3cf89e41d651befe30fdee37f270f7, 32024 уникальных узла. Scope 196 NEW, 16 REGRESSION_REQUIRED, 16 REUSE_EXISTING, 4 EXCLUDED_FINANCE, 236 DEFERRED. Root map classification сохранена. Ошибка промежуточного локального отчёта (16 Empty State вместо 8 Empty State + 8 Loading) исправлена; 8 Empty State No notifications/No tasks остаются отложенными, 4 Loading Blocking отложены. Reuse ID сверены с предыдущей картой:
- Loading: 9:51556 9:51561 9:51573 9:51578 9:51607 9:51612 9:51624 9:51629.
- Empty State: 9:51862 9:51879 9:51906 9:51923 9:51973 9:51990 9:52017 9:52034.

Исправленный рекурсивный проход: 228 roots, 3948 descendant nodes (1000 INSTANCE, 840 FRAME, 1148 VECTOR, 780 TEXT, 180 RECTANGLE), 0 missing child IDs, 0 parent mismatch. 122 уникальных mainComponentId — подмножество ранее проверенных 123 ссылок; 96/96 variable aliases с цепочками разрешены повторно, 9 text style IDs прежние. Direct child IDs по root map и components совпадают 228/228. 20 денежных строк/кандидатов (Confirmation 8, Drawer 4, Bottom Sheet 8) исключить из рабочих примеров, сохранив оригиналы Figma. Финансовые root ID 8:22262, 8:22393, 8:22572, 8:22703 вне PNG и реализации.

PNG: предыдущий локальный аудит шести архивов — 212/212 IDs, 218/218 SHA256SUMS entries, 204 distinct image blobs, 0 missing, ID/name/dimensions совпали. Не считать raw source raster React visual PASS.

| Archive (повторный экспорт) | SHA-256 |
| --- | --- |
| DEV-02.4_DS07_DARK_01(1).zip | 05e7f387870d50f3408ae4fa1c20a7cfcc95583ce7dd3122454579e6bce6d3dd |
| DEV-02.4_DS07_DARK_02(1).zip | e49590424de80f41fa9a4a21223a6fa5b77e8d582cf297524aaa11483f36be28 |
| DEV-02.4_DS07_LIGHT_01(1).zip | b151cecf3053ef06aa21fcae2a900ce16baab54ba6da5ecf78af372b18c0080b |
| DEV-02.4_DS07_LIGHT_02(1).zip | 49258e6fbcf83cc0edea4cd636ce9d5ad201bb041c138a9f4045599b9956d08d |
| DEV-02.4_DS09_DARK(1).zip | 6bb9d8fc41d185765608d0706e538884a6a070779f964cd59fbf3fd238ed1175 |
| DEV-02.4_DS09_LIGHT(1).zip | aa2080bb946bc5ad741a8506d5535c8c63bb9670e8be5474da6059a33390ad6b |

Локальный исправленный JSON DEV-02.4.0-source-preflight-audit-rev01.json, SHA-256 97ed74bac4ebc47b6296ed880c13434c9e3797d4d7fdc9bd4c25927c4c77d582; выдан владельцу в чате. Архивы и JSON не опубликованы в репозитории; статус repository evidence PARTIAL. Первичный FNV fingerprint для ошибочного набора reuse исторический и не используется как новый gate.

## Owner decision

Dimmed #0F1724 paint opacity 0.56 в обеих темах; Figma Light 143/255 alpha, Dark 255/255, Transparent alpha 0. Отделить семантику Scrim от Canvas (source variable surface/canvas, named scrim отсутствует). Не менять исходники Figma. Восемь вложенных Menu Item references допускаются как внутренняя композиция Popover, без отдельной публичной семьи.

## Limitations and handoff

Manual source label 01 - BUILD CONTROL - Authentication; File Key отсутствует. React visual/runtime/SSR/browser/a11y/CI на новом HEAD NOT_RUN; native validation не заявлена; AT-48 NOT_RUN_APP. Не использовать старые ошибочные ZIP как эталоны. [Контракт DEV-02.4.1](../specifications/DEV-02.4.1.md). Реализация и feasibility spike ещё NOT_STARTED. Merge не разрешён. 
