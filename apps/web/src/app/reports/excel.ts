// SpreadsheetML text cells preserve decimal scale and never interpret document names as formulas.
function escapeCell(text: string) {
  return Array.from(text)
    .filter((ch) => ch >= " " || ch === "\n" || ch === "\t")
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export function downloadSheet(name: string, rows: string[][]) {
  const body = rows
    .map(
      (row) =>
        "<Row>" +
        row
          .map(
            (value) =>
              '<Cell><Data ss:Type="String">' +
              escapeCell(value) +
              "</Data></Cell>",
          )
          .join("") +
        "</Row>",
    )
    .join("");
  const file =
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="' +
    name +
    '"><Table>' +
    body +
    "</Table></Worksheet></Workbook>";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([file], { type: "application/xml;charset=utf-8" }),
  );
  a.download = name + ".xml";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
