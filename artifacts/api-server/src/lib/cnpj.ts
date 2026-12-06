export const CNPJ_SOURCE = "BrasilAPI (agregador público; não é a Receita Federal)";
export const CNPJ_SOURCE_URL = "https://brasilapi.com.br/docs";

export type CnpjLookupErrorKind = "invalid" | "not_found" | "unavailable";

export class CnpjLookupError extends Error {
  readonly kind: CnpjLookupErrorKind;

  constructor(kind: CnpjLookupErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.name = "CnpjLookupError";
  }
}

export function normalizeCnpj(input: string): string {
  return input.replace(/[.\-/\s]/g, "").toUpperCase();
}

function calculateCheckDigit(value: string): number {
  let sum = 0;
  let weight = 2;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    sum += (value.charCodeAt(index) - 48) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(input: string): boolean {
  if (/[^\da-z./\-\s]/i.test(input)) return false;
  const cnpj = normalizeCnpj(input);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const firstDigit = calculateCheckDigit(cnpj.slice(0, 12));
  const secondDigit = calculateCheckDigit(`${cnpj.slice(0, 12)}${firstDigit}`);
  return cnpj.endsWith(`${firstDigit}${secondDigit}`);
}

export interface CnpjLookupResult {
  cnpj: string;
  legalName: string;
  tradeName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  sector: string | null;
  registrationStatus: string | null;
  source: string;
  sourceUrl: string;
  consultedAt: string;
}

type LookupOptions = {
  fetcher?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
};

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function joinAddress(data: Record<string, unknown>): string | null {
  const street = stringOrNull(data.logradouro);
  const number = stringOrNull(data.numero);
  const complement = stringOrNull(data.complemento);
  const district = stringOrNull(data.bairro);
  const city = stringOrNull(data.municipio);
  const state = stringOrNull(data.uf);
  const postalCode = stringOrNull(data.cep);

  const line1 = [street, number].filter(Boolean).join(", ");
  const cityState = [city, state].filter(Boolean).join("/");
  const address = [line1, complement, district, cityState, postalCode].filter(Boolean).join(" · ");
  return address || null;
}

export async function lookupCnpj(input: string, options: LookupOptions = {}): Promise<CnpjLookupResult> {
  if (!isValidCnpj(input)) {
    throw new CnpjLookupError("invalid", "CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.");
  }

  const cnpj = normalizeCnpj(input);
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);

  try {
    const response = await fetcher(
      `https://brasilapi.com.br/api/cnpj/v1/${encodeURIComponent(cnpj)}`,
      {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "ContaFacil/1.0 (consulta cadastral)",
        },
      },
    );
    if (response.status === 404) {
      throw new CnpjLookupError("not_found", "CNPJ não encontrado pela fonte pública consultada.");
    }
    if (!response.ok) {
      throw new CnpjLookupError("unavailable", "A fonte pública não conseguiu concluir a consulta. Tente novamente ou preencha manualmente.");
    }

    const raw: unknown = await response.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new CnpjLookupError("unavailable", "A fonte pública retornou uma resposta inválida.");
    }
    const data = raw as Record<string, unknown>;
    const legalName = stringOrNull(data.razao_social) ?? stringOrNull(data.nome_empresarial);
    if (!legalName) {
      throw new CnpjLookupError("unavailable", "A fonte pública não retornou uma razão social utilizável.");
    }
    const returnedCnpj = stringOrNull(data.cnpj);
    if (returnedCnpj && normalizeCnpj(returnedCnpj) !== cnpj) {
      throw new CnpjLookupError("unavailable", "A fonte pública retornou dados para outro CNPJ.");
    }

    const phone = stringOrNull(data.ddd_telefone_1) ?? stringOrNull(data.telefone);
    return {
      cnpj,
      legalName,
      tradeName: stringOrNull(data.nome_fantasia),
      address: joinAddress(data),
      phone,
      email: stringOrNull(data.email),
      sector: stringOrNull(data.cnae_fiscal_descricao),
      registrationStatus: stringOrNull(data.descricao_situacao_cadastral),
      source: CNPJ_SOURCE,
      sourceUrl: CNPJ_SOURCE_URL,
      consultedAt: (options.now?.() ?? new Date()).toISOString(),
    };
  } catch (error) {
    if (error instanceof CnpjLookupError) throw error;
    throw new CnpjLookupError(
      "unavailable",
      "A fonte pública está indisponível no momento. Você pode continuar o cadastro manualmente.",
    );
  } finally {
    clearTimeout(timeout);
  }
}
