import { Router, type IRouter } from "express";
import { desc, eq, and, gte, lte, or } from "drizzle-orm";
import { db } from "@workspace/db";
import { auditLogsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/audit-logs", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  try {
    const { entity, action, fromDate, toDate, page = "1", limit = "50" } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];

    if (entity) conditions.push(eq(auditLogsTable.entity, entity));
    if (action) conditions.push(eq(auditLogsTable.action, action));
    if (fromDate) conditions.push(gte(auditLogsTable.createdAt, new Date(fromDate)));
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      conditions.push(lte(auditLogsTable.createdAt, to));
    }

    const query = db.select().from(auditLogsTable);
    const rows = conditions.length > 0
      ? await query.where(and(...conditions)).orderBy(desc(auditLogsTable.createdAt)).limit(limitNum).offset(offset)
      : await query.orderBy(desc(auditLogsTable.createdAt)).limit(limitNum).offset(offset);

    res.json(rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao buscar logs de auditoria." });
  }
});

export default router;
