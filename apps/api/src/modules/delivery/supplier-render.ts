import type { z } from "zod";
import type { supplierForm } from "@build-control/contracts/reports";
import { escape, packWorksheet, spreadsheet } from "./archive.js";

type Form = z.output<typeof supplierForm>;

export function supplierHtml(s: Form) {
  const { labels: l } = s;
  const rows = s.rows
    .map((r, i) => {
      const heading =
        r.category !== s.rows[i - 1]?.category
          ? `<tr class="category"><th colspan="4">${escape(r.category)}</th></tr>`
          : "";
      return (
        heading +
        `<tr><td>${i + 1}</td><td>${escape(r.material)}</td><td class="qty">${escape(r.quantity.replace(".", ","))}</td><td>${escape(r.unit)}</td></tr>`
      );
    })
    .join("");
  return `<!doctype html><html lang="${s.language}"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>${escape(s.title)}</title><style>
@page { @bottom-right {content:counter(page) " / " counter(pages);font:9pt Arial,sans-serif;color:#49617d} }
body{margin:0;color:#142843;font:11pt/1.4 Arial,sans-serif;overflow-wrap:anywhere}
header{break-inside:avoid;break-after:avoid;margin-bottom:18px}
strong{color:#164494}h1{font-size:20pt;margin:12px 0 8px}p{margin:5px 0;color:#425875}
table{width:100%;border-collapse:collapse;table-layout:fixed}tr{break-inside:avoid}
thead{display:table-header-group;background:#164494;color:white}
th,td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #cad4df}
.category{break-after:avoid;background:#e9f0fb;color:#163a74}
.qty{text-align:right;font-weight:bold;font-variant-numeric:tabular-nums}
</style><header><strong>${escape(s.organization)}</strong><h1>${escape(s.title)}</h1>
<div>${escape(s.scope)}</div><p>${escape(s.subtitle)}</p></header>
<table><colgroup><col style="width:9%"><col><col style="width:24%"><col style="width:16%"></colgroup>
<thead><tr><th>№</th><th>${escape(l.material)}</th><th class="qty">${escape(l.quantity)}</th><th>${escape(l.unit)}</th></tr></thead>
<tbody>${rows}</tbody></table></html>`;
}

const xf = (font: number, fill: number, align = "left", numFmtId = 0) =>
  `<xf numFmtId="${numFmtId}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFill="1" applyAlignment="1" applyNumberFormat="1" applyFont="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`;
const styles = [xf(0, 0), xf(1, 0), xf(2, 2), xf(3, 3), xf(0, 0, "right")];
const scales = Array.from({ length: 16 }, (_, n) => n);
const styleSheet = `<styleSheet xmlns="${spreadsheet}">
<numFmts count="16">${scales.map((n) => `<numFmt numFmtId="${164 + n}" formatCode="#,##0${n ? "." + "0".repeat(n) : ""}"/>`).join("")}</numFmts>
<fonts count="4">
<font><sz val="10"/><color rgb="FF142843"/><name val="Arial"/></font>
<font><b/><sz val="16"/><color rgb="FF163A74"/><name val="Arial"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
<font><b/><sz val="10"/><color rgb="FF163A74"/><name val="Arial"/></font>
</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF164494"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE9F0FB"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${styles.length + scales.length}">${styles.join("")}${scales.map((n) => xf(0, 0, "right", 164 + n)).join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

// Inline strings keep names beginning with =, +, - or @ inert. Escape the
// SpreadsheetML control sequence too, so a literal "_x000A_" remains literal.
function text(address: string, value: string, style = 0) {
  if (value.length > 32767) throw Error("cell limit");
  const xml = escape(value.replace(/_x([0-9a-f]{4})_/gi, "_x005F_x$1_"));
  return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml}</t></is></c>`;
}
function amount(row: number, value: string) {
  const precision = value.replace(".", "").replace(/^0+/, "").length;
  const scale = value.split(".")[1]?.length ?? 0;
  // Excel has 15 significant digits. Keep longer quantities as exact text.
  if (precision > 15 || scale > 15)
    return text("C" + row, value.replace(".", ","), 4);
  return `<c r="C${row}" s="${styles.length + scale}" t="n"><v>${value}</v></c>`;
}

export function supplierWorkbook(s: Form) {
  const end = s.rows.length + 5;
  if (end > 1048576) throw Error("sheet limit");
  const row = (n: number, height: number, content: string) =>
    `<row r="${n}" ht="${height}" customHeight="1">${content}</row>`;
  const heights = (v: string, width: number) => Math.ceil(v.length / width);
  const title = [s.title, s.organization, s.scope, s.subtitle]
    .map((v, i) =>
      row(
        i + 1,
        i === 0 ? 36 : 10 + 16 * heights(v, 76),
        text("A" + (i + 1), v, i === 0 ? 1 : 0),
      ),
    )
    .join("");
  const l = s.labels;
  const header = row(
    5,
    34,
    text("A5", l.category, 2) +
      text("B5", l.material, 2) +
      text("C5", l.quantity, 2) +
      text("D5", l.unit, 2),
  );
  const body = s.rows
    .map((r, i) => {
      const n = i + 6;
      const height =
        10 +
        16 *
          Math.max(
            heights(r.category, 22),
            heights(r.material, 39),
            heights(r.quantity, 19),
            heights(r.unit, 12),
          );
      return row(
        n,
        height,
        text("A" + n, r.category, 3) +
          text("B" + n, r.material) +
          amount(n, r.quantity) +
          text("D" + n, r.unit),
      );
    })
    .join("");
  return packWorksheet(
    s.language === "ru" ? "Заявка" : "Өтүнмө",
    `<worksheet xmlns="${spreadsheet}">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${[32, 55, 26, 19].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${title}${header}${body}</sheetData><autoFilter ref="A5:D${end}"/>
<mergeCells count="4">${[1, 2, 3, 4].map((i) => `<mergeCell ref="A${i}:D${i}"/>`).join("")}</mergeCells>
<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`,
    styleSheet,
  );
}
