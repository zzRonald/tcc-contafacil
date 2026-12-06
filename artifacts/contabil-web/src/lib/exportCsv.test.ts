import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { serializeCsv } from "./exportCsv.ts";

describe("CSV export provenance", () => {
  it("includes the source and reference date before the report headers", () => {
    const csv = serializeCsv(
      "financeiro_2026-12-10.csv",
      [{ description: "Serviços, mensalidade" }],
      [{ key: "description", label: "Descrição" }],
    );

    assert.equal(
      csv,
      "\uFEFFOrigem dos dados,Registros e cálculos do ContaFácil; dados demonstrativos não são registros oficiais.\nData de referência,10/12/2026\n\nDescrição\n\"Serviços, mensalidade\"",
    );
  });

  it("allows reports to identify a more specific source and date", () => {
    const csv = serializeCsv(
      "carteira.csv",
      [],
      [{ key: "company", label: "Empresa" }],
      { source: "Carteira ContaFácil", referenceDate: "31/12/2026" },
    );

    assert.match(csv, /Origem dos dados,Carteira ContaFácil/);
    assert.match(csv, /Data de referência,31\/12\/2026/);
    assert.match(csv, /\n\nEmpresa\n$/);
  });
});
