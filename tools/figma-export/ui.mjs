const byId = (id) => document.getElementById(id);
const send = (pluginMessage) => parent.postMessage({ pluginMessage }, "*");
const controls = byId("controls");
const download = byId("download");
const status = byId("status");
const splitIds = (value) => value.split(/[\s,]+/).filter(Boolean);
let session = null;
let requestSelection = null;
const retry = byId("retry");
const cancel = byId("cancel");
const diagnostic = byId("diagnostic");
const mode = byId("mode");
const key = byId("key");
let requestId = 0;
let pending;
let retryOperation = "init";
let initialized = false;

function request(operation) {
  clearTimeout(pending?.timer);
  const id = ++requestId;
  retryOperation = operation;
  retry.hidden = true;
  controls.disabled = true;
  pending = {
    id,
    timer: setTimeout(() => {
      pending = undefined;
      showDiagnostic(operation, "Figma не ответила за 5 секунд.");
    }, 5000),
  };
  try {
    send({ type: operation, requestId: id });
  } catch {
    clearTimeout(pending.timer);
    pending = undefined;
    showDiagnostic(operation, "Не удалось отправить сообщение в Figma.");
  }
}

function showDiagnostic(operation, message) {
  diagnostic.textContent = `Диагностика (${operation}): ${message}`;
  status.textContent = "Запрос не завершён.";
  retry.hidden = false;
  controls.disabled = !initialized;
}

retry.addEventListener("click", () => request(retryOperation));
cancel.addEventListener("click", () => {
  cancel.disabled = true;
  status.textContent = "Отменяем экспорт после текущей операции Figma…";
  send({ type: "cancel" });
});
mode.addEventListener("change", () => {
  byId("full-options").hidden = mode.value !== "full";
  if (mode.value === "full") request("pages");
  else {
    retry.hidden = true;
    diagnostic.textContent = "";
  }
});

for (const format of ["svg", "png"]) {
  byId(`${format}-selection`).addEventListener("click", () => {
    requestSelection = format;
    request("selection");
  });
}

document.querySelector("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (session) return;
  const full = mode.value === "full";
  const values = {
    type: "export",
    mode: mode.value,
    sourceKey: key.value.trim(),
    tokens: full && byId("tokens").checked,
    pages: full
      ? [...byId("pages").querySelectorAll(":checked")].map(
          (input) => input.value,
        )
      : [],
    svg: full ? splitIds(byId("svg").value) : [],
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
  retry.hidden = true;
  cancel.hidden = full;
  cancel.disabled = false;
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
  cancel.hidden = true;
  controls.disabled = false;
}

window.addEventListener("message", async ({ source, data }) => {
  if (source !== parent) return;
  const message = data?.pluginMessage;
  if (!message) return;
  if (["init", "pages", "selection", "diagnostic"].includes(message.type)) {
    if (!pending || pending.id !== message.requestId) return;
    clearTimeout(pending.timer);
    pending = undefined;
    if (message.type === "diagnostic") {
      showDiagnostic(message.operation, message.message);
      return;
    }
    diagnostic.textContent = "";
    if (message.type === "init") {
      initialized = true;
      byId("source").textContent = `Открытый файл: ${message.name}`;
      if (message.fileKey) key.value = message.fileKey;
      key.readOnly = Boolean(message.fileKey);
      if (!message.fileKey)
        diagnostic.textContent =
          "Ключ недоступен через Figma API. Введите ключ исходного файла вручную.";
      finish("Выберите режим и данные для экспорта.");
      return;
    }
    if (message.type === "selection" && requestSelection) {
      const input = byId(requestSelection);
      input.value = [
        ...new Set([...splitIds(input.value), ...message.selection]),
      ].join(", ");
      requestSelection = null;
      finish(
        message.selection.length
          ? "Выделение добавлено."
          : "На холсте нет выделенных узлов.",
      );
      return;
    }
    byId("pages").replaceChildren();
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
  if (message.type === "png-progress" && !cancel.disabled)
    status.textContent = `PNG ${message.index}/${message.total} · ${message.id}`;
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
    cancel.hidden = true;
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
        message.data.cancelled
          ? `Экспорт отменён. PNG в ZIP: ${current.assets.length}. Записей missing: ${missing}.`
          : missing
            ? `Частичный экспорт. Недоступных записей: ${missing}.`
            : "Этап готов к скачиванию.",
      );
      download.focus();
    } catch (error) {
      finish(`Ошибка сборки ZIP: ${error.message}`);
    }
  }
});

request("init");
