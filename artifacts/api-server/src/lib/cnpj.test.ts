import assert from "node:assert/strict";
import test from "node:test";
import { CnpjLookupError, isValidCnpj, lookupCnpj, normalizeCnpj } from "./cnpj.ts";

test("CNPJ validator accepts the Receita Federal alphanumeric example", () => {
  assert.equal(isValidCnpj("12.ABC.345/01DE-35"), true);
  assert.equal(normalizeCnpj("12.ABC.345/01DE-35"), "12ABC34501DE35");
});

test("CNPJ validator rejects incorrect check digits and invalid characters", () => {
  assert.equal(isValidCnpj("12.ABC.345/01DE-36"), false);
  assert.equal(isValidCnpj("12.ABC.345/01DÉ-35"), false);
  assert.equal(isValidCnpj("11111111111111"), false);
});

test("CNPJ validator retains support for existing numeric CNPJs", () => {
  assert.equal(isValidCnpj("19.131.243/0001-97"), true);
  assert.equal(isValidCnpj("19.131.243/0001-98"), false);
});

test("CNPJ lookup maps fields and marks the aggregator and consultation time", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const result = await lookupCnpj("12.ABC.345/01DE-35", {
    now: () => new Date("2026-11-28T10:00:00.000Z"),
    fetcher: async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({
        cnpj: "12ABC34501DE35",
        razao_social: "Empresa Exemplo Ltda.",
        nome_fantasia: "Exemplo",
        logradouro: "Rua Um",
        numero: "10",
        municipio: "São Paulo",
        uf: "SP",
        cnae_fiscal_descricao: "Comércio",
        descricao_situacao_cadastral: "ATIVA",
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  assert.match(requestUrl, /brasilapi\.com\.br\/api\/cnpj\/v1\/12ABC34501DE35$/);
  assert.equal(new Headers(requestInit?.headers).has("authorization"), false);
  assert.match(new Headers(requestInit?.headers).get("user-agent") ?? "", /^ContaFacil\//);
  assert.equal(result.legalName, "Empresa Exemplo Ltda.");
  assert.equal(result.address, "Rua Um, 10 · São Paulo/SP");
  assert.equal(result.registrationStatus, "ATIVA");
  assert.match(result.source, /não é a Receita Federal/);
  assert.equal(result.consultedAt, "2026-11-28T10:00:00.000Z");
});

test("CNPJ lookup validates before making a network request", async () => {
  let called = false;
  await assert.rejects(
    lookupCnpj("12ABC34501DE36", {
      fetcher: async () => {
        called = true;
        return new Response("{}", { status: 200 });
      },
    }),
    (error: unknown) => error instanceof CnpjLookupError && error.kind === "invalid",
  );
  assert.equal(called, false);
});

test("CNPJ lookup reports missing records separately from provider outages", async () => {
  await assert.rejects(
    lookupCnpj("12ABC34501DE35", { fetcher: async () => new Response("{}", { status: 404 }) }),
    (error: unknown) => error instanceof CnpjLookupError && error.kind === "not_found",
  );
  await assert.rejects(
    lookupCnpj("12ABC34501DE35", { fetcher: async () => new Response("{}", { status: 503 }) }),
    (error: unknown) => error instanceof CnpjLookupError && error.kind === "unavailable",
  );
  await assert.rejects(
    lookupCnpj("12ABC34501DE35", { fetcher: async () => { throw new Error("network down"); } }),
    (error: unknown) => error instanceof CnpjLookupError && error.kind === "unavailable",
  );
});

test("CNPJ lookup rejects malformed and mismatched provider responses", async () => {
  for (const body of ["not JSON", "[]", "{}", '{"razao_social":"Outro CNPJ","cnpj":"19131243000197"}']) {
    await assert.rejects(
      lookupCnpj("12ABC34501DE35", { fetcher: async () => new Response(body, { status: 200 }) }),
      (error: unknown) => error instanceof CnpjLookupError && error.kind === "unavailable",
    );
  }
});

test("CNPJ lookup stops when the timeout expires", async () => {
  await assert.rejects(
    lookupCnpj("12ABC34501DE35", {
      timeoutMs: 5,
      fetcher: async (_input, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
      }),
    }),
    (error: unknown) => error instanceof CnpjLookupError && error.kind === "unavailable",
  );
});
