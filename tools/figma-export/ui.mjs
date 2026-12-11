const byId = (id) => document.getElementById(id);
const send = (pluginMessage) => parent.postMessage({ pluginMessage }, "*");
const controls = byId("controls");
const download = byId("download");
const status = byId("status");
const splitIds = (value) => value.split(/[\s,]+/).filter(Boolean);
let session = null;
let requestSelection = null;

for (const format of ["svg", "png"]) {
  byId(`${format}-selection`).addEventListener("click", () => {
    requestSelection = format;
    send({ type: "source" });
  });
}

document.querySelector("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (session) return;
  const values = {
    type: "export",
    sourceKey: byId("key").value.trim(),
    tokens: byId("tokens").checked,
    pages: [...byId("pages").querySelectorAll(":checked")].map(
      (input) => input.value,
    ),
    svg: splitIds(byId("svg").value),
    png: splitIds(byId("png").value),
  };
  if (!(
    values.tokens ||
    values.pages.length ||
    values.svg.length ||
    values.png.length
  )) {
    status.textContent = "Выберите данные, страницы или узлы для экспорта.";
    return;
  }
  if (download.hasAttribute("href")) URL.revokeObjectURL(download.href);
  download.removeAttribute("href");
  download.hidden = true;
  controls.disabled = true;
  status.textContent = "Читаем данные…";
  session = {
    files: new Map(),
    assets: [],
    records: {
      nodes: [],
      variables: [],
      collections: [],
      styles: [],
      links: [],
      missing: [],
    },
    queue: Promise.resolve(),
    error: null,
  };
  send(values);
});

function finish(message) {
  status.textContent = message;
  session = null;
  controls.disabled = false;
}

window.addEventListener("message", async ({ source, data }) => {
  if (source !== parent) return;
  const message = data?.pluginMessage;
  if (!message) return;
  if (message.type === "source") {
    if (requestSelection) {
      const input = byId(requestSelection);
      input.value = [
        ...new Set([...splitIds(input.value), ...message.selection]),
      ].join(", ");
      requestSelection = null;
      status.textContent = message.selection.length
        ? "Выделение добавлено."
        : "На холсте нет выделенных узлов.";
      return;
    }
    byId("source").textContent = `Открытый файл: ${message.name}`;
    byId("key").value = message.fileKey;
    byId("key").readOnly = Boolean(message.fileKey);
    for (const page of message.pages) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = page.id;
      input.checked = page.id === message.currentPage;
      label.append(input, ` ${page.name} · ${page.id}`);
      byId("pages").append(label);
    }
    finish("Выберите данные для экспорта.");
    return;
  }
  const current = session;
  if (!current) return;
  if (message.type === "progress")
    status.textContent = `Обработано операций: ${message.operations}.`;
  if (message.type === "records")
    current.records[message.field].push(...message.batch);
  if (message.type === "asset") {
    current.queue = current.queue
      .then(async () => {
        if (!current.error)
          current.assets.push(await storeAsset(current.files, message));
      })
      .catch((error) => {
        current.error = error;
      });
  }
  if (message.type === "error") finish(`Ошибка экспорта: ${message.message}`);
  if (message.type === "complete") {
    status.textContent = "Проверяем хеши и собираем ZIP…";
    try {
      await current.queue;
      if (current.error) throw current.error;
      if (current.assets.length !== message.data.assets.length)
        throw new Error("asset-count-mismatch");
      const { coverage } = message.data;
      const counts = {
        nodes: coverage.nodes.exported,
        variables: coverage.variables.exported,
        collections: coverage.collections.exported,
        styles: coverage.styles.exported,
        links: coverage.references.total,
        missing: coverage.missing,
      };
      for (const [field, count] of Object.entries(counts)) {
        if (current.records[field].length !== count)
          throw new Error(`record-count-mismatch: ${field}`);
      }
      const blob = await finishArchive(
        current.files,
        { ...message.data, ...current.records },
        current.assets,
      );
      download.href = URL.createObjectURL(blob);
      download.hidden = false;
      const missing = current.records.missing.length;
      finish(
        missing
          ? `Частичный экспорт. Недоступных записей: ${missing}.`
          : "Этап готов к скачиванию.",
      );
      download.focus();
    } catch (error) {
      finish(`Ошибка сборки ZIP: ${error.message}`);
    }
  }
});

send({ type: "source" });
