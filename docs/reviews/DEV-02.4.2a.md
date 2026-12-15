# DEV-02.4.2a — Overlay Chrome acceptance

15.12.2026. **ACCEPTED_WITH_DEVIATIONS** (owner selected option A). All 24 active variants accepted, not exact visual matches. Final overall visual QA remains planned.

Exact reviewed SHA c6b189b8619b6925eafba52427308e7bf5e40a35: [Foundation push #226](https://github.com/akkunov/build-control/actions/runs/49517667282) and [PR #227](https://github.com/akkunov/build-control/actions/runs/49517682017) success. Owner local Windows run Node 24.24.0, pnpm 12.28.0, Chrome 9/9, 0 fails/skips, 12.510 s, 48 PNG and commit.txt with exact SHA. Source archive DEV-02.4.2a-reference.zip SHA-256 855e0737724a78e48f56690a16fbf47372e24bca196b0b41487c97e69c87b728; candidate archive DEV-02.4.2a-Evidence-20261215-163855.zip SHA-256 ecf2eb88802d9c9365dec95774df2031690d9e698fd5cec80d5a24b432924cdd. Both local files, no raw binary uploaded to GitHub. 24 KY pixel comparisons and 24 RU PNG decode/coverage; source alpha composited over canvas tokens without resize. Geometry 24/24, exact pixels 0/24. Raw measurements and diff PNG retained locally. Changed pixels includes antialiasing; MAD is mean absolute RGB channel delta, range 0–255, not perceptual score.

| Node ID | Family | Theme | Density | State | Changed % | MAD |
| --- | --- | --- | --- | --- | ---: | ---: |
| 8:21020 | Header | Light | Desktop | Default | 12.40699 | 5.85496 |
| 8:21032 | Header | Light | Desktop | No close | 11.72805 | 5.78438 |
| 8:21036 | Header | Light | Mobile | Default | 17.05010 | 8.04605 |
| 8:21048 | Header | Light | Mobile | No close | 16.11708 | 7.94909 |
| 8:21064 | Header | Dark | Desktop | Default | 12.50000 | 7.05511 |
| 8:21076 | Header | Dark | Desktop | No close | 11.83036 | 6.97428 |
| 8:21080 | Header | Dark | Mobile | Default | 17.17791 | 9.69538 |
| 8:21092 | Header | Dark | Mobile | No close | 16.25767 | 9.58429 |
| 8:21110 | Footer | Light | Desktop | Default | 8.00223 | 4.59051 |
| 8:21123 | Footer | Light | Desktop | Loading | 11.79688 | 9.38222 |
| 8:21135 | Footer | Light | Desktop | Destructive | 10.89286 | 10.88177 |
| 8:21151 | Footer | Light | Desktop | Single | 5.39062 | 4.11490 |
| 8:21158 | Footer | Light | Mobile | Default | 3.35064 | 1.03005 |
| 8:21171 | Footer | Light | Mobile | Loading | 4.55403 | 1.51864 |
| 8:21183 | Footer | Light | Mobile | Destructive | 3.55710 | 1.31241 |
| 8:21199 | Footer | Light | Mobile | Single | 4.15389 | 2.01574 |
| 8:21222 | Footer | Dark | Desktop | Default | 8.04688 | 4.60910 |
| 8:21235 | Footer | Dark | Desktop | Loading | 11.81920 | 9.25151 |
| 8:21247 | Footer | Dark | Desktop | Destructive | 10.90402 | 10.37206 |
| 8:21263 | Footer | Dark | Desktop | Single | 5.39621 | 3.83867 |
| 8:21270 | Footer | Dark | Mobile | Default | 3.40373 | 1.14491 |
| 8:21283 | Footer | Dark | Mobile | Loading | 4.60713 | 1.63350 |
| 8:21295 | Footer | Dark | Mobile | Destructive | 3.60724 | 1.41939 |
| 8:21311 | Footer | Dark | Mobile | Single | 4.16028 | 2.01336 |

Qualitative findings: text rasterization/baselines, close icon and button edges, desktop footer button widths/loading and destructive styling. Root geometry matched. Two source Single action cross-theme duplicate groups retained as historical finding. No claim that all residuals are caused solely by text. Owner chose to defer refinement to combined visual QA. No financial scope, no Figma change, no merge.
