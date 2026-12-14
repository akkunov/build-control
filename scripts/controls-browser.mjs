import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { freeLoopbackPort, startServer } from "./process.mjs";

const stories = fileURLToPath(new URL("../apps/storybook/", import.meta.url));
const req = createRequire(resolve(stories, "package.json"));
const vite = resolve(dirname(req.resolve("vite/package.json")), "bin/vite.js");
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const artifacts = resolve(
  process.env.BC_CONTROLS_ARTIFACTS ?? ".foundation-cache/dev-02-2-screenshots",
);

async function preview() {
  const port = await freeLoopbackPort();
  const origin = "http://127.0.0.1:" + port;
  const stop = await startServer(
    [
      vite,
      "preview",
      "--outDir",
      "dist",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    process.env,
    origin,
    stories,
  );
  return { origin, stop };
}

function storyUrl(
  origin,
  language = "ru",
  theme = "light",
  story = "playground",
) {
  return (
    origin +
    "/iframe.html?id=build-control-controls--" +
    story +
    "&viewMode=story&globals=language:" +
    language +
    ";theme:" +
    theme
  );
}

function errorsOn(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (event) => {
    if (["error", "warning"].includes(event.type())) errors.push(event.text());
  });
  return errors;
}

async function audit(page) {
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(async () => {
    const report = await window.axe.run("main", {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    return report.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    }));
  });
  assert.deepEqual(result, []);
}

test(
  "controls are responsive, localized and axe-clean across twenty combinations",
  { timeout: 180000 },
  async () => {
    const { origin, stop } = await preview();
    try {
      await mkdir(artifacts, { recursive: true });
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage({ reducedMotion: "reduce" });
        const errors = errorsOn(page);
        for (const width of [320, 390, 768, 1024, 1440]) {
          await page.setViewportSize({
            width,
            height: width === 1440 ? 960 : 900,
          });
          for (const language of ["ru", "ky"])
            for (const theme of ["light", "dark"]) {
              await page.goto(storyUrl(origin, language, theme));
              await page.getByTestId("controls-page").waitFor();
              await page.evaluate(() => document.fonts.ready);
              assert.equal(
                await page.locator("html").getAttribute("lang"),
                language + "-KG",
              );
              assert.equal(
                await page.locator("html").getAttribute("data-theme"),
                theme,
              );
              assert.equal(await page.locator("[data-family]").count(), 7);
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth,
                ),
              );
              const target = await page
                .getByTestId("mixed")
                .locator("..")
                .boundingBox();
              assert.ok(target.width >= 24);
              assert.ok(target.height >= (width < 768 ? 48 : 40));
              const controlContrast = await page.evaluate(() => {
                const context = document
                  .createElement("canvas")
                  .getContext("2d", { willReadFrequently: true });
                const light = (color) => {
                  context.clearRect(0, 0, 1, 1);
                  context.fillStyle = color;
                  context.fillRect(0, 0, 1, 1);
                  return [...context.getImageData(0, 0, 1, 1).data]
                    .slice(0, 3)
                    .map((value) => value / 255)
                    .map((value) =>
                      value <= 0.04045
                        ? value / 12.92
                        : ((value + 0.055) / 1.055) ** 2.4,
                    )
                    .reduce(
                      (sum, value, index) =>
                        sum + value * [0.2126, 0.7152, 0.0722][index],
                      0,
                    );
                };
                const field = getComputedStyle(
                  document.querySelector('input[name="title"]').parentElement,
                );
                const ratio = [
                  light(field.borderTopColor),
                  light(field.backgroundColor),
                ].sort((a, b) => b - a);
                return (ratio[0] + 0.05) / (ratio[1] + 0.05);
              });
              assert.ok(
                controlContrast >= 3,
                "Field boundary contrast " + controlContrast,
              );
              await audit(page);
              if ([390, 1440].includes(width)) {
                await page.screenshot({
                  path: resolve(
                    artifacts,
                    language + "-" + theme + "-" + width + ".png",
                  ),
                  fullPage: true,
                });
              }
            }
        }
        await page.setViewportSize({ width: 768, height: 900 });
        await page.evaluate(() => {
          document.querySelector("main").style.zoom = "2";
        });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);

