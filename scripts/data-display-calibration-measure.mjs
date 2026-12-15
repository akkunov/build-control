import fs from "node:fs/promises";
import { chromium } from "playwright";
import { catalog as ky } from "../packages/i18n/src/dictionaries/ky.ts";
import {
  cardVariants,
  badgeProgressVariants,
  dataTableReadyVariants,
  feedbackVariants,
  loadingVariants,
  mobileRecordVariants,
  paginationVariants,
  source,
  tableVariants,
  variants,
} from "./data-display-calibration-source.mjs";
async function diff({ a, b, textBoxes, track }) {
  const toBitmap = async (u) =>
    createImageBitmap(await (await fetch(u)).blob());
  const [A, B] = await Promise.all([toBitmap(a), toBitmap(b)]);
  const w = Math.max(A.width, B.width),
    h = Math.max(A.height, B.height);
  const draw = (bmp) => {
    const ctx = new OffscreenCanvas(w, h).getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const dataA = draw(A),
    dataB = draw(B);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d"),
    img = ctx.createImageData(w, h);
  let changed = 0;
  let outsideText = 0;
  let outsideTextAndTrackCorners = 0;
  const changedByRow = Array(h).fill(0);
  const colorPairs = {};
  const total = w * h;
  for (let i = 0; i < total * 4; i += 4) {
    const x = (i / 4) % w,
      y = Math.floor(i / 4 / w);
    if (
      (x < A.width && y < A.height) !== (x < B.width && y < B.height) ||
      dataA[i] !== dataB[i] ||
      dataA[i + 1] !== dataB[i + 1] ||
      dataA[i + 2] !== dataB[i + 2] ||
      dataA[i + 3] !== dataB[i + 3]
    ) {
      changed++;
      changedByRow[y]++;
      if (
        !textBoxes.some(
          (box) =>
            x >= box.x - 1 &&
            x < box.x + box.width + 1 &&
            y >= box.y - 1 &&
            y < box.y + box.height + 1,
        )
      ) {
        outsideText++;
        const corner =
          track &&
          y >= track.y &&
          y < track.y + track.height &&
          (x < track.x + track.height / 2 ||
            x >= track.x + track.width - track.height / 2);
        const closeColor = [0, 1, 2, 3].every(
          (channel) => Math.abs(dataA[i + channel] - dataB[i + channel]) <= 2,
        );
        if (!corner || !closeColor) outsideTextAndTrackCorners++;
        const pair = `${dataA.slice(i, i + 4)} → ${dataB.slice(i, i + 4)}`;
        colorPairs[pair] = (colorPairs[pair] ?? 0) + 1;
      }
      img.data[i] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const referenceSize = [A.width, A.height];
  const actualSize = [B.width, B.height];
  A.close();
  B.close();
  return {
    changed,
    total,
    outsideText,
    outsideTextAndTrackCorners,
    changedByRow,
    outsideTextColors: Object.entries(colorPairs)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    referenceSize,
    actualSize,
    png: out.toDataURL().split(",")[1],
  };
}

function inspectBadgeProgressSemantics(input, actual, texts) {
  if (input.family === "Work Badge") {
    const states = new Map([
      ["Not started", ["neutral", ky.dataDisplay.notStarted]],
      ["In progress", ["info", ky.dataDisplay.inProgress]],
      ["In review", ["review", ky.dataDisplay.inReview]],
      ["Approved", ["success", ky.dataDisplay.approved]],
      ["Rejected", ["danger", ky.dataDisplay.rejected]],
    ]);
    const entry = states.get(input.state);
    if (!entry) throw new Error(`Unknown work badge state: ${input.state}`);
    const [variant, label] = entry;
    const reference = texts[0];
    const observed = actual.texts[0]?.text ?? null;
    return {
      match:
        actual.texts.length === 1 &&
        observed === label &&
        actual.data.variant === variant,
      expected: { variant, label },
      observed: { variant: actual.data.variant ?? null, label: observed },
      referenceFinding:
        reference?.text.trim() !== label
          ? {
              kind:
                input.state === "Not started"
                  ? "BADGE_LABEL_TERMINOLOGY"
                  : "BADGE_LABEL",
              layerId: reference?.id ?? null,
              reference: reference?.text.trim() ?? null,
              expected: label,
              actual: observed,
            }
          : null,
    };
  }
  if (input.family !== "Progress Bar") return null;
  const value = input.props.value;
  const label = `${value}%`;
  const reference = texts.find((text) => /^\d+%$/.test(text.text.trim()));
  const referenceLabel = texts.find((text) => text !== reference);
  const observed = actual.texts.filter((text) => /^\d+%$/.test(text.text));
  const progress = actual.progress;
  const fillDelta = progress
    ? Math.abs(progress.fillWidth - (progress.trackWidth * value) / 100)
    : null;
  return {
    match:
      [0, 25, 50, 75, 100].includes(value) &&
      actual.texts.length === 2 &&
      actual.texts[0]?.text === referenceLabel?.text.trim() &&
      observed.length === 1 &&
      observed[0].text === label &&
      progress != null &&
      progress.trackWidth > 0 &&
      progress.ariaValueNow === value &&
      fillDelta <= 1,
    expected: { value, label },
    observed: {
      value: progress?.ariaValueNow ?? null,
      label: observed[0]?.text ?? null,
      fillDelta,
    },
    referenceFinding:
      reference?.text.trim() !== label
        ? {
            kind: "PROGRESS_LABEL",
            layerId: reference?.id ?? null,
            reference: reference?.text.trim() ?? null,
            expected: label,
            actual: observed[0]?.text ?? null,
          }
        : null,
  };
}

function inspectPaginationSemantics(id, input, actual, texts) {
  const variant = paginationVariants.find((entry) => entry.id === id);
  if (!variant) throw new Error(`Unexpected Pagination ID: ${id}`);

  const { page, pageSize, totalItems } = variant.props;
  const totalPages = Math.ceil(totalItems / pageSize);
  const label = `${page} / ${totalPages}`;
  const disabled = [page === 1, page === totalPages];
  const target = variant.density === "mobile" ? 48 : 40;

  const reference = texts.find((text) =>
    /^\d+\s*\/\s*\d+$/.test(text.text.trim()),
  );
  const observed = actual.texts[0];
  const { steps, paginationAria: aria } = actual;

  const controlsMatch =
    actual.disabledButtons.length === 2 &&
    actual.disabledButtons.every((value, index) => value === disabled[index]);

  const layoutMatch = Boolean(
    steps &&
    steps.buttons.length === 2 &&
    steps.wrap === "nowrap" &&
    steps.buttons.every(
      (button) => button.width === target && button.height === target,
    ) &&
    steps.buttons[0].y === steps.buttons[1].y &&
    steps.labelFits &&
    steps.width <= input.width + 0.5 &&
    aria?.overflow === false,
  );

  const typographyMatch = Boolean(
    observed?.fontSize === "14px" &&
    observed.lineHeight === "20px" &&
    observed.fontWeight === "600",
  );

  const ariaMatch = Boolean(
    aria?.navigation === ky.dataDisplay.pages &&
    aria.current === "page" &&
    aria.live === "polite" &&
    aria.buttonNames.length === 2 &&
    aria.buttonNames[0] === ky.dataDisplay.previous &&
    aria.buttonNames[1] === ky.dataDisplay.next,
  );

  return {
    match:
      input.state === variant.state &&
      input.density === variant.density &&
      input.theme === variant.theme &&
      input.props.page === page &&
      actual.data.family === "pagination" &&
      actual.texts.length === 1 &&
      observed?.text === label &&
      actual.pagination === label &&
      controlsMatch &&
      layoutMatch &&
      typographyMatch &&
      ariaMatch,

    expected: { page, totalPages, label, disabled, target },
    observed: {
      label: observed?.text ?? null,
      disabled: actual.disabledButtons,
      aria: aria ?? null,
    },
    controlsMatch,
    layoutMatch,
    typographyMatch,
    ariaMatch,

    referenceFinding:
      reference && reference.text.trim() !== label
        ? {
            kind: "PAGINATION_LABEL",
            layerId: reference.id,
            reference: reference.text.trim(),
            expected: label,
            actual: observed?.text ?? null,
          }
        : null,
  };
}

function textDelta(expected, actual) {
  if (expected.length !== actual.length) return null;
  const parseColor = (s) => {
    const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/i.exec(s);
    if (srgb) return srgb.slice(1).map((v) => Math.round(+v * 255));
    const rgb = /^rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(
      s,
    );
    return rgb ? rgb.slice(1).map(Number) : null;
  };
  return expected.map((e, i) => {
    const a = actual[i],
      rgb = parseColor(a.color);
    return {
      sizeDelta: parseFloat(a.fontSize) - e.fontSize,
      weightDelta:
        parseInt(a.fontWeight, 10) - e.fontName?.variationSettings?.wght,
      lineHeightDelta: parseFloat(a.lineHeight) - e.lineHeight,
      familyMatch:
        a.fontFamily.split(",")[0].trim().replaceAll('"', "") ===
        e.fontName?.family,
      rgbDelta:
        rgb && e.color
          ? ["r", "g", "b"].map((c, j) => rgb[j] - Math.round(e.color[c] * 255))
          : null,
      textMatch: a.text === e.text.trim(),
    };
  });
}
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
const refinementDirectory =
  cardMode ||
  tableMode ||
  mobileRecordMode ||
  dataTableReadyMode ||
  badgeProgressMode ||
  paginationMode;
const dir =
  "docs/reviews/assets/DEV-02.3-visual/calibration" +
  (process.argv[2] === "pilot"
    ? "/pilot"
    : acceptance
      ? "/acceptance"
      : loadingRefinement
        ? "/loading-refinement"
        : embeddedLoading
          ? "/embedded-loading"
          : feedbackMode
            ? "/empty-error-refinement"
            : refinementDirectory
              ? "/" + process.argv[2]
              : "/final");
const captures = JSON.parse(await fs.readFile(`${dir}/captures.json`, "utf8"));
const captureIds = new Set(captures.map(({ id }) => id));
if (scopedMode) {
  const expectedIds = new Set(scopedVariants.map(({ id }) => id));
  if (
    captures.length !== expectedIds.size ||
    captureIds.size !== captures.length ||
    [...expectedIds].some((id) => !captureIds.has(id))
  )
    throw new Error(
      "Scoped refinement must cover each selected ACTIVE variant exactly once",
    );
} else if (
  process.argv[2] !== "pilot" &&
  (captures.length !== variants.length ||
    variants.some(({ id }) => !captureIds.has(id)))
) {
  throw new Error("Calibration must cover each ACTIVE variant exactly once");
}
const result = [];
const writeOptions =
  process.argv[2] === "pilot" || scopedMode ? { flag: "wx" } : {};
await fs.mkdir(`${dir}/diff`, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const row of captures) {
    const { id, actual, input } = row;
    const expected = source({ id });
    const file = id.replace(":", "-") + ".png";
    const paths = {
      reference: `reference/${file}`,
      actual: `actual/${file}`,
      diff: null,
    };
    const [refB64, actB64] = await Promise.all([
      fs.readFile(`${dir}/${paths.reference}`, "base64"),
      fs.readFile(`${dir}/${paths.actual}`, "base64"),
    ]);
    const texts = expected.layers.filter(
      (l) => l.type === "TEXT" && l.text.trim(),
    );
    const { png, ...pixelMetrics } = await page.evaluate(diff, {
      a: `data:image/png;base64,${refB64}`,
      b: `data:image/png;base64,${actB64}`,
      textBoxes: [...texts, ...actual.texts],
      track: actual.progress,
    });
    const { changed } = pixelMetrics;
    if (changed) {
      paths.diff = `diff/${file}`;
      await fs.writeFile(`${dir}/${paths.diff}`, Buffer.from(png, "base64"), {
        ...writeOptions,
      });
    }
    const layer = expected.layers[0];
    const typography = textDelta(texts, actual.texts);
    const delta = {
      width: actual.box.width - layer.width,
      height: actual.box.height - layer.height,
      typography,
    };
    const textMatch = typography?.every((t) => t.textMatch) ?? false;
    const metrics = { ...pixelMetrics, textMatch };
    const referenceProgress = texts.find((text) =>
      /^\d+%$/.test(text.text.trim()),
    );
    const badProgress =
      actual.progress &&
      referenceProgress &&
      referenceProgress.text.trim() !== `${actual.progress.ariaValueNow}%`;
    const referencePage = texts.find((text) =>
      /\d+\s*\/\s*\d+/.test(text.text),
    );
    const badPage =
      actual.pagination &&
      referencePage &&
      referencePage.text.replace(/\s/g, "") !==
        actual.pagination.replace(/\s/g, "");
    const wrap =
      input.family === "Pagination" &&
      actual.steps &&
      new Set(actual.steps.buttons.map((button) => button.y)).size > 1;
    const typographyMatch = typography?.every(
      (t) =>
        t.familyMatch &&
        t.sizeDelta === 0 &&
        t.weightDelta === 0 &&
        t.lineHeightDelta === 0 &&
        t.rgbDelta?.every((n) => Math.abs(n) <= 1),
    );
    const rasterOnly =
      input.family === "Progress Bar" &&
      input.props.value === 0 &&
      pixelMetrics.outsideTextAndTrackCorners === 0 &&
      typographyMatch &&
      texts.every((text, index) => {
        const observed = actual.texts[index];
        const shift =
          index === 0
            ? text.x - observed.x
            : text.x + text.width - observed.x - observed.width;
        return Math.abs(shift) <= 1 && Math.abs(text.y - observed.y) <= 1;
      });
    const geometryMatch =
      Math.abs(delta.width) <= 1 &&
      Math.abs(delta.height) <= 1 &&
      pixelMetrics.referenceSize.every(
        (value, index) => value === pixelMetrics.actualSize[index],
      );
    const badgeProgressSemantics =
      process.argv[2] === "badge-progress-refinement"
        ? inspectBadgeProgressSemantics(input, actual, texts)
        : null;
    const paginationSemantics = paginationMode
      ? inspectPaginationSemantics(id, input, actual, texts)
      : null;
    const referenceFindings = [
      ...(paginationSemantics?.referenceFinding
        ? [paginationSemantics.referenceFinding]
        : []),
      ...(badgeProgressSemantics?.referenceFinding
        ? [badgeProgressSemantics.referenceFinding]
        : []),
      ...(badProgress && !badgeProgressSemantics
        ? [
            {
              kind: "PROGRESS_LABEL",
              layerId: referenceProgress.id,
              reference: referenceProgress.text.trim(),
              actual: `${actual.progress.ariaValueNow}%`,
            },
          ]
        : []),
      ...(badPage && !paginationSemantics
        ? [
            {
              kind: "PAGINATION_LABEL",
              layerId: referencePage.id,
              reference: referencePage.text.trim(),
              actual: actual.pagination,
            },
          ]
        : []),
    ];
    let status = wrap
      ? "IMPLEMENTATION_DEFECT"
      : !acceptance && (badProgress || badPage)
        ? "REFERENCE_INCONSISTENCY"
        : !textMatch &&
            !(acceptance && badPage && input.family === "Pagination")
          ? "BLOCKED_CONTENT"
          : textMatch && geometryMatch && (!changed || rasterOnly)
            ? "VISUAL_PASS"
            : "DEVIATION_PENDING_OWNER";
    if (badgeProgressSemantics) {
      if (!badgeProgressSemantics.match) status = "IMPLEMENTATION_DEFECT";
      else if (badgeProgressSemantics.referenceFinding)
        status = "REFERENCE_INCONSISTENCY";
    }
    if (paginationSemantics) {
      if (!paginationSemantics.match) status = "IMPLEMENTATION_DEFECT";
      else if (paginationSemantics.referenceFinding)
        status = "REFERENCE_INCONSISTENCY";
      else if (!textMatch) status = "BLOCKED_CONTENT";
      else
        status =
          geometryMatch && !changed ? "VISUAL_PASS" : "DEVIATION_PENDING_OWNER";
    }
    result.push({
      ...row,
      family: input.family,
      state: input.state,
      theme: input.theme,
      density: input.density,
      expected,
      delta,
      metrics,
      status,
      referenceFindings,
      ...(paginationSemantics && {
        paginationSemantics,
        geometryMatch,
        typographyMatch,
      }),
      ...(badgeProgressSemantics && {
        badgeProgressSemantics,
        geometryMatch,
        typographyMatch,
      }),
      ...(status === "BLOCKED_CONTENT" && {
        reason:
          "Текстовые узлы эталона и DOM различаются. Геометрия и PNG сохранены для разбора.",
      }),
      paths,
      findings: {
        badProgress: Boolean(badProgress),
        badPage: Boolean(badPage),
        wrap: Boolean(wrap),
        rasterOnly: Boolean(rasterOnly),
      },
    });
  }
  await fs.writeFile(
    `${dir}/measurements.json`,
    JSON.stringify(result, null, 2),
    writeOptions,
  );
} finally {
  await browser.close();
}
