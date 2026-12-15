import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { freeLoopbackPort } from "./process.mjs";
import {
  geometry,
  badgeProgressVariants,
  cardVariants,
  dataTableReadyVariants,
  feedbackVariants,
  loadingVariants,
  mobileRecordVariants,
  paginationVariants,
  source,
  tableVariants,
  variants,
} from "./data-display-calibration-source.mjs";
function inspect(root, options = {}) {
  const rect = (el) => el.getBoundingClientRect();
  const size = (el) => ({ width: rect(el).width, height: rect(el).height });
  const box = (el) => ({
    ...size(el),
    x: rect(el).x - rect(root).x,
    y: rect(el).y - rect(root).y,
  });
  const slot = document.getElementById("slot");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  let node;
  while ((node = walker.nextNode())) {
    const style = getComputedStyle(node.parentElement);
    if (
      !node.nodeValue.trim() ||
      style.visibility === "hidden" ||
      style.display === "none"
    )
      continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lineCount = range.getClientRects().length;
    if (lineCount)
      texts.push({
        text: node.nodeValue.trim(),
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        color: style.color,
        lineCount,
        x: range.getBoundingClientRect().x - rect(root).x,
        y: range.getBoundingClientRect().y - rect(root).y,
        width: range.getBoundingClientRect().width,
        height: range.getBoundingClientRect().height,
      });
  }
  const track = root.querySelector('[role="progressbar"]');
  const progressExtras = {};
  if (options.badgeProgress && track) {
    const fill = track.firstElementChild;
    const ariaValueMin = track.getAttribute("aria-valuemin");
    const ariaValueMax = track.getAttribute("aria-valuemax");
    const labelId = track.getAttribute("aria-labelledby");
    const labelText = labelId
      ? document.getElementById(labelId)?.textContent
      : null;
    const name = track.getAttribute("aria-label") || labelText;
    progressExtras.fillColor = fill
      ? getComputedStyle(fill).backgroundColor
      : null;
    if (ariaValueMin !== null)
      progressExtras.ariaValueMin = Number(ariaValueMin);
    if (ariaValueMax !== null)
      progressExtras.ariaValueMax = Number(ariaValueMax);
    if (name) progressExtras.name = name;
  }
  const progress = track
    ? {
        trackWidth: rect(track).width,
        fillWidth: rect(track.firstElementChild).width,
        ariaValueNow: Number(track.getAttribute("aria-valuenow")),
        ...box(track),
        radius: getComputedStyle(track).borderRadius,
        color: getComputedStyle(track).backgroundColor,
        ...progressExtras,
      }
    : null;
  const current = root.querySelector("[aria-live]");
  const steps = current?.parentElement;
  const buttons = Array.from(root.querySelectorAll("button"));
  const stepsStyle = steps && getComputedStyle(steps);
  const labelRange = document.createRange();
  if (current) labelRange.selectNodeContents(current);
  const labelLines = current ? Array.from(labelRange.getClientRects()) : [];
  let labelWidth = 0;
  if (current) {
    const initial = current.style.whiteSpace;
    current.style.whiteSpace = "nowrap";
    labelWidth = labelRange.getBoundingClientRect().width;
    current.style.whiteSpace = initial;
  }
  return {
    box: size(root),
    parent: size(slot.parentElement),
    slot: size(slot),
    background: getComputedStyle(root).backgroundColor,
    underlay: getComputedStyle(slot.parentElement).backgroundColor,
    hover: root.matches(":hover"),
    data: { ...root.dataset },
    texts,
    progress,
    pagination: current?.getAttribute("aria-current")
      ? current.textContent
      : undefined,
    steps: steps && {
      ...box(steps),
      wrap: stepsStyle.flexWrap,
      gap: parseFloat(stepsStyle.columnGap),
      label: box(current),
      labelWidth,
      labelLines: labelLines.length,
      labelFits: labelLines.every(
        (line) =>
          line.left >= rect(current).left - 0.5 &&
          line.right <= rect(current).right + 0.5,
      ),
      buttons: buttons.map(box),
      minWidth:
        buttons.reduce((sum, button) => sum + rect(button).width, 0) +
        labelWidth +
        2 * parseFloat(stepsStyle.columnGap),
    },
    ...(options.pagination && {
      paginationAria: {
        navigation: root.getAttribute("aria-label"),
        current: current?.getAttribute("aria-current") ?? null,
        live: current?.getAttribute("aria-live") ?? null,
        buttonNames: buttons.map((button) => button.getAttribute("aria-label")),
        overflow: root.scrollWidth > root.clientWidth + 1,
      },
    }),
    disabledButtons: buttons.map((b) => b.disabled),
    cells: Array.from(root.querySelectorAll("td, th"), box),
    icons: Array.from(root.querySelectorAll("svg"), (icon) => ({
      ...box(icon),
      color: getComputedStyle(icon).color,
      stroke: getComputedStyle(icon).stroke,
    })),
    padding: getComputedStyle(root).padding,
  };
}

