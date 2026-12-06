export interface PdfReport {
  title: string;
  subtitle?: string;
  referenceDate: string;
  source?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export function exportPdf(report: PdfReport): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.opener = null;

  const headers = report.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
  const rows = report.rows.map((row) =>
    `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
  ).join("");

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(report.title)}</title>
        <style>
          body{font:12px Arial,sans-serif;color:#17211f;margin:28px}
          h1{font-size:20px;margin:0 0 6px}
          p{color:#52605c;margin:4px 0}
          table{border-collapse:collapse;width:100%;margin-top:18px}
          th,td{border:1px solid #d6dfdc;padding:7px;text-align:left;vertical-align:top}
          th{background:#edf3f1}
          tr{break-inside:avoid}
          @page{size:A4;margin:14mm}
          @media print{body{margin:0}}
        </style>
      </head>
      <body>
        <h1>${escapeHtml(report.title)}</h1>
        ${report.subtitle ? `<p>${escapeHtml(report.subtitle)}</p>` : ""}
        <p>Origem dos dados: ${escapeHtml(report.source ?? "Registros e cálculos do ContaFácil; dados demonstrativos não são registros oficiais.")}</p>
        <p>Data de referência: ${escapeHtml(report.referenceDate)}</p>
        <table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>
        <script>window.addEventListener("load",()=>window.setTimeout(()=>window.print(),150));</script>
      </body>
    </html>`);
  printWindow.document.close();
  return true;
}