test(
  "button states, picker, form, mixed checkbox, radio and switch respond to real input",
  { timeout: 90000 },
  async () => {
    const { origin, stop } = await preview();
    try {
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage({
          viewport: { width: 1024, height: 960 },
          reducedMotion: "reduce",
        });
        const errors = errorsOn(page);
        await page.goto(storyUrl(origin));
        const form = page.getByTestId("control-form");
        const button = form.getByTestId("loading-target");
        await button.waitFor();
        for (const [size, expected] of [
          ["s", "16"],
          ["m", "20"],
          ["l", "20"],
        ]) {
          const icons = page.locator('[data-matrix-size="' + size + '"] svg');
          assert.equal(await icons.count(), 3);
          assert.ok(
            (
              await icons.evaluateAll((nodes) =>
                nodes.map((node) => [
                  node.getAttribute("width"),
                  node.getAttribute("height"),
                ]),
              )
            ).every(
              ([width, height]) => width === expected && height === expected,
            ),
          );
        }
        const color = () =>
          button.evaluate((node) => getComputedStyle(node).backgroundColor);
        const initial = await color();
        await button.hover();
        const hover = await color();
        assert.notEqual(hover, initial);
        await page.mouse.down();
        assert.notEqual(await color(), hover);
        await page.mouse.up();
        assert.equal(await form.getAttribute("data-activations"), "1");

        const geometry = await button.boundingBox();
        await form
          .getByRole("button", { name: "Переключить загрузку" })
          .click();
        assert.equal(await button.getAttribute("aria-busy"), "true");
        assert.equal(await button.isDisabled(), true);
        const busyGeometry = await button.boundingBox();
        assert.deepEqual(
          [busyGeometry.width, busyGeometry.height],
          [geometry.width, geometry.height],
        );
        await button.click({ force: true });
        assert.equal(await form.getAttribute("data-activations"), "1");
        await form
          .getByRole("button", { name: "Переключить загрузку" })
          .click();
        await button.focus();
        await page.keyboard.press("Enter");
        assert.equal(await form.getAttribute("data-activations"), "2");
        assert.equal(await form.getAttribute("data-submissions"), "0");

        const input = form.locator('input[name="title"]');
        assert.ok(await input.getAttribute("aria-describedby"));
        await input.fill("Ө ө Ү ү Ң ң");
        const errorInput = page
          .locator('[data-family="input"] input[aria-invalid=true]')
          .first();
        const description = await errorInput.getAttribute("aria-describedby");
        assert.equal(
          await page
            .locator("[id=" + JSON.stringify(description) + "]")
            .textContent(),
          "Введите название, чтобы продолжить.",
        );

        const select = form.locator('select[name="selection"]');
        await select.locator("..").evaluate((node) => {
          node.style.overflow = "hidden";
        });
        await select.focus();
        await page.keyboard.press("Space");
        await page.waitForFunction(() =>
          document.querySelector('select[name="selection"]').matches(":open"),
        );
        const picker = await select.evaluate((element) => {
          const style = getComputedStyle(element, "::picker(select)");
          const option = element
            .querySelector('option[value="two"]')
            .getBoundingClientRect();
          const hit = document.elementFromPoint(
            option.x + option.width / 2,
            option.y + option.height / 2,
          );
          return [
            style.appearance,
            option.height,
            option.right,
            innerWidth,
            hit?.tagName,
          ];
        });
        assert.equal(picker[0], "base-select");
        assert.ok(picker[1] >= 36 && picker[2] <= picker[3]);
        assert.equal(picker[4], "OPTION");
        await page.keyboard.press("Escape");
        assert.equal(
          await select.evaluate(
            (element) =>
              element === document.activeElement && !element.matches(":open"),
          ),
          true,
        );
        assert.equal(await select.inputValue(), "one");
        await page.keyboard.press("Space");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        assert.equal(await select.inputValue(), "two");
        assert.equal(
          await select.locator('option[value="unavailable"]').isDisabled(),
          true,
        );

        const readonly = form.locator('select[name="readonlySelect"]');
        await readonly.click();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Space");
        assert.equal(
          await readonly.evaluate(
            (node) => node === document.activeElement && !node.matches(":open"),
          ),
          true,
        );
        assert.equal(await readonly.inputValue(), "two");
        assert.equal(await readonly.getAttribute("aria-readonly"), "true");

        const mixed = form.getByTestId("mixed");
        assert.equal(
          await form.evaluate((element) => new FormData(element).has("check")),
          false,
        );
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          true,
        );
        await mixed.focus();
        await page.keyboard.press("Space");
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          false,
        );
        assert.equal(await mixed.isChecked(), true);
        await mixed.locator("..").click();
        assert.equal(await mixed.isChecked(), false);
        await mixed.locator("..").click();
        assert.equal(await mixed.isChecked(), true);

        const radio = form.getByRole("radio", { name: "Первый вариант" });
        await radio.focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(
          await form.getByRole("radio", { name: "Второй вариант" }).isChecked(),
          true,
        );
        assert.equal(await radio.isChecked(), false);
        const toggle = form.getByRole("switch");
        await toggle.focus();
        await page.keyboard.press("Space");
        assert.equal(await toggle.isChecked(), true);
        const values = await form.evaluate((element) =>
          Object.fromEntries(new FormData(element)),
        );
        assert.equal(values.title, "Ө ө Ү ү Ң ң");
        assert.equal(values.selection, "two");
        assert.equal(values.readonlySelect, "two");
        assert.equal(values.check, "yes");
        assert.equal(values.radio, "two");
        assert.equal(values.switch, "yes");
        await form.getByRole("button", { name: "Подтвердить" }).click();
        assert.equal(await form.getAttribute("data-submissions"), "1");
        await form.getByRole("button", { name: "Сбросить" }).click();
        assert.equal(await select.inputValue(), "one");
        assert.equal(await input.inputValue(), "");
        assert.equal(
          await mixed.evaluate((element) => element.indeterminate),
          true,
        );

        await page.emulateMedia({
          forcedColors: "active",
          reducedMotion: "reduce",
        });
        await input.focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await select.evaluate((node) => node === document.activeElement),
          true,
        );
        assert.ok(
          await select
            .locator("..")
            .evaluate((node) => getComputedStyle(node).outlineStyle !== "none"),
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await stop();
    }
  },
);

