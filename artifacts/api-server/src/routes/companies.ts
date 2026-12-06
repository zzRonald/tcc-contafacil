import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { companiesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";
import { isValidCnpj, normalizeCnpj } from "../lib/cnpj";
import { CreateCompanyBody, UpdateCompanyBody } from "@workspace/api-zod";

const router: IRouter = Router();

function serializeCompany(c: typeof companiesTable.$inferSelect) {
  return { ...c, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() };
}

router.get("/companies", requireAuth, async (req, res): Promise<void> => {
  const user = req.user!;
  let companies;
  if (user.role === "admin") {
    companies = await db.select().from(companiesTable);
  } else if (user.role === "accountant") {
    companies = await db.select().from(companiesTable).where(eq(companiesTable.accountantId, user.userId));
  } else {
    companies = await db.select().from(companiesTable).where(eq(companiesTable.clientUserId, user.userId));
  }
  res.json(companies.map(serializeCompany));
});

router.post("/companies", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const parsed = CreateCompanyBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados da empresa inválidos." }); return; }
  const { name, cnpj, address, phone, email, accountantId, clientUserId, sector, taxRegime, status } = parsed.data;
  if (name.trim().length < 2) { res.status(400).json({ error: "A razão social deve ter ao menos 2 caracteres." }); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "E-mail inválido." }); return;
  }
  if (typeof cnpj !== "string" || !isValidCnpj(cnpj)) {
    res.status(400).json({ error: "Informe um CNPJ válido para cadastrar a empresa." });
    return;
  }
  const normalizedCnpj = normalizeCnpj(cnpj);

  const [company] = await db.insert(companiesTable).values({
    name, cnpj: normalizedCnpj, address, phone, email,
    accountantId: req.user!.role === "admin" ? (accountantId ?? req.user!.userId) : req.user!.userId,
    clientUserId: req.user!.role === "admin" ? clientUserId : undefined,
    sector,
    taxRegime,
    status: status ?? "active",
  }).returning();

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "create",
    entity: "company",
    entityId: company!.id,
    entityName: name,
    details: { cnpj: normalizedCnpj, sector },
    ipAddress: req.ip ?? null,
  });

  res.status(201).json(serializeCompany(company!));
});

router.get("/companies/:id", requireAuth, requireCompanyAccess("id"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, id));
  if (!company) { res.status(404).json({ error: "Company not found" }); return; }
  res.json(serializeCompany(company));
});

router.patch("/companies/:id", requireAuth, requireRole("admin", "accountant"), requireCompanyAccess("id"), async (req, res): Promise<void> => {
  const parsed = UpdateCompanyBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados da empresa inválidos." }); return; }
  if (parsed.data.name !== undefined && parsed.data.name.trim().length < 2) {
    res.status(400).json({ error: "A razão social deve ter ao menos 2 caracteres." }); return;
  }
  if (parsed.data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.data.email)) {
    res.status(400).json({ error: "E-mail inválido." }); return;
  }
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  const updates: Record<string, unknown> = {};
  const fields = ["name", "cnpj", "address", "phone", "email", "accountantId", "clientUserId", "sector", "taxRegime", "status"];
  for (const f of fields) {
    if (req.user!.role !== "admin" && (f === "accountantId" || f === "clientUserId")) continue;
    const value = parsed.data[f as keyof typeof parsed.data];
    if (value !== undefined) updates[f] = value;
  }
  if (req.body.cnpj !== undefined) {
    if (typeof req.body.cnpj !== "string" || !isValidCnpj(req.body.cnpj)) {
      res.status(400).json({ error: "CNPJ inválido." });
      return;
    }
    updates.cnpj = normalizeCnpj(req.body.cnpj);
  }
  if (!Object.keys(updates).length) { res.status(400).json({ error: "Nenhum campo válido para atualizar." }); return; }
  const [company] = await db.update(companiesTable).set(updates).where(eq(companiesTable.id, id)).returning();
  if (!company) { res.status(404).json({ error: "Company not found" }); return; }

  const action = req.body.status === "inactive" ? "deactivate" : req.body.status === "active" ? "activate" : "update";
  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action,
    entity: "company",
    entityId: company.id,
    entityName: company.name,
    details: { changes: updates },
    ipAddress: req.ip ?? null,
  });

  res.json(serializeCompany(company));
});

router.delete("/companies/:id", requireAuth, requireRole("admin", "accountant"), requireCompanyAccess("id"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  const [company] = await db.select({ name: companiesTable.name }).from(companiesTable).where(eq(companiesTable.id, id));
  await db.update(companiesTable).set({ status: "inactive" }).where(eq(companiesTable.id, id));

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "deactivate",
    entity: "company",
    entityId: id,
    entityName: company?.name ?? null,
    details: { softDelete: true },
    ipAddress: req.ip ?? null,
  });

  res.sendStatus(204);
});

export default router;