async function checkPagination(page) {
  const results = [];
  const cases = [
    { state: "First", page: 1, totalItems: 120 },
    { state: "Middle", page: 6, totalItems: 120 },
    { state: "Last", page: 12, totalItems: 120 },
    { state: "Empty", page: 1, totalItems: 0 },
    {
      state: "Long",
      page: 123456789012345,
      totalItems: Number.MAX_SAFE_INTEGER,
    },
  ];
  for (const language of ["ru", "ky"])
    for (const theme of ["light", "dark"])
      for (const density of ["desktop", "mobile"]) {
        await page.setViewportSize({
          width: density === "mobile" ? 390 : 1440,
          height: 1200,
        });
        for (const width of [131, 137])
          for (const withSelect of [false, true])
            for (const scenario of cases) {
              const input = {
                language,
                theme,
                density,
                width,
                withSelect,
                ...scenario,
              };
              const context = Object.values(input).join("/");
              const probe = await page.evaluateHandle(async (options) => {
                const mod =
                  await import("/src/data-display-calibration.fixture.tsx");
                const result = await mod.mountPaginationProbe(options);
                await document.fonts.ready;
                return result;
              }, input);
              try {
                const { navigation, previous, next, pageSize, empty } =
                  await probe.evaluate(({ labels }) => labels);
                const nav = page.getByRole("navigation", { name: navigation });
                const prev = nav.getByRole("button", {
                  name: previous,
                  exact: true,
                });
                const forward = nav.getByRole("button", {
                  name: next,
                  exact: true,
                });
                const select = nav.getByRole("combobox", { name: pageSize });
                const actual = await nav.evaluate(inspect);
                const { steps } = actual;
                const total = Math.ceil(input.totalItems / 10);
                const expected = total ? `${input.page} / ${total}` : empty;
                assert.equal(
                  await nav.locator("[aria-live]").textContent(),
                  expected,
                  context,
                );
                assert.equal(
                  await nav.locator('[aria-current="page"]').count(),
                  Number(total > 0),
                  context,
                );
                assert.deepEqual(
                  actual.disabledButtons,
                  [input.page <= 1, input.page >= total],
                  context,
                );
                assert.equal(steps.wrap, "nowrap", context);
                assert.equal(steps.buttons[0].y, steps.buttons[1].y, context);
                assert.ok(steps.labelFits && steps.width <= width, context);
                assert.ok(
                  steps.buttons.every(
                    (button) =>
                      button.width === (density === "mobile" ? 48 : 40) &&
                      button.height === button.width,
                  ),
                  context,
                );
                assert.equal(
                  steps.labelLines === 1,
                  width + 0.01 >= steps.minWidth,
                  context,
                );
                assert.equal(await select.count(), Number(withSelect), context);
                assert.deepEqual(
                  await page.evaluate(() => [
                    document.documentElement.scrollWidth <= innerWidth,
                    document.querySelector("#slot").scrollWidth <=
                      document.querySelector("#slot").clientWidth,
                  ]),
                  [true, true],
                  context,
                );

                const expectedCalls = { page: [], size: [] };
                if (await prev.isEnabled()) {
                  await prev.focus();
                  await page.keyboard.press("Enter");
                  expectedCalls.page.push(input.page - 1);
                }
                if (await forward.isEnabled()) {
                  if (await prev.isEnabled()) await page.keyboard.press("Tab");
                  else await forward.focus();
                  assert.equal(
                    await forward.evaluate(
                      (button) => button === document.activeElement,
                    ),
                    true,
                    context,
                  );
                  await page.keyboard.press("Space");
                  expectedCalls.page.push(input.page + 1);
                }
                if (withSelect) {
                  assert.ok(
                    (await select.boundingBox()).y >=
                      (await nav.boundingBox()).y + steps.height,
                    context,
                  );
                  await select.selectOption("25");
                  expectedCalls.size.push(25);
                  assert.equal(await select.inputValue(), "10", context);
                }
                assert.deepEqual(
                  await probe.evaluate(({ calls }) => calls),
                  expectedCalls,
                  context,
                );
                assert.equal(
                  await nav.locator("[aria-live]").textContent(),
                  expected,
                  context,
                );
                results.push({
                  ...input,
                  steps,
                  callbacks: expectedCalls,
                  status: "PASS",
                });
              } finally {
                await probe.dispose();
              }
            }
      }
  return results;
}

