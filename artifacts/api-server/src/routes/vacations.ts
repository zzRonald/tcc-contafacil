import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { vacationsTable, employeesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

function serializeVacation(v: typeof vacationsTable.$inferSelect) {
  return { ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() };
}

router.get("/companies/:companyId/vacations", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const vacations = await db.select().from(vacationsTable).where(eq(vacationsTable.companyId, companyId));
  res.json(vacations.map(serializeVacation));
});

router.post("/companies/:companyId/vacations", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const { employeeId, startDate, endDate, notes, status } = req.body;
  if (!employeeId || !startDate || !endDate) { res.status(400).json({ error: "Missing required fields" }); return; }

  const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, employeeId));
  const employeeName = employee?.name ?? "Unknown";

  const [vacation] = await db.insert(vacationsTable).values({
    companyId, employeeId, employeeName, startDate, endDate,
    status: status ?? "scheduled", notes: notes ?? null,
  }).returning();

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "schedule",
    entity: "vacation",
    entityId: vacation!.id,
    entityName: employeeName,
    details: { companyId, employeeId, startDate, endDate },
    ipAddress: req.ip ?? null,
  });

  res.status(201).json(serializeVacation(vacation!));
});

router.patch("/companies/:companyId/vacations/:vacationId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawV = Array.isArray(req.params.vacationId) ? req.params.vacationId[0] : req.params.vacationId;
  const companyId = parseInt(rawC!, 10);
  const vacationId = parseInt(rawV!, 10);
  const updates: Record<string, unknown> = {};
  for (const f of ["startDate", "endDate", "status", "notes"]) {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  }
  const [vacation] = await db.update(vacationsTable).set(updates).where(and(eq(vacationsTable.companyId, companyId), eq(vacationsTable.id, vacationId))).returning();
  if (!vacation) { res.status(404).json({ error: "Vacation not found" }); return; }

  const statusActionMap: Record<string, string> = {
    approved: "approve", cancelled: "cancel", completed: "complete",
  };
  const action = (req.body.status && statusActionMap[req.body.status]) ?? "update";
  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action,
    entity: "vacation",
    entityId: vacation.id,
    entityName: vacation.employeeName,
    details: { companyId, changes: updates },
    ipAddress: req.ip ?? null,
  });

  res.json(serializeVacation(vacation));
});

router.delete("/companies/:companyId/vacations/:vacationId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawV = Array.isArray(req.params.vacationId) ? req.params.vacationId[0] : req.params.vacationId;
  const companyId = parseInt(rawC!, 10);
  const vacationId = parseInt(rawV!, 10);
  await db.delete(vacationsTable).where(and(eq(vacationsTable.companyId, companyId), eq(vacationsTable.id, vacationId)));

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "delete",
    entity: "vacation",
    entityId: vacationId,
    details: { companyId },
    ipAddress: req.ip ?? null,
  });

  res.sendStatus(204);
});

export default router;
