import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { db } from "@workspace/db";
import { invitesTable, companiesTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

function generateCode(): string {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

router.get("/invites", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const user = req.user!;
    const invites = user.role === "admin"
      ? await db.select().from(invitesTable)
      : await db.select().from(invitesTable).where(eq(invitesTable.accountantId, user.userId));

    const withCompany = await Promise.all(invites.map(async (inv) => {
      const [company] = await db.select({ name: companiesTable.name }).from(companiesTable).where(eq(companiesTable.id, inv.companyId));
      return {
        ...inv,
        companyName: company?.name ?? null,
        createdAt: inv.createdAt.toISOString(),
        expiresAt: inv.expiresAt ? inv.expiresAt.toISOString() : null,
      };
    }));
    res.json(withCompany);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao listar convites." });
  }
});

router.post("/invites", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const user = req.user!;
    const { companyId, expiresAt } = req.body;
    if (!companyId) {
      res.status(400).json({ error: "Empresa obrigatória para criar convite." });
      return;
    }

    const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, Number(companyId)));
    if (!company) {
      res.status(404).json({ error: "Empresa não encontrada." });
      return;
    }

    if (user.role === "accountant" && company.accountantId !== user.userId) {
      res.status(403).json({ error: "Você não tem permissão para gerar convite para esta empresa." });
      return;
    }

    const code = generateCode();
    const [invite] = await db.insert(invitesTable).values({
      code,
      companyId: Number(companyId),
      accountantId: user.userId,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    }).returning();

    await logAudit({
      userId: user.userId,
      username: user.username,
      role: user.role,
      action: "generate_invite",
      entity: "invite",
      entityId: invite!.id,
      entityName: `${code} → ${company.name}`,
      details: { companyId: Number(companyId), code, expiresAt: expiresAt ?? null },
      ipAddress: req.ip ?? null,
    });

    res.status(201).json({
      ...invite!,
      companyName: company.name,
      createdAt: invite!.createdAt.toISOString(),
      expiresAt: invite!.expiresAt ? invite!.expiresAt.toISOString() : null,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao criar convite." });
  }
});

router.get("/invites/:code", async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
    const code = raw!.toUpperCase();
    const [invite] = await db.select().from(invitesTable).where(eq(invitesTable.code, code));
    if (!invite) {
      res.status(404).json({ error: "Código de convite inválido ou não encontrado." });
      return;
    }
    if (invite.used) {
      res.status(400).json({ error: "Este convite já foi utilizado." });
      return;
    }
    if (invite.expiresAt && new Date() > invite.expiresAt) {
      res.status(400).json({ error: "Este convite expirou." });
      return;
    }

    const [company] = await db.select({ name: companiesTable.name }).from(companiesTable).where(eq(companiesTable.id, invite.companyId));
    const [accountant] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, invite.accountantId));

    res.json({
      code: invite.code,
      companyId: invite.companyId,
      companyName: company?.name ?? "—",
      accountantName: accountant?.name ?? "—",
      used: invite.used,
      expiresAt: invite.expiresAt ? invite.expiresAt.toISOString() : null,
    });
  } catch (err) {
    res.status(500).json({ error: "Erro ao validar convite." });
  }
});

router.delete("/invites/:id", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const id = parseInt(raw!, 10);

    const [invite] = await db.select().from(invitesTable).where(eq(invitesTable.id, id));
    await db.delete(invitesTable).where(eq(invitesTable.id, id));

    await logAudit({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: "delete",
      entity: "invite",
      entityId: id,
      entityName: invite?.code ?? null,
      ipAddress: req.ip ?? null,
    });

    res.sendStatus(204);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao remover convite." });
  }
});

export default router;
