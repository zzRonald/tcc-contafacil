import { asc, and, eq } from "drizzle-orm";
import { Router, type IRouter, type Request } from "express";
import {
  CreateCompanyMessageBody,
  ListCompanyMessagesResponse,
  ListCompanyMessagesResponseItem,
} from "@workspace/api-zod";
import { db, messagesTable, documentsTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";

const router: IRouter = Router();

function companyIdFromRequest(req: Request): number {
  const raw = req.params.companyId;
  return Number(Array.isArray(raw) ? raw[0] : raw);
}

function serializeMessage(message: typeof messagesTable.$inferSelect) {
  return { ...message, createdAt: message.createdAt.toISOString() };
}

router.use("/companies/:companyId/messages", requireAuth, requireCompanyAccess());

router.get("/companies/:companyId/messages", async (req, res): Promise<void> => {
  const companyId = companyIdFromRequest(req);
  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.companyId, companyId))
    .orderBy(asc(messagesTable.createdAt));
  res.json(ListCompanyMessagesResponse.parse(messages.map(serializeMessage)));
});

router.post(
  "/companies/:companyId/messages",
  requireRole("admin", "accountant", "client"),
  async (req, res): Promise<void> => {
    const parsed = CreateCompanyMessageBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.body.trim()) {
      res.status(400).json({ error: "Escreva uma mensagem antes de enviar." });
      return;
    }

    const companyId = companyIdFromRequest(req);
    const documentId = parsed.data.documentId ?? null;
    if (documentId != null) {
      const [document] = await db
        .select({ id: documentsTable.id })
        .from(documentsTable)
        .where(and(
          eq(documentsTable.id, documentId),
          eq(documentsTable.companyId, companyId),
        ));
      if (!document) {
        res.status(404).json({ error: "Documento vinculado não encontrado." });
        return;
      }
    }

    const [sender] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.userId));
    if (!sender) {
      res.status(401).json({ error: "Sessão inválida. Entre novamente." });
      return;
    }

    const [message] = await db.insert(messagesTable).values({
      companyId,
      documentId,
      senderId: req.user!.userId,
      senderName: sender.name,
      senderRole: req.user!.role as "admin" | "accountant" | "client",
      body: parsed.data.body.trim(),
    }).returning();

    res.status(201).json(ListCompanyMessagesResponseItem.parse(serializeMessage(message!)));
  },
);

export default router;
