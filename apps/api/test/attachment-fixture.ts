export function samplePdf(comment = "QA") {
  let text = "%PDF-1.7\n%" + comment + "\n";
  const catalog = text.length;
  text += "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const pages = text.length;
  text += "2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\n";
  const xref = text.length;
  text += "xref\n0 3\n0000000000 65535 f \n";
  for (const offset of [catalog, pages])
    text += String(offset).padStart(10, "0") + " 00000 n \n";
  return Buffer.from(
    text +
      "trailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n" +
      xref +
      "\n%%EOF\n",
  );
}
