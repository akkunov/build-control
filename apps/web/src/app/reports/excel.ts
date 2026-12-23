export function downloadSheet(
  report: string,
  format: "XLSX" | "PDF",
  content: string,
) {
  const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
  const type =
    format === "PDF"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = report + "." + format.toLowerCase();
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
