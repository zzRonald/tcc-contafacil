import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { feesTable, companiesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

function serialize(r: typeof feesTable.$inferSelect) {
  return { ...r, amount: parseFloat(r.amount), createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}

// All fees across all companies the accountant manages
router.get("/fees", requireAuth, async (req, res): Promise<void> => {
  const user = req.user!;
  let companyIds: number[] = [];
  if (user.role === "admin") {
    const cos = await db.select({ id: companiesTable.id }).from(companiesTable);
    companyIds = cos.map((c) => c.id);
  } else if (user.role === "accountant") {
    const cos = await db.select({ id: companiesTable.id }).from(companiesTable).where(eq(companiesTable.accountantId, user.userId));
    companyIds = cos.map((c) => c.id);
  } else {
    const cos = await db.select({ id: companiesTable.id }).from(companiesTable).where(eq(companiesTable.clientUserId, user.userId));
    companyIds = cos.map((c) => c.id);
  }
  if (!companyIds.length) { res.json([]); return; }
  const { inArray } = await import("drizzle-orm");
  const records = await db.select().from(feesTable).where(inArray(feesTable.companyId, companyIds));
  res.json(records.map(serialize));
});

// Per-company fees
router.get("/companies/:companyId/fees", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const records = await db.select().from(feesTable).where(eq(feesTable.companyId, companyId));
  res.json(records.map(serialize));
});

router.post("/companies/:companyId/fees", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const { month, year, amount, status, paidAt, notes } = req.body;
  if (!month || !year || amount == null) { res.status(400).json({ error: "month, year and amount are required" }); return; }
  const [record] = await db.insert(feesTable).values({
    companyId, month, year, amount: String(amount), status: status ?? "pending", paidAt, notes,
  }).returning();
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "create", entity: "fee", entityId: record!.id, entityName: `${month}/${year}`,
    details: { companyId, amount }, ipAddress: req.ip ?? null,
  });
  res.status(201).json(serialize(record!));
});

router.patch("/companies/:companyId/fees/:id", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const companyId = parseInt(rawC!, 10);
  const id = parseInt(rawI!, 10);
  const updates: Record<string, unknown> = {};
  for (const f of ["month", "year", "status", "paidAt", "notes"]) {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  }
  if (req.body.amount !== undefined) updates.amount = String(req.body.amount);
  const [record] = await db.update(feesTable).set(updates).where(and(eq(feesTable.companyId, companyId), eq(feesTable.id, id))).returning();
  if (!record) { res.status(404).json({ error: "Not found" }); return; }
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "update", entity: "fee", entityId: id, entityName: `${record.month}/${record.year}`,
    details: { companyId, changes: updates }, ipAddress: req.ip ?? null,
  });
  res.json(serialize(record));
});

router.delete("/companies/:companyId/fees/:id", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const companyId = parseInt(rawC!, 10);
  const id = parseInt(rawI!, 10);
  await db.delete(feesTable).where(and(eq(feesTable.companyId, companyId), eq(feesTable.id, id)));
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "delete", entity: "fee", entityId: id,
    details: { companyId }, ipAddress: req.ip ?? null,
  });
  res.sendStatus(204);
});

export default router;
