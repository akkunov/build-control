import { escape, packWorksheet, spreadsheet as main } from "./archive.js";
import { supplierWorkbook, supplierHtml } from "./supplier-render.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  reportCopy,
  supplierForm,
  type reportsPage,
  type reportsQuery,
} from "@build-control/contracts/reports";

const reportSheet = z.object({
  title: z.string(),
  subtitle: z.string(),
  head: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});
export const sheet = z.union([supplierForm, reportSheet]);
export const digest = (v: z.output<typeof sheet>) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
type Sheet = z.infer<typeof reportSheet>;
type Page = z.infer<typeof reportsPage>;
// Export a fixed set of business fields. Never serialize the API response,
// user names, free-form notes, attachment metadata or internal identifiers.
export function projectSheet(
  p: Page,
  q: z.infer<typeof reportsQuery>,
  language: "ru" | "ky",
): Sheet {
  const l = reportCopy[language];
  const label = (v: string) =>
    Object.hasOwn(l, v) ? l[v as keyof typeof l] : v;
  const places = new Map(
    p.locations.map((a) => [
      a.id,
      [a.project, a.warehouse, a.name].filter(Boolean).join(" · "),
    ]),
  );
  const filters = [
    q.from && l.from + " " + q.from,
    q.through &&
      [l.through, q.through, q.throughTime].filter(Boolean).join(" "),
    q.selection && l.rows + " " + p.rows.length,
    q.movement && label(q.movement),
    q.projectId &&
      p.locations.find((x) => x.projectId === q.projectId)?.project,
    q.warehouseId &&
      p.locations.find((x) => x.warehouseId === q.warehouseId)?.warehouse,
    q.locationId && places.get(q.locationId),
    q.materialId && p.materials.find((x) => x.id === q.materialId)?.name,
  ].filter(Boolean);
  const clean = (value: string) =>
    value
      .replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, "—")
      .replace(/[^\s@]+@[^\s@]+/g, "—")
      .replace(/[\u0000-\u001f]/g, " ");
  return {
    title: p.report + " · " + l[p.report],
    subtitle: clean(
      [l.asOf + " " + p.localTime, l.time, ...filters].join(" · "),
    ),
    head: [
      l.material,
      l.unit,
      l.location,
      l.status,
      l.description,
      p.report === "R06" ? l.due : l.date,
      l.docs,
    ],
    rows: p.rows.map((r) =>
      [
        r.material + (r.asset ? " · " + r.asset : ""),
        r.unit,
        places.get(r.locationId) ?? "",
        Array.from(
          new Set([
            label(r.status),
            r.description && label(r.description),
            r.returnOverdue && l.returnOverdue,
            r.inspectionDue && l.inspectionDue + " " + r.inspectionDue,
          ]),
        )
          .filter(Boolean)
          .join(" · "),
        r.measures
          .map((m) => l[m.key] + " " + (m.value ?? l.missing))
          .join(" · "),
        r.date ?? "—",
        Array.from(
          new Set(
            r.documents.map((v) => clean(v.ref)).filter((ref) => ref !== "—"),
          ),
        ).join(" · "),
      ].map(clean),
    ),
  };
}
export function workbook(s: Sheet) {
  const rows = [[s.title], [s.subtitle], s.head, ...s.rows];
  if (rows.length > 1048576) throw Error("sheet limit");
  const cells = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v, j) => {
            if (v.length > 32767) throw Error("cell limit");
            return (
              '<c r="' +
              String.fromCharCode(65 + j) +
              (i + 1) +
              '" t="inlineStr"><is><t xml:space="preserve">' +
              escape(v) +
              "</t></is></c>"
            );
          })
          .join("") +
        "</row>",
    )
    .join("");
  return packWorksheet(
    s.title.slice(0, 3),
    `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" state="frozen"/></sheetView></sheetViews><cols>${[36, 12, 45, 40, 100, 24, 68].map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join("")}</cols><sheetData>${cells}</sheetData><autoFilter ref="A3:G${rows.length}"/></worksheet>`,
  );
}
export async function render(format: "PDF" | "XLSX", s: z.infer<typeof sheet>) {
  const supplier = "kind" in s;
  if (format === "XLSX") return supplier ? supplierWorkbook(s) : workbook(s);
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      javaScriptEnabled: false,
      offline: true,
    });
    const cells = (row: string[]) =>
      "<tr>" + row.map((v) => "<td>" + escape(v) + "</td>").join("") + "</tr>";
    await page.setContent(
      supplier
        ? supplierHtml(s)
        : `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{font:12px Arial,sans-serif;color:#142843}h1{font-size:22px}table{width:100%;border-collapse:collapse;table-layout:fixed}td{overflow-wrap:anywhere;padding:8px;vertical-align:top;border-bottom:1px solid #cad4df}tr{break-inside:avoid}thead{display:table-header-group;font-weight:bold;color:white;background:#164494}td:nth-child(2){width:6%}td:nth-child(5){width:23%}tbody tr:nth-child(even){background:#f3f6fb}</style><h1>${escape(s.title)}</h1><p>${escape(s.subtitle)}</p><table><thead>${cells(s.head)}</thead><tbody>${s.rows.map(cells).join("")}</tbody></table>`,
    );
    return await page.pdf({
      format: "A4",
      landscape: !supplier,
      printBackground: true,
      margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" },
    });
  } finally {
    await browser.close();
  }
}