test(
  "React SSR and hydration preserve control ids, labels and mixed semantics",
  { timeout: 45000 },
  async () => {
    const { createServer } = await import(
      pathToFileURL(req.resolve("vite")).href
    );
    const { createElement } = req("react");
    const { renderToString } = req("react-dom/server");
    const port = await freeLoopbackPort();
    const origin = "http://127.0.0.1:" + port;
    const server = await createServer({
      root: stories,
      configFile: false,
      server: { host: "127.0.0.1", port, strictPort: true },
      plugins: [
        {
          name: "controls-ssr-fixture",
          configureServer(instance) {
            instance.middlewares.use(
              "/controls-ssr",
              async (_request, response, next) => {
                try {
                  const path = "/src/controls-ssr.fixture.tsx";
                  const { default: Fixture } =
                    await instance.ssrLoadModule(path);
                  const initial = renderToString(createElement(Fixture));
                  const html =
                    '<!doctype html><html lang="ru"><head><title>SSR</title></head><body><div id="root">' +
                    initial +
                    '</div><script type="module">import {createElement} from "react"; import {hydrateRoot} from "react-dom/client"; import Fixture from "' +
                    path +
                    '"; hydrateRoot(document.getElementById("root"), createElement(Fixture));</script></body></html>';
                  response.setHeader(
                    "Content-Type",
                    "text/html; charset=utf-8",
                  );
                  response.end(
                    await instance.transformIndexHtml("/controls-ssr", html),
                  );
                } catch (error) {
                  next(error);
                }
              },
            );
          },
        },
      ],
    });
    try {
      await server.listen();
      const browser = await chromium.launch({
        channel: process.env.BC_BROWSER_CHANNEL,
      });
      try {
        const page = await browser.newPage();
        const errors = errorsOn(page);
        const response = await page.goto(origin + "/controls-ssr");
        const ssr = await response.text();
        const ids = [...ssr.matchAll(/<input[^>]* id="([^"]+)"/g)].map(
          (match) => match[1],
        );
        assert.equal(ids.length, 2);
        assert.equal(new Set(ids).size, 2);
        await page.waitForFunction(
          () => document.querySelector('input[type="checkbox"]').indeterminate,
        );
        assert.deepEqual(
          await page
            .locator("input[id]")
            .evaluateAll((nodes) => nodes.map((node) => node.id)),
          ids,
        );
        assert.equal(
          await page.getByRole("textbox", { name: "Первое поле" }).count(),
          1,
        );
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    } finally {
      await server.close();
    }
  },
);