const pilotSet = new Set([
  "8:11794",
  "8:11799",
  "8:12952",
  "8:12244",
  "8:13156",
]);
const pilot = process.argv[2] === "pilot";
const acceptance = process.argv[2] === "acceptance";
const loadingRefinement = process.argv[2] === "loading-refinement";
const embeddedLoading = process.argv[2] === "embedded-loading";
const loadingMode = loadingRefinement || embeddedLoading;
const feedbackMode = process.argv[2] === "empty-error-refinement";
const projectCardMode = process.argv[2] === "project-card-refinement";
const cardMode = process.argv[2] === "card-refinement" || projectCardMode;
const tableMode = process.argv[2] === "table-cell-row-refinement";
const mobileRecordMode =
  process.argv[2] === "mobile-record-refinement" ||
  process.argv[2] === "mobile-record-hotfix";
const paginationMode = process.argv[2] === "pagination-refinement";
const paginationReadyRegression =
  process.argv[2] === "pagination-ready-regression";
const dataTableReadyMode =
  process.argv[2] === "data-table-ready-refinement" ||
  paginationReadyRegression;
const badgeProgressMode = process.argv[2] === "badge-progress-refinement";
const scopedMode =
  loadingMode ||
  feedbackMode ||
  cardMode ||
  tableMode ||
  mobileRecordMode ||
  dataTableReadyMode ||
  badgeProgressMode ||
  paginationMode;
const selectedCards = projectCardMode
  ? cardVariants.filter(({ family }) => family === "Project Card")
  : cardVariants;
const scopedVariants = paginationMode
  ? paginationVariants
  : badgeProgressMode
    ? badgeProgressVariants
    : dataTableReadyMode
      ? dataTableReadyVariants
      : mobileRecordMode
        ? mobileRecordVariants
        : tableMode
          ? tableVariants
          : cardMode
            ? selectedCards
            : feedbackMode
              ? feedbackVariants
              : loadingVariants;
const base = "docs/reviews/assets/DEV-02.3-visual";
const refinementDirectory =
  cardMode ||
  tableMode ||
  mobileRecordMode ||
  dataTableReadyMode ||
  badgeProgressMode ||
  paginationMode;
