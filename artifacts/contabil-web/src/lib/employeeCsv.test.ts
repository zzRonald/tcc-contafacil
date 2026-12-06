import assert from "node:assert/strict";
import test from "node:test";
import { parseEmployeeCsv } from "./employeeCsv.ts";

test("employee CSV parser supports Brazilian semicolon files and quoted fields", () => {
  const result = parseEmployeeCsv([
    "nome;cpf;cargo;departamento;salario;data_admissao;email;telefone",
    '"Maria Silva";"529.982.247-25";Analista;Financeiro;"3.200,50";2024-02-29;;',
  ].join("\r\n"));

  assert.deepEqual(result.errors, []);
  assert.equal(result.employees[0]?.name, "Maria Silva");
  assert.equal(result.employees[0]?.cpf, "52998224725");
  assert.equal(result.employees[0]?.salary, 3200.5);
});

test("employee CSV parser reports missing columns and malformed quotes", () => {
  assert.match(
    parseEmployeeCsv("nome;cpf\nMaria;52998224725").errors[0] ?? "",
    /Colunas obrigatórias ausentes/,
  );
  assert.match(
    parseEmployeeCsv('nome;cpf;cargo;salario;data_admissao\n"Maria;1;Analista;2;2024-01-01').errors[0] ?? "",
    /aspas sem fechamento/,
  );
});

test("employee CSV parser rejects duplicate headers and blank salaries", () => {
  assert.match(parseEmployeeCsv(
    "nome;cpf;cargo;salario;data_admissao;nome\nTeste;52998224725;Analista;3200;2024-02-29;Outro",
  ).errors[0] ?? "", /colunas repetidas/);
  assert.match(parseEmployeeCsv(
    "nome;cpf;cargo;salario;data_admissao\nTeste;52998224725;Analista;;2024-02-29",
  ).errors[0] ?? "", /obrigatórios/);
});
