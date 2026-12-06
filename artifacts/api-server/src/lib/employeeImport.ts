export interface EmployeeImportRow {
  name: string;
  cpf: string;
  position: string;
  department?: string | null;
  salary: number;
  startDate: string;
  email?: string | null;
  phone?: string | null;
}

export function isValidCpf(input: string): boolean {
  if (/[^\d.\-\s]/.test(input)) return false;
  const cpf = input.replace(/\D/g, "");
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;

  const digit = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(cpf[index]) * (length + 1 - index);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateEmployeeImport(rows: EmployeeImportRow[]): string | null {
  if (rows.length < 1 || rows.length > 100) return "A importação deve conter de 1 a 100 funcionários.";
  const seenCpfs = new Set<string>();

  for (const [index, row] of rows.entries()) {
    const number = index + 1;
    if (row.name.trim().length < 2) return `Linha ${number}: informe um nome com pelo menos 2 caracteres.`;
    if (!isValidCpf(row.cpf)) return `Linha ${number}: CPF inválido.`;
    const cpf = row.cpf.replace(/\D/g, "");
    if (seenCpfs.has(cpf)) return `Linha ${number}: CPF repetido no arquivo.`;
    seenCpfs.add(cpf);
    if (!row.position.trim()) return `Linha ${number}: informe o cargo.`;
    if (!Number.isFinite(row.salary) || row.salary < 0) return `Linha ${number}: salário inválido.`;
    if (!isCalendarDate(row.startDate)) return `Linha ${number}: data de admissão inválida (use AAAA-MM-DD).`;
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return `Linha ${number}: e-mail inválido.`;
  }

  return null;
}
