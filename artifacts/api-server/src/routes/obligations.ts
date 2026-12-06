import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { obligationsTable, companiesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

const obligationTypes = ["declaracao", "pagamento", "entrega", "registro"] as const;
const obligationStatuses = ["pending", "submitted", "late", "na"] as const;
function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function serialize(r: typeof obligationsTable.$inferSelect) {
  return {
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

// All obligations across all companies the accountant manages
router.get("/obligations", requireAuth, async (req, res): Promise<void> => {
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
  const { sql: sqlFn, inArray } = await import("drizzle-orm");
  const records = await db.select().from(obligationsTable).where(inArray(obligationsTable.companyId, companyIds));
  res.json(records.map(serialize));
});

// Per-company obligations
router.get("/companies/:companyId/obligations", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const records = await db.select().from(obligationsTable).where(eq(obligationsTable.companyId, companyId));
  res.json(records.map(serialize));
});

router.post("/companies/:companyId/obligations", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const { name, description, type, dueDate, referenceMonth, referenceYear, status, notes } = req.body;
  if (typeof name !== "string" || !name.trim() || name.length > 160 || !isValidDate(dueDate)) {
    res.status(400).json({ error: "Informe nome e prazo válidos para a obrigação." }); return;
  }
  if (type !== undefined && !obligationTypes.includes(type)) {
    res.status(400).json({ error: "Tipo de obrigação inválido." }); return;
  }
  if ((referenceMonth != null && (!Number.isInteger(referenceMonth) || referenceMonth < 1 || referenceMonth > 12)) ||
    (referenceYear != null && (!Number.isInteger(referenceYear) || referenceYear < 2000 || referenceYear > 2100)) ||
    ((referenceMonth == null) !== (referenceYear == null))) {
    res.status(400).json({ error: "Informe mês e ano de competência válidos em conjunto." }); return;
  }
  if (status !== undefined && !obligationStatuses.includes(status)) {
    res.status(400).json({ error: "Status de obrigação inválido." }); return;
  }
  const [record] = await db.insert(obligationsTable).values({
    companyId, name, description, type: type ?? "declaracao",
    dueDate, referenceMonth, referenceYear, status: status ?? "pending", notes,
  }).returning();
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "create", entity: "obligation", entityId: record!.id, entityName: name,
    details: { companyId, dueDate }, ipAddress: req.ip ?? null,
  });
  res.status(201).json(serialize(record!));
});

router.patch("/companies/:companyId/obligations/:id", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const companyId = parseInt(rawC!, 10);
  const id = parseInt(rawI!, 10);
  const { name, type, dueDate, referenceMonth, referenceYear, status } = req.body;
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > 160)) {
    res.status(400).json({ error: "Informe um nome válido para a obrigação." }); return;
  }
  if (type !== undefined && !obligationTypes.includes(type)) {
    res.status(400).json({ error: "Tipo de obrigação inválido." }); return;
  }
  if (dueDate !== undefined && !isValidDate(dueDate)) {
    res.status(400).json({ error: "Informe um prazo válido." }); return;
  }
  if (status !== undefined && !obligationStatuses.includes(status)) {
    res.status(400).json({ error: "Status de obrigação inválido." }); return;
  }
  if ((referenceMonth !== undefined && referenceMonth !== null && (!Number.isInteger(referenceMonth) || referenceMonth < 1 || referenceMonth > 12)) ||
    (referenceYear !== undefined && referenceYear !== null && (!Number.isInteger(referenceYear) || referenceYear < 2000 || referenceYear > 2100)) ||
    ((referenceMonth === null) !== (referenceYear === null)) ||
    (referenceMonth !== undefined && referenceYear === undefined) ||
    (referenceYear !== undefined && referenceMonth === undefined)) {
    res.status(400).json({ error: "Informe mês e ano de competência válidos em conjunto." }); return;
  }
  const updates: Record<string, unknown> = {};
  for (const f of ["name", "description", "type", "dueDate", "referenceMonth", "referenceYear", "status", "notes"]) {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  }
  const [record] = await db.update(obligationsTable).set(updates).where(and(eq(obligationsTable.companyId, companyId), eq(obligationsTable.id, id))).returning();
  if (!record) { res.status(404).json({ error: "Not found" }); return; }
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "update", entity: "obligation", entityId: id, entityName: record.name,
    details: { companyId, changes: updates }, ipAddress: req.ip ?? null,
  });
  res.json(serialize(record));
});

router.delete("/companies/:companyId/obligations/:id", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const companyId = parseInt(rawC!, 10);
  const id = parseInt(rawI!, 10);
  await db.delete(obligationsTable).where(and(eq(obligationsTable.companyId, companyId), eq(obligationsTable.id, id)));
  await logAudit({
    userId: req.user!.userId, username: req.user!.username, role: req.user!.role,
    action: "delete", entity: "obligation", entityId: id,
    details: { companyId }, ipAddress: req.ip ?? null,
  });
  res.sendStatus(204);
});

export default router;