test(
  "DS-05 source cases exercise all mapped variants",
  { timeout: 240000 },
  async () => {
    const map = JSON.parse(
      await readFile(
        new URL("../docs/reviews/DEV-02.2-figma-map.json", import.meta.url),
      ),
    );
    const nodes = new Map(
      JSON.parse(
        await readFile(
          new URL("../design/figma/raw/auth/nodes.json", import.meta.url),
        ),
      ).map((node) => [node.id, node]),
    );
    const characters = (geometry) => nodes.get(geometry?.id)?.characters;
    const byName = (geometry, name) =>
      geometry.children?.find((child) => child.name === name);
    const options = byName(
      map.variants.find(({ state }) => state === "Open").geometry,
      "Options",
    ).children.map((item) => characters(byName(item, "Option label")));
    const output = process.env.BC_DS05_VISUAL_ARTIFACTS;
    async function loadCases(page, fixtures, theme) {
      await page.addInitScript((data) => {
        window.ds05VisualFixtures = data;
      }, fixtures);
      await page.goto(
        origin +
          "/iframe.html?id=build-control-ds-05-visual-qa--source-cases&viewMode=story&globals=language:ky;theme:" +
          theme,
      );
      await page.locator("[data-fixture]").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
    }
    const { origin, stop } = await preview();
    const browser = await chromium.launch();
    try {
      if (output) await mkdir(output, { recursive: true });
      const measurements = [];
      const counts = {};
      const charts = new Map();
      for (const theme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width: 2048, height: 1000 },
          reducedMotion: "reduce",
        });
        const consoleErrors = errorsOn(page);
        const rows = map.variants.filter((variant) => variant.theme === theme);
        const fixtures = rows.map(
          ({ componentId, component, props, state, geometry }) => {
            const fieldValue = characters(
              byName(byName(geometry, "Control") ?? {}, "Value"),
            );
            return {
              id: componentId,
              component,
              state,
              props,
              label: component,
              text:
                characters(byName(geometry, "Label")) ??
                fieldValue ??
                component,
              error: characters(byName(geometry, "Error message")),
              options:
                fieldValue && ["Filled", "ReadOnly", "Error"].includes(state)
                  ? [fieldValue, ...options]
                  : options,
              width: props.density === "mobile" ? 358 : 320,
            };
          },
        );
        await loadCases(page, fixtures, theme);
        assert.equal(await page.locator("[data-fixture]").count(), rows.length);
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme,
        );
        for (const row of rows) {
          const { componentId, component, state, geometry, props } = row;
          const fixture = page.locator(`[data-fixture="${componentId}"]`);
          const control = fixture.locator("button, input, select");
          const choice = fixture.locator("label[data-kind]");
          const target = ["Checkbox", "Radio", "Switch"].includes(component)
            ? choice
            : control;
          await fixture.scrollIntoViewIfNeeded();
          await page.mouse.move(1, 1);
          await page.evaluate(() => document.activeElement?.blur());
          if (state === "Hover" || state === "Pressed") await target.hover();
          if (state === "Pressed") await page.mouse.down();
          if (state === "Focus" || state === "Open") {
            await page.keyboard.press("Tab");
            await control.focus();
          }
          if (state === "Open") await page.keyboard.press("Space");
          const result = await control.evaluate((element) => {
            const choice = element.closest("[data-kind]");
            const frame = element.matches(
              'input:not([type="checkbox"],[type="radio"]), select',
            )
              ? element.parentElement
              : (choice ?? element);
            const bounds = frame.getBoundingClientRect();
            const picker = element.matches("select:open")
              ? getComputedStyle(element, "::picker(select)")
              : null;
            const option = element.querySelector('option[value="0"]');
            const optionBounds = picker && option.getBoundingClientRect();
            const lastBounds =
              picker && element.lastElementChild.getBoundingClientRect();
            const number = (value) => Number.parseFloat(value) || 0;
            return {
              width: bounds.width,
              height: bounds.height,
              hover: frame.matches(":hover"),
              active: element.matches(":active"),
              focus: element.matches(":focus-visible"),
              disabled: element.matches(":disabled"),
              busy: element.getAttribute("aria-busy") === "true",
              invalid: element.getAttribute("aria-invalid") === "true",
              readOnly:
                element.readOnly ||
                element.getAttribute("aria-readonly") === "true",
              mixed: !!element.indeterminate,
              checked: !!element.checked,
              value: element.value,
              outline: getComputedStyle(frame, choice ? "::after" : null)
                .outlineStyle,
              picker: picker && {
                appearance: picker.appearance,
                height: number(picker.height),
                width: number(picker.width),
                background: picker.backgroundColor,
                padding: number(picker.paddingTop),
                radius: number(picker.borderRadius),
                gap:
                  optionBounds.y -
                  bounds.bottom -
                  number(picker.paddingTop) -
                  number(picker.borderTopWidth),
                optionHeight: optionBounds.height,
                optionWidth: optionBounds.width,
                firstBackground: getComputedStyle(option).backgroundColor,
                firstFocused: option.matches(":focus-visible"),
                lastBottom: lastBounds.bottom - bounds.top,
              },
            };
          });
          const context = componentId + " " + component + " " + state;
          if (state === "Hover") assert.ok(result.hover, context);
          if (state === "Pressed") assert.ok(result.active, context);
          if (state === "Focus") {
            assert.ok(result.focus, context);
            assert.equal(result.outline, "solid", context);
          }
          if (state === "Disabled" || state === "Loading")
            assert.ok(result.disabled, context);
          if (state === "Loading") assert.ok(result.busy, context);
          if (state === "Error") assert.ok(result.invalid, context);
          if (state === "ReadOnly") assert.ok(result.readOnly, context);
          if (state === "Filled") assert.ok(result.value, context);
          if (state === "Open")
            assert.equal(result.picker?.appearance, "base-select", context);
          if (props.indeterminate) assert.ok(result.mixed, context);
          if (typeof props.defaultChecked === "boolean")
            assert.equal(result.checked, props.defaultChecked, context);
          counts[component] = (counts[component] ?? 0) + 1;
          measurements.push({
            id: componentId,
            component,
            theme,
            state,
            reference: [geometry.width, geometry.height],
            ...result,
          });
          if (output) {
            const section = fixture.locator("..");
            const shot = await section.screenshot({ animations: "disabled" });
            if (!charts.has(component)) charts.set(component, []);
            charts.get(component).push({
              png: shot.toString("base64"),
              theme,
              canvas: await fixture.evaluate(
                (element) =>
                  getComputedStyle(element.closest("main")).backgroundColor,
              ),
            });
            if (state === "Open") {
              const isolated = await browser.newPage({
                reducedMotion: "reduce",
              });
              await loadCases(
                isolated,
                fixtures.filter(({ id }) => id === componentId),
                theme,
              );
              const select = isolated.locator("select");
              await select.focus();
              await isolated.keyboard.press("Space");
              await isolated.locator("select:open").waitFor();
              const box = await select.boundingBox();
              const stem = componentId.replace(":", "-");
              const clip = {
                x: box.x - 1,
                y: box.y - 1,
                width: geometry.width,
                height: geometry.height,
              };
              await isolated.screenshot({
                path: resolve(output, stem + ".png"),
                clip,
              });
              await isolated.keyboard.press("Home");
              await isolated.keyboard.press("Enter");
              assert.equal(await select.inputValue(), "0");
              await isolated.keyboard.press("Space");
              await isolated.locator("select:open").waitFor();
              const check = await select
                .locator("option:checked")
                .evaluate((option) => {
                  const style = getComputedStyle(option, "::checkmark");
                  return [
                    style.order,
                    style.color,
                    getComputedStyle(option).backgroundColor,
                  ];
                });
              assert.equal(check[0], "1");
              measurements.at(-1).selected = {
                checkColor: check[1],
                background: check[2],
              };
              await isolated.screenshot({
                path: resolve(output, stem + "-selected.png"),
                clip,
              });
              await isolated.close();
            }
          }
          if (state === "Open") await page.keyboard.press("Escape");
          if (state === "Pressed") await page.mouse.up();
        }
        assert.deepEqual(consoleErrors, []);
        await page.close();
      }
      assert.deepEqual(counts, map.counts);
      if (output) {
        const canvasPage = await browser.newPage();
        for (const [component, shots] of charts) {
          const png = await canvasPage.evaluate(async (entries) => {
            const images = await Promise.all(
              entries.map(async ({ png }) => {
                const img = new Image();
                img.src = "data:image/png;base64," + png;
                await img.decode();
                return img;
              }),
            );
            const width = Math.max(...images.map((img) => img.width));
            const height = Math.max(...images.map((img) => img.height));
            const columns = 5;
            const rows = Math.ceil(images.length / 2 / columns);
            const canvas = document.createElement("canvas");
            canvas.width = columns * width;
            canvas.height = rows * 2 * height;
            const context = canvas.getContext("2d");
            images.forEach((img, index) => {
              const local = index % (images.length / 2);
              const offset = entries[index].theme === "dark" ? rows : 0;
              const x = (local % columns) * width;
              const y = (Math.floor(local / columns) + offset) * height;
              context.fillStyle = entries[index].canvas;
              context.fillRect(x, y, width, height);
              context.drawImage(img, x, y);
            });
            return canvas.toDataURL().split(",")[1];
          }, shots);
          await writeFile(
            resolve(output, component + ".png"),
            Buffer.from(png, "base64"),
          );
        }
        await writeFile(
          resolve(output, "measurements.json"),
          JSON.stringify(measurements, null, 2) + "\n",
        );
      }
    } finally {
      await browser.close();
      await stop();
    }
  },
);
