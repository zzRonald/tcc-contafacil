export interface CsvColumn {
  key: string;
  label: string;
}

export interface CsvExportMetadata {
  source?: string;
  referenceDate?: string;
}

export function serializeCsv(
  filename: string,
  rows: Record<string, unknown>[],
  columns: CsvColumn[],
  metadata: CsvExportMetadata = {}
): string {
  const escape = (val: unknown): string => {
    if (val == null) return "";
    const s = String(val);
    if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const filenameDate = filename.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const referenceDate = metadata.referenceDate
    ?? (filenameDate
      ? new Date(`${filenameDate}T12:00:00`).toLocaleDateString("pt-BR")
      : new Date().toLocaleDateString("pt-BR"));
  const source = metadata.source
    ?? "Registros e cálculos do ContaFácil; dados demonstrativos não são registros oficiais.";
  const provenance = [
    [escape("Origem dos dados"), escape(source)].join(","),
    [escape("Data de referência"), escape(referenceDate)].join(","),
  ].join("\n") + "\n\n";
  const header = columns.map((c) => escape(c.label)).join(",");
  const body = rows
    .map((row) => columns.map((c) => escape(row[c.key])).join(","))
    .join("\n");

  return "\uFEFF" + provenance + header + "\n" + body;
}

export function exportToCsv(
  filename: string,
  rows: Record<string, unknown>[],
  columns: CsvColumn[],
  metadata: CsvExportMetadata = {}
): void {
  const csv = serializeCsv(filename, rows, columns, metadata);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
