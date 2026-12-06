import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { financialsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

function serializeFinancial(r: typeof financialsTable.$inferSelect) {
  return {
    ...r,
    revenue: parseFloat(r.revenue), expenses: parseFloat(r.expenses),
    profit: parseFloat(r.profit), taxes: parseFloat(r.taxes),
    createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
  };
}

router.get("/companies/:companyId/financials", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const records = await db.select().from(financialsTable).where(eq(financialsTable.companyId, companyId));
  res.json(records.map(serializeFinancial));
});

router.post("/companies/:companyId/financials", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const { month, year, revenue, expenses, profit, taxes, notes } = req.body;
  if (month == null || year == null || revenue == null || expenses == null || profit == null || taxes == null) {
    res.status(400).json({ error: "Missing required fields" }); return;
  }
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100 ||
    ![revenue, expenses, profit, taxes].every((value) => Number.isFinite(Number(value))) ||
    Number(revenue) < 0 || Number(expenses) < 0 || Number(taxes) < 0) {
    res.status(400).json({ error: "Informe período e valores financeiros válidos." }); return;
  }
  const [existingPeriod] = await db.select({ id: financialsTable.id }).from(financialsTable).where(and(
    eq(financialsTable.companyId, companyId),
    eq(financialsTable.month, month),
    eq(financialsTable.year, year),
  ));
  if (existingPeriod) {
    res.status(409).json({ error: "Já existe um registro financeiro para este período. Edite o registro existente." }); return;
  }
  const [record] = await db.insert(financialsTable).values({
    companyId, month, year,
    revenue: String(revenue), expenses: String(expenses),
    profit: String(profit), taxes: String(taxes), notes,
  }).returning();

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "create",
    entity: "financial",
    entityId: record!.id,
    entityName: `${month}/${year}`,
    details: { companyId, month, year, revenue: Number(revenue), expenses: Number(expenses), profit: Number(profit), taxes: Number(taxes) },
    ipAddress: req.ip ?? null,
  });

  res.status(201).json(serializeFinancial(record!));
});

router.patch("/companies/:companyId/financials/:financialId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawF = Array.isArray(req.params.financialId) ? req.params.financialId[0] : req.params.financialId;
  const companyId = parseInt(rawC!, 10);
  const financialId = parseInt(rawF!, 10);
  const updates: Record<string, unknown> = {};
  for (const f of ["notes"]) { if (req.body[f] !== undefined) updates[f] = req.body[f]; }
  for (const f of ["revenue", "expenses", "profit", "taxes"]) {
    if (req.body[f] !== undefined) {
      if (!Number.isFinite(Number(req.body[f])) || (f !== "profit" && Number(req.body[f]) < 0)) {
        res.status(400).json({ error: `Valor inválido para ${f}.` }); return;
      }
      updates[f] = String(req.body[f]);
    }
  }
  const [record] = await db.update(financialsTable).set(updates).where(and(eq(financialsTable.companyId, companyId), eq(financialsTable.id, financialId))).returning();
  if (!record) { res.status(404).json({ error: "Record not found" }); return; }

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "update",
    entity: "financial",
    entityId: record.id,
    entityName: `${record.month}/${record.year}`,
    details: { companyId, changes: updates },
    ipAddress: req.ip ?? null,
  });

  res.json(serializeFinancial(record));
});

router.delete("/companies/:companyId/financials/:financialId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawF = Array.isArray(req.params.financialId) ? req.params.financialId[0] : req.params.financialId;
  const companyId = parseInt(rawC!, 10);
  const financialId = parseInt(rawF!, 10);
  await db.delete(financialsTable).where(and(eq(financialsTable.companyId, companyId), eq(financialsTable.id, financialId)));

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "delete",
    entity: "financial",
    entityId: financialId,
    details: { companyId },
    ipAddress: req.ip ?? null,
  });

  res.sendStatus(204);
});

export default router;
