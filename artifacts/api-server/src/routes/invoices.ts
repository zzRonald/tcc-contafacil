import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { invoicesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

function serializeInvoice(i: typeof invoicesTable.$inferSelect) {
  return { ...i, value: parseFloat(i.value), createdAt: i.createdAt.toISOString(), updatedAt: i.updatedAt.toISOString() };
}

router.get("/companies/:companyId/invoices", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const invoices = await db.select().from(invoicesTable).where(eq(invoicesTable.companyId, companyId));
  res.json(invoices.map(serializeInvoice));
});

router.post("/companies/:companyId/invoices", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const companyId = parseInt(raw!, 10);
  const { number, description, value, date, type, status, recipient, notes } = req.body;
  if (!number || !description || value == null || !date || !type) {
    res.status(400).json({ error: "Missing required fields" }); return;
  }
  const [invoice] = await db.insert(invoicesTable).values({
    companyId, number, description, value: String(value), date, type,
    status: status ?? "emitida", recipient, notes,
  }).returning();

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "emit",
    entity: "invoice",
    entityId: invoice!.id,
    entityName: `NF ${number} — ${description}`,
    details: { companyId, type, value: parseFloat(String(value)), date, recipient },
    ipAddress: req.ip ?? null,
  });

  res.status(201).json(serializeInvoice(invoice!));
});

router.get("/companies/:companyId/invoices/:invoiceId", requireAuth, async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.invoiceId) ? req.params.invoiceId[0] : req.params.invoiceId;
  const companyId = parseInt(rawC!, 10);
  const invoiceId = parseInt(rawI!, 10);
  const [invoice] = await db.select().from(invoicesTable).where(and(eq(invoicesTable.companyId, companyId), eq(invoicesTable.id, invoiceId)));
  if (!invoice) { res.status(404).json({ error: "Invoice not found" }); return; }
  res.json(serializeInvoice(invoice));
});

router.patch("/companies/:companyId/invoices/:invoiceId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.invoiceId) ? req.params.invoiceId[0] : req.params.invoiceId;
  const companyId = parseInt(rawC!, 10);
  const invoiceId = parseInt(rawI!, 10);
  const updates: Record<string, unknown> = {};
  for (const f of ["number", "description", "date", "type", "status", "recipient", "notes"]) {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  }
  if (req.body.value !== undefined) updates.value = String(req.body.value);
  const [invoice] = await db.update(invoicesTable).set(updates).where(and(eq(invoicesTable.companyId, companyId), eq(invoicesTable.id, invoiceId))).returning();
  if (!invoice) { res.status(404).json({ error: "Invoice not found" }); return; }

  const action = req.body.status === "cancelada" ? "cancel" : "update";
  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action,
    entity: "invoice",
    entityId: invoice.id,
    entityName: `NF ${invoice.number} — ${invoice.description}`,
    details: { companyId, changes: updates },
    ipAddress: req.ip ?? null,
  });

  res.json(serializeInvoice(invoice));
});

router.delete("/companies/:companyId/invoices/:invoiceId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
  const rawI = Array.isArray(req.params.invoiceId) ? req.params.invoiceId[0] : req.params.invoiceId;
  const companyId = parseInt(rawC!, 10);
  const invoiceId = parseInt(rawI!, 10);
  await db.delete(invoicesTable).where(and(eq(invoicesTable.companyId, companyId), eq(invoicesTable.id, invoiceId)));

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "delete",
    entity: "invoice",
    entityId: invoiceId,
    details: { companyId },
    ipAddress: req.ip ?? null,
  });

  res.sendStatus(204);
});

export default router;
