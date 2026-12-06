import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { auditLogsTable, companiesTable, db, employeesTable, pool, usersTable } from "@workspace/db";

// Integration tests must use the local development API and development database.
const apiBase = "http://127.0.0.1:80/api";
if (process.env.NODE_ENV === "production") throw new Error("Execute este teste somente no ambiente de desenvolvimento.");
const runId = randomUUID();
const createdUsers: number[] = [];
const createdCompanies: number[] = [];
let assertions = 0;

async function request<T = unknown>(path: string, status: number, token?: string, body?: unknown, method?: string): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(response.status, status, `${method ?? "request"} ${path}: expected ${status}, got ${response.status}`);
  assertions += 1;
  return (response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : await response.text()) as T;
}

async function fixtureUser(role: "admin" | "accountant" | "client") {
  const username = `test_fiscal_${role}_${createdUsers.length}_${runId}`;
  const password = randomBytes(24).toString("hex");
  const passwordHash = createHash("sha256").update(password + "contafacil_salt").digest("hex");
  const [user] = await db.insert(usersTable).values({
    name: "Teste de integração fiscal",
    username,
    passwordHash,
    role,
  }).returning({ id: usersTable.id });
  createdUsers.push(user!.id);
  const session = await request<{ token: string }>("/auth/login", 200, undefined, { username, password });
  return session.token as string;
}

async function fixtureCompany(token: string) {
  const company = await request<{ id: number; cnpj: string; taxRegime: string }>("/companies", 201, token, {
    name: `TESTE-API-FISCAL-${runId}-${createdCompanies.length}`,
    cnpj: "12.ABC.345/01DE-35",
    taxRegime: "outro",
  });
  createdCompanies.push(company.id);
  assert.equal(company.cnpj, "12ABC34501DE35");
  assert.equal(company.taxRegime, "outro");
  return company.id as number;
}

const employee = {
  name: "Funcionário de teste",
  cpf: "52998224725",
  position: "Analista",
  salary: 3200.5,
  startDate: "2024-02-29",
};

try {
  await request("/healthz", 200);
  const accountant = await fixtureUser("accountant");
  const otherAccountant = await fixtureUser("accountant");
  const client = await fixtureUser("client");
  const admin = await fixtureUser("admin");
  const companyId = await fixtureCompany(accountant);
  const otherCompanyId = await fixtureCompany(otherAccountant);
  const importPath = `/companies/${companyId}/employees/import`;

  await request("/cnpj/12ABC34501DE35", 401);
  await request("/cnpj/12ABC34501DE35", 403, client);
  await request("/cnpj/12ABC34501DE36", 400, accountant);
  if (process.argv.includes("--live-cnpj")) {
    // The example CNPJ is documented publicly by BrasilAPI. Print no registration payload.
    const lookup = await request<{ source: string; consultedAt: string; cnpj: string }>(
      "/cnpj/19131243000197", 200, accountant,
    );
    assert.equal(lookup.cnpj, "19131243000197");
    assert.match(lookup.source, /não é a Receita Federal/);
    assert.ok(Number.isFinite(new Date(lookup.consultedAt).getTime()));
  }
  await request("/companies", 400, accountant, { name: "CNPJ inválido", cnpj: "11111111111111" });
  await request(`/companies/${companyId}`, 400, accountant, { cnpj: 123 }, "PATCH");
  const edited = await request<{ cnpj: string }>(`/companies/${companyId}`, 200, accountant, {
    name: `TESTE-API-FISCAL-${runId}-EDITADO`, cnpj: "12ABC34501DE35",
  }, "PATCH");
  assert.equal(edited.cnpj, "12ABC34501DE35");

  await request(`/companies/${companyId}/fiscal-integrations`, 401);
  await request(`/companies/${companyId}/fiscal-integrations`, 403, otherAccountant);
  await request(`/companies/${companyId}/fiscal-integrations`, 403, client);
  const status = await request<{
    esocial: { onlineTransmissionEnabled: boolean };
    nfse: { onlineTransmissionEnabled: boolean; environment: string };
  }>(`/companies/${companyId}/fiscal-integrations`, 200, accountant);
  assert.equal(status.esocial.onlineTransmissionEnabled, false);
  assert.equal(status.nfse.onlineTransmissionEnabled, false);
  assert.equal(status.nfse.environment, "not_configured");
  await request(`/companies/${companyId}/fiscal-integrations`, 200, admin);

  await request(importPath, 401, undefined, { authorized: true, employees: [employee] });
  await request(importPath, 403, client, { authorized: true, employees: [employee] });
  await request(importPath, 403, otherAccountant, { authorized: true, employees: [employee] });
  await request(`/companies/${otherCompanyId}/employees/import`, 403, accountant, {
    authorized: true, employees: [employee],
  });
  await request(importPath, 400, accountant, { authorized: false, employees: [employee] });
  await request(importPath, 400, accountant, { employees: [employee] });
  await request(importPath, 400, accountant, { authorized: true, employees: [] });
  await request(importPath, 400, accountant, {
    authorized: true, employees: [employee, { ...employee, cpf: "12345678901" }],
  });
  const before = await request<unknown[]>(`/companies/${companyId}/employees`, 200, accountant);
  assert.equal(before.length, 0, "A rejected batch must not insert its first valid row");
  await request(importPath, 400, accountant, {
    authorized: true, employees: [{ ...employee, startDate: "2025-02-29" }],
  });
  await request(importPath, 400, accountant, {
    authorized: true, employees: [employee, employee],
  });
  const result = await request<{ imported: number }>(importPath, 200, accountant, { authorized: true, employees: [employee] });
  assert.equal(result.imported, 1);
  await request(importPath, 400, accountant, { authorized: true, employees: [employee] });
  const after = await request<{ salary: number }[]>(`/companies/${companyId}/employees`, 200, accountant);
  assert.equal(after.length, 1, "A duplicate import must not create duplicate employees");
  assert.equal(after[0].salary, 3200.5);

  // No online transmission or NFS-e emission endpoint is implemented.
  await request(`/companies/${companyId}/fiscal-integrations/transmit`, 404, accountant, {});
  const [company] = await db.select({ id: companiesTable.id }).from(companiesTable)
    .where(and(eq(companiesTable.id, companyId), eq(companiesTable.cnpj, "12ABC34501DE35")));
  assert.ok(company);
  console.info(`Fiscal API integration checks passed (${assertions} HTTP checks).`);
} finally {
  // Never delete or reset any pre-existing user, employee, company, or audit log.
  if (createdCompanies.length) {
    await db.delete(employeesTable).where(inArray(employeesTable.companyId, createdCompanies));
    await db.delete(companiesTable).where(inArray(companiesTable.id, createdCompanies));
  }
  if (createdUsers.length) {
    await db.delete(auditLogsTable).where(inArray(auditLogsTable.userId, createdUsers));
    await db.delete(usersTable).where(inArray(usersTable.id, createdUsers));
  }
  await pool.end();
}
