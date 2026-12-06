import assert from "node:assert/strict";
import test from "node:test";
import { isValidCpf, validateEmployeeImport, type EmployeeImportRow } from "./employeeImport.ts";

const validEmployee: EmployeeImportRow = {
  name: "Maria Silva",
  cpf: "529.982.247-25",
  position: "Analista",
  department: "Financeiro",
  salary: 3200,
  startDate: "2024-02-29",
};

test("CPF validation checks both digits instead of only the length", () => {
  assert.equal(isValidCpf("529.982.247-25"), true);
  assert.equal(isValidCpf("529.982.247-26"), false);
  assert.equal(isValidCpf("11111111111"), false);
});

test("employee import validates rows and calendar dates", () => {
  assert.equal(validateEmployeeImport([validEmployee]), null);
  assert.match(
    validateEmployeeImport([{ ...validEmployee, startDate: "2025-02-29" }]) ?? "",
    /data de admissão inválida/,
  );
  assert.match(
    validateEmployeeImport([{ ...validEmployee, cpf: "12345678901" }]) ?? "",
    /CPF inválido/,
  );
});

test("employee import rejects repeated CPF values in the same file", () => {
  assert.match(
    validateEmployeeImport([validEmployee, { ...validEmployee, name: "Outra Pessoa" }]) ?? "",
    /CPF repetido/,
  );
});
