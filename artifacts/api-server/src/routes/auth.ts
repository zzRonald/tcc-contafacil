import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { usersTable, invitesTable, companiesTable } from "@workspace/db";
import { hashPassword, verifyPassword, signToken } from "../lib/auth";
import { requireAuth } from "../middlewares/auth";
import { logAudit } from "../lib/audit";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ error: "Usuário e senha são obrigatórios." });
      return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Usuário ou senha inválidos." });
      return;
    }

    const token = signToken({
      userId: user.id,
      username: user.username,
      role: user.role,
      companyId: user.companyId ?? null,
    });

    await logAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: "login",
      entity: "user",
      entityId: user.id,
      entityName: user.name,
      ipAddress: req.ip ?? null,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        companyId: user.companyId,
        createdAt: user.createdAt.toISOString(),
      },
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao fazer login. Tente novamente." });
  }
});

router.post("/auth/register", async (req, res): Promise<void> => {
  try {
    const { name, username, password, inviteCode } = req.body;

    const errors: string[] = [];
    if (!name || String(name).trim().length < 3) errors.push("Nome deve ter ao menos 3 caracteres.");
    if (!username || String(username).trim().length < 3) errors.push("Usuário deve ter ao menos 3 caracteres.");
    if (!password || String(password).length < 6) errors.push("Senha deve ter ao menos 6 caracteres.");
    if (!inviteCode) errors.push("Código de convite é obrigatório.");
    if (errors.length > 0) {
      res.status(400).json({ error: errors.join(" ") });
      return;
    }

    const code = String(inviteCode).toUpperCase();
    const [invite] = await db.select().from(invitesTable).where(eq(invitesTable.code, code));
    if (!invite) {
      res.status(400).json({ error: "Código de convite inválido." });
      return;
    }
    if (invite.used) {
      res.status(400).json({ error: "Este convite já foi utilizado." });
      return;
    }
    if (invite.expiresAt && new Date() > invite.expiresAt) {
      res.status(400).json({ error: "Este convite expirou. Solicite um novo convite ao seu contador." });
      return;
    }

    const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, String(username).trim()));
    if (existing) {
      res.status(400).json({ error: "Nome de usuário já está em uso. Escolha outro." });
      return;
    }

    const [user] = await db.insert(usersTable).values({
      name: String(name).trim(),
      username: String(username).trim(),
      passwordHash: hashPassword(String(password)),
      role: "client",
      companyId: invite.companyId,
    }).returning();

    await db.update(invitesTable).set({ used: true, usedBy: user!.id }).where(eq(invitesTable.id, invite.id));
    await db.update(companiesTable).set({ clientUserId: user!.id }).where(eq(companiesTable.id, invite.companyId));

    await logAudit({
      userId: user!.id,
      username: user!.username,
      role: user!.role,
      action: "register",
      entity: "user",
      entityId: user!.id,
      entityName: user!.name,
      details: { inviteCode: code, companyId: invite.companyId },
      ipAddress: req.ip ?? null,
    });

    const token = signToken({
      userId: user!.id,
      username: user!.username,
      role: user!.role,
      companyId: user!.companyId ?? null,
    });

    res.status(201).json({
      token,
      user: {
        id: user!.id,
        name: user!.name,
        username: user!.username,
        email: user!.email ?? null,
        role: user!.role,
        companyId: user!.companyId,
        createdAt: user!.createdAt.toISOString(),
      },
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao criar conta. Tente novamente." });
  }
});

router.post("/auth/logout", (_req, res): void => {
  res.json({ success: true });
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId));
    if (!user) {
      res.status(404).json({ error: "Usuário não encontrado." });
      return;
    }
    res.json({
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      createdAt: user.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao buscar usuário." });
  }
});

router.patch("/auth/me", requireAuth, async (req, res): Promise<void> => {
  try {
    const [currentUser] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId));
    if (!currentUser) {
      res.status(404).json({ error: "Usuário não encontrado." });
      return;
    }

    const { name, email, currentPassword, newPassword } = req.body ?? {};
    const updates: Partial<typeof usersTable.$inferInsert> = {};

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        res.status(400).json({ error: "Nome deve ter ao menos 2 caracteres." });
        return;
      }
      updates.name = trimmed;
    }

    if (email !== undefined) {
      const trimmedEmail = String(email).trim();
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        res.status(400).json({ error: "Informe um e-mail válido." });
        return;
      }
      updates.email = trimmedEmail || null;
    }

    if (newPassword !== undefined && String(newPassword).length > 0) {
      if (!currentPassword || !verifyPassword(String(currentPassword), currentUser.passwordHash)) {
        res.status(400).json({ error: "Senha atual incorreta." });
        return;
      }
      if (String(newPassword).length < 3) {
        res.status(400).json({ error: "A nova senha deve ter ao menos 3 caracteres." });
        return;
      }
      updates.passwordHash = hashPassword(String(newPassword));
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "Nenhuma alteração informada." });
      return;
    }

    const [updated] = await db
      .update(usersTable)
      .set(updates)
      .where(eq(usersTable.id, currentUser.id))
      .returning();

    await logAudit({
      userId: updated!.id,
      username: updated!.username,
      role: updated!.role,
      action: "update",
      entity: "user",
      entityId: updated!.id,
      entityName: updated!.name,
      details: {
        updatedName: name !== undefined,
        updatedEmail: email !== undefined,
        updatedPassword: Boolean(newPassword),
      },
      ipAddress: req.ip ?? null,
    });

    res.json({
      id: updated!.id,
      name: updated!.name,
      username: updated!.username,
      email: updated!.email,
      role: updated!.role,
      companyId: updated!.companyId,
      createdAt: updated!.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao atualizar perfil." });
  }
});

export default router;
