export interface CsvEmployee {
  name: string;
  cpf: string;
  position: string;
  department: string | null;
  salary: number;
  startDate: string;
  email: string | null;
  phone: string | null;
}

export interface EmployeeCsvParseResult {
  employees: CsvEmployee[];
  errors: string[];
}

function parseRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]!;
    if (char === '"') {
      if (quoted && input[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && input[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (quoted) throw new Error("O CSV contém aspas sem fechamento.");
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(header: string): string {
  return header.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[\s-]+/g, "_");
}

function parseSalary(value: string): number {
  const normalized = value.includes(",")
    ? value.replace(/\./g, "").replace(",", ".")
    : value;
  return Number(normalized);
}

export function parseEmployeeCsv(text: string): EmployeeCsvParseResult {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semicolons >= commas ? ";" : ",";
  let rows: string[][];
  try {
    rows = parseRows(text, delimiter);
  } catch (error) {
    return { employees: [], errors: [error instanceof Error ? error.message : "CSV inválido."] };
  }
  if (rows.length < 2) return { employees: [], errors: ["O CSV deve conter cabeçalho e pelo menos um funcionário."] };

  const headers = rows[0]!.map(normalizeHeader);
  if (new Set(headers).size !== headers.length) {
    return { employees: [], errors: ["O cabeçalho contém colunas repetidas."] };
  }
  const requiredColumns = ["nome", "cpf", "cargo", "salario", "data_admissao"];
  const missing = requiredColumns.filter((name) => !headers.includes(name));
  if (missing.length) {
    return { employees: [], errors: [`Colunas obrigatórias ausentes: ${missing.join(", ")}.`] };
  }

  const column = (name: string) => headers.indexOf(name);
  const get = (row: string[], name: string) => row[column(name)]?.trim() ?? "";
  const errors: string[] = [];
  const employees = rows.slice(1, 101).map((row, index) => {
    const line = index + 2;
    const name = get(row, "nome");
    const rawCpf = get(row, "cpf");
    const cpf = rawCpf.replace(/\D/g, "");
    const position = get(row, "cargo");
    const rawSalary = get(row, "salario");
    const salary = parseSalary(rawSalary);
    const startDate = get(row, "data_admissao");
    if (!name || !cpf || !/^[\d.\-\s]+$/.test(rawCpf) || !position || !rawSalary || !Number.isFinite(salary) || !startDate) {
      errors.push(`Linha ${line}: nome, CPF, cargo, salário e data de admissão são obrigatórios.`);
    }
    return {
      name,
      cpf,
      position,
      department: get(row, "departamento") || get(row, "setor") || null,
      salary,
      startDate,
      email: get(row, "email") || null,
      phone: get(row, "telefone") || null,
    };
  });
  if (rows.length > 101) errors.push("O arquivo excede o limite de 100 funcionários.");
  return { employees: errors.length ? [] : employees, errors };
}