const dir = `${base}/calibration/${
  pilot
    ? "pilot"
    : acceptance
      ? "acceptance"
      : loadingRefinement
        ? "loading-refinement"
        : embeddedLoading
          ? "embedded-loading"
          : feedbackMode
            ? "empty-error-refinement"
            : refinementDirectory
              ? process.argv[2]
              : "final"
}`;
const writeOptions = pilot || scopedMode ? { flag: "wx" } : {};
// A new evidence directory is mandatory for the two new scopes.
if (paginationMode || paginationReadyRegression) await fs.mkdir(dir);
const root = resolve("apps/storybook");
const require = createRequire(resolve(root, "package.json"));
const { createServer } = await import(
  pathToFileURL(require.resolve("vite")).href
);
const port = await freeLoopbackPort();
const viteServer = await createServer({
  root,
  configFile: false,
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false },
  optimizeDeps: {
    include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime"],
  },
});
await viteServer.listen();
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1200 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route("**/calibration.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="ky-KG"><head><meta charset="utf-8"><style>body{margin:0}</style></head><body><div id="root"></div></body></html>',
    }),
  );
  await page.goto(`http://127.0.0.1:${port}/calibration.html`);
  const results = [];
  const selectedVariants = scopedMode ? scopedVariants : variants;
  for (const v of selectedVariants) {
    if (pilot && !pilotSet.has(v.id)) continue;
    const viewport = {
      width: v.density === "mobile" ? 390 : 1440,
      height: 1200,
    };
    if (!pilot && page.viewportSize().width !== viewport.width) {
      await page.setViewportSize(viewport);
    }
    const src = source(v);
    const [x, y] = geometry[v.id].box;
    const input = {
      family: v.family,
      state: v.state,
      theme: v.theme,
      density: v.density,
      props: {
        ...v.props,
        selected: v.state.toLowerCase().endsWith("selected"),
      },
      t: src.layers.filter((l) => l.type === "TEXT").map((l) => l.text),
      width: src.layers[0].width,
      parentWidth: src.parent.width,
      parentHeight: src.parent.height,
      x,
      y,
      background: src.background,
    };
    const file = v.id.replace(":", "-") + ".png";
    await page.mouse.move(0, 0);
    await page.evaluate(async (input) => {
      const mod = await import("/src/data-display-calibration.fixture.tsx");
      mod.mount(input);
      await document.fonts.ready;
    }, input);
    const locator = page.locator(
      v.family === "Table Row"
        ? "#slot tr"
        : v.family === "Table Cell"
          ? "#slot :is(td,th)"
          : "#slot > :first-child",
    );
    if (v.state.toLowerCase().includes("hover")) await locator.hover();
    const png = await locator.screenshot({ animations: "disabled" });
    const actual = await locator.evaluate(inspect, {
      badgeProgress: badgeProgressMode,
      pagination: paginationMode,
    });
    const widthProbe =
      v.family === "Pagination"
        ? await locator.evaluate((element, width) => {
            const slot = document.getElementById("slot");
            const initialWidth = slot.style.width;
            const buttons = Array.from(element.querySelectorAll("button"));
            try {
              return [
                ...new Set([
                  131,
                  137,
                  Math.floor(width),
                  Math.ceil(width),
                  390,
                ]),
              ].map((candidate) => {
                slot.style.width = `${candidate}px`;
                return {
                  width: candidate,
                  buttonTops: buttons.map((button) => button.offsetTop),
                  height: element.getBoundingClientRect().height,
                  labelLines: (() => {
                    const range = document.createRange();
                    range.selectNodeContents(
                      element.querySelector("[aria-live]"),
                    );
                    return range.getClientRects().length;
                  })(),
                };
              });
            } finally {
              slot.style.width = initialWidth;
            }
          }, actual.steps.minWidth)
        : null;
    const ref = await fs.readFile(`${base}/recovery-02/crops/${file}`);
    if ((acceptance || paginationMode) && v.family === "Pagination") {
      assert.equal(actual.steps.buttons[0].y, actual.steps.buttons[1].y, v.id);
      assert.ok(
        actual.steps.labelFits && actual.steps.width <= input.width,
        v.id,
      );
      assert.ok(
        widthProbe.every(
          (probe) => probe.buttonTops[0] === probe.buttonTops[1],
        ),
        v.id,
      );
    }
    for (const child of ["actual", "reference"])
      await fs.mkdir(`${dir}/${child}`, { recursive: true });
    await fs.writeFile(`${dir}/actual/${file}`, png, writeOptions);
    await fs.writeFile(`${dir}/reference/${file}`, ref, writeOptions);
    results.push({
      id: v.id,
      input,
      actual,
      widthProbe,
      viewport: page.viewportSize(),
    });
  }
  if (scopedMode) {
    const expected = new Set(scopedVariants.map(({ id }) => id));
    const captured = results.map(({ id }) => id);
    if (
      captured.length !== expected.size ||
      new Set(captured).size !== captured.length ||
      captured.some((id) => !expected.has(id))
    )
      throw new Error(
        "Scoped refinement must capture each selected ACTIVE variant exactly once",
      );
  }
  if (pageErrors.length) throw new Error(pageErrors.join("\n"));
  await fs.writeFile(`${dir}/captures.json`, JSON.stringify(results, null, 2), {
    ...writeOptions,
  });
  if (acceptance || paginationMode) {
    const cases = await checkPagination(page);
    assert.equal(cases.length, 160, "Pagination narrow-container matrix");
    if (pageErrors.length) throw new Error(pageErrors.join("\n"));
    await fs.writeFile(
      `${dir}/pagination-regression.json`,
      JSON.stringify(cases, null, 2),
      writeOptions,
    );
    console.log(
      `Pagination: 12 source variants and ${cases.length} browser cases passed`,
    );
  }
} finally {
  await browser?.close();
  await viteServer.close();
}
