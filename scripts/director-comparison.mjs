import "./director-references.mjs";
import fs from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const dir = resolve(process.argv[2]) + "/";
const { rows } = JSON.parse(fs.readFileSync(dir + "Director98.json", "utf8")),
  images = new Map(JSON.parse(fs.readFileSync(dir + "Visual98.json", "utf8")));
process.chdir(process.argv[3]);
// Zero-based order in Director98. Fixture images show simulated read-only states.
const request = "REQUEST_SCREENSHOTS/",
  auth = "BC_AUTH_EVIDENCE/",
  norms = "NORMS_SCREENSHOTS/";
const screens = {
  33: "exceptions",
  34: "fixture-conflict",
  36: "material-card",
  49: "priority",
  57: "limited",
  65: "fixture-pending",
  71: "duplicate",
  89: "fixture-route",
  90: "fixture-allowed",
  92: "reviewer",
  93: "fixture-investigation",
  94: "fixture-repair",
  0: request,
  1: "request-detail",
  2: "confirmation",
  3: "extra-review",
  4: "reason-required",
  5: "approved",
  6: "extra-rejected",
  7: "plan-changed",
  8: "journal",
  9: "critical",
  10: "recheck",
  11: "closed",
  12: "history",
  13: "no-results",
  14: "no-requests",
  15: "request-loading",
  16: "request-network",
  17: "OPS-01",
  18: "OPS-21",
  19: auth + "DIR-02",
  20: "OPS-22",
  21: auth + "DIR-03",
  22: "projects-renumber",
  23: "copy-block",
  24: "projects-history",
  25: "projects-board",
  26: "multi-floor-review",
  27: "projects-zone-dialog",
  28: "projects-plans",
  29: "work-card",
  30: auth + "DIR-07-brigades",
  31: "crew-profile",
  32: auth + "DIR-08-assignments",
  35: "stock",
  37: request + "OPS-12",
  38: "OPS-19",
  39: request + "OPS-18",
  40: "quarantine",
  41: "R01",
  42: "R02",
  43: "R03",
  44: "R04",
  45: "R05",
  46: "R06",
  47: auth + "DIR-14-registry",
  48: "work-new",
  50: "work-locked",
  51: auth + "DIR-15",
  52: "grant",
  53: "delegation",
  54: "revoke",
  55: "audit",
  56: "correction",
  58: "list",
  59: "create",
  60: "warehouse-created",
  61: "place-new",
  62: "place-receiving",
  63: "locations",
  64: "holder",
  66: "place-blocked",
  67: "place-close",
  68: "place-closed",
  69: request + "OPS-13",
  70: "crew-change",
  72: "catalog",
  73: "new-material",
  74: "category",
  75: "units",
  76: "unit",
  77: "gypsum",
  78: "archive",
  79: "edit-material",
  80: "archive-blocked",
  81: "transit-request",
  82: "need",
  83: "acceptance",
  84: request + "OPS-14",
  85: request,
  86: "refusal",
  87: "refused",
  88: "approved",
  91: request + "OPS-17",
  95: norms,
  96: "dispatch",
  97: "More",
};
function lookup(n, mode, width) {
  const tag = screens[n];
  if (!tag) return null;
  const suffix = mode + "-" + width + ".png";
  return (
    [
      "DIRECTOR_CAPTURES/" + tag + "-" + suffix,
      tag + (tag.endsWith("/") ? "" : "-") + "ru-" + suffix,
    ]
      .map((p) => "visual/" + p)
      .find((p) => fs.existsSync(p)) ?? null
  );
}
const review = {
  33: "Очередь отбирает незакрытые события на стенде. Набор причин и быстрых переходов отличается от макета.",
  34: "Смоделирован запрет согласования. Отдельной команды смены проверяющего в контракте нет.",
  36: "Развёрнутая карточка в местах хранения. Отличаются фильтры и расположение движений и документа.",
  49: "Развёрнутый приоритет в редакторе норм. Предложение рассчитывается по данным стенда.",
  57: "Отсутствующий идентификатор в доступной истории. Это проверка интерфейса, без ответа 403 от сервера.",
  65: "Тестовый получатель и акт. Ожидание показано в карточке места, подтверждение не отправлялось.",
  71: "Реальный конфликт при создании. Переход ведёт в список мест, API не возвращает идентификатор дубликата.",
  89: "Тестовый запрос до отправки. Право одобрения не выдавалось, действие не выполнялось.",
  90: "Тестовый статус после разрешения. Отгрузка не выполнялась.",
  92: "В деле доступен просмотр проверяющего. Форма выбора и команда назначения отсутствуют.",
  93: "Смоделирована стадия проверки. Назначение проверяющего на сервере не подтверждено.",
  94: "Смоделирован сервисный акт в карточке оборудования. Срок возврата в ответе не задан.",
};
const ref = "exports";
fs.mkdirSync(ref, { recursive: true });
const data = rows.map((r, i) => {
  const name = r.name.split(" · ").pop(),
    mode = r.name.includes("Dark") ? "dark" : "light";
  const app = lookup(i % 98, mode, r.w);
  fs.writeFileSync(
    ref + "/" + i + ".jpg",
    Buffer.from(images.get(r.id), "base64"),
  );
  return {
    name,
    id: r.id,
    note: review[i % 98],
    w: r.w,
    mode,
    app,
    status: !app
      ? "Нет снимка"
      : screens[i % 98].startsWith("fixture-")
        ? "Тестовые данные"
        : "Снимок сценария",
    targets: [
      ...new Set(r.links.map((l) => rows.findIndex((t) => t.id === l[1]))),
    ],
  };
});
// Mean absolute RGB difference on the common top crop. Diagnostic only:
// exports are lossy thumbnails and QA fixtures differ from design data.
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [i, r] of data.entries()) {
    if (!r.app) continue;
    const src = (file, type) =>
      "data:image/" + type + ";base64," + fs.readFileSync(file, "base64");
    r.delta = await page.evaluate(
      async ([a, b, w]) => {
        const decode = async (url) => {
          const im = new Image();
          im.src = url;
          await im.decode();
          return im;
        };
        const [design, app] = await Promise.all([decode(a), decode(b)]);
        if (app.width !== w)
          throw Error("Unexpected browser width " + app.width);
        const canvas = document.createElement("canvas");
        canvas.width = design.width;
        canvas.height = Math.min(
          design.height,
          Math.floor((app.height * design.width) / w),
        );
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const raster = (im) => {
          ctx.drawImage(
            im,
            0,
            0,
            canvas.width,
            (im.height * canvas.width) / im.width,
          );
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        };
        const x = raster(design),
          y = raster(app);
        let total = 0;
        for (let k = 0; k < x.length; k++)
          if (k % 4 !== 3) total += Math.abs(x[k] - y[k]);
        return +(total / (x.length * 0.75)).toFixed(2);
      },
      [src(ref + "/" + i + ".jpg", "jpeg"), src(r.app, "png"), r.w],
    );
  }
} finally {
  await browser.close();
}
assert.equal(data.length, 392);
fs.writeFileSync("comparison.json", JSON.stringify(data, null, 2));
console.log(
  Object.fromEntries(
    [...new Set(data.map((r) => r.status))].map((s) => [
      s,
      data.filter((r) => r.status === s).length,
    ]),
  ),
);
const markup = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1"><title>Сверка кабинета директора</title><style>body{font:16px/1.45 system-ui;margin:24px;background:#101827;color:#eef3fa}button,select{padding:10px;max-width:100%;font:inherit;background:#1b283b;color:inherit;border:1px solid #496184;border-radius:8px;margin:3px}button{cursor:pointer}button:hover{border-color:white}main{display:flex;flex-wrap:wrap;gap:20px}section{flex:1;min-width:min(420px,100%);text-align:center}img{max-width:100%;height:auto}p{color:#abbcd3}h1{font-size:22px}main.full{flex-wrap:nowrap;overflow-x:auto;align-items:flex-start}main.full section{flex:none}main.full img{max-width:none}#note{color:#f3cf89}</style><h1>Кабинет директора · локальная сверка</h1><select id="scenario" aria-label="Сценарий"></select><select id="mode" aria-label="Вариант"></select><button id="next">Далее по 12 сценариям</button><button id="scale" aria-pressed="false">100% ширины</button><p id="note"></p><p id="status"></p><main><section><h3>Экспорт Figma</h3><img id="ref" alt="Макет"></section><section><h3>Приложение</h3><img id="app" alt=""><p id="message"></p></section></main><h3>Переходы макета</h3><div id="links"></div><script>
const data=${JSON.stringify(data).replaceAll("<", "\\u003c")};
const q=id=>document.getElementById(id);
for(let i=0;i<98;i++)q("scenario").add(new Option((i+1)+" · "+data[i].name+(data[i].status==="Снимок сценария"?"":" · "+data[i].status),i));
['Компьютер · тёмная','Компьютер · светлая','Телефон · светлая','Телефон · тёмная'].forEach((name,i)=>q("mode").add(new Option(name,i)));
function show(i){
 const r=data[i];q('note').textContent=r.note||'';q('scenario').value=i%98;q('mode').value=Math.floor(i/98);q('status').textContent=r.id+" · "+r.w+" px · "+r.status+(r.app?" · Среднее отклонение RGB (0–255) "+r.delta+" · "+r.app:"")+". Совпадение не подтверждено. Данные стенда отличаются.";
 q('ref').src='exports/'+i+'.jpg';q('ref').width=r.w;q('app').hidden=!r.app;if(r.app){q('app').src=r.app;q('app').width=r.w;}
 q('message').textContent=r.app?'':'Парный снимок не приложен. Совпадение не проверено.';
 q("links").replaceChildren(...r.targets.map(t=>{const b=document.createElement("button");b.textContent=data[t].name;b.onclick=()=>{show(t);window.scrollTo(0,0)};return b}));
}
q('scenario').onchange=q('mode').onchange=()=>show(Number(q('scenario').value)+98*Number(q('mode').value));const batch=data.slice(0,98).map((r,i)=>r.note?i:-1).filter(i=>i>=0);
q("next").onclick=()=>show(batch[(batch.indexOf(Number(q("scenario").value))+1)%batch.length]+98*Number(q("mode").value));
q("scale").onclick=()=>{const full=document.querySelector("main").classList.toggle("full");q("scale").setAttribute("aria-pressed",String(full));q("scale").textContent=full?"Вписать в окно":"100% ширины"};
show(batch[0]);
</script></html>`;
fs.writeFileSync("compare.html", markup);
console.log(data.filter((x) => x.app).length);
