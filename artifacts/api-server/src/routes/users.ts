import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { hashPassword } from "../lib/auth";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/users", requireAuth, requireRole("admin", "accountant"), async (_req, res): Promise<void> => {
  const users = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
    email: usersTable.email,
    role: usersTable.role,
    companyId: usersTable.companyId,
    createdAt: usersTable.createdAt,
  }).from(usersTable);
  res.json(users.map(u => ({ ...u, createdAt: u.createdAt.toISOString() })));
});

router.post("/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const { name, username, password, email, role, companyId } = req.body;
  if (!name || !username || !password || !role) {
    res.status(400).json({ error: "Missing required fields" });
    return;
  }

  const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, username));
  if (existing) {
    res.status(400).json({ error: "Username already exists" });
    return;
  }

  const [user] = await db.insert(usersTable).values({
    name,
    username,
    passwordHash: hashPassword(password),
    email: email ?? null,
    role,
    companyId: companyId ?? null,
  }).returning();

  res.status(201).json({
    id: user!.id, name: user!.name, username: user!.username,
    email: user!.email, role: user!.role, companyId: user!.companyId,
    createdAt: user!.createdAt.toISOString(),
  });
});

router.get("/users/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ id: user.id, name: user.name, username: user.username, email: user.email, role: user.role, companyId: user.companyId, createdAt: user.createdAt.toISOString() });
});

router.patch("/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  const { name, email, password, role, companyId } = req.body;
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (email !== undefined) updates.email = email;
  if (password !== undefined) updates.passwordHash = hashPassword(password);
  if (role !== undefined) updates.role = role;
  if (companyId !== undefined) updates.companyId = companyId;

  const [user] = await db.update(usersTable).set(updates).where(eq(usersTable.id, id)).returning();
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  res.json({ id: user.id, name: user.name, username: user.username, email: user.email, role: user.role, companyId: user.companyId, createdAt: user.createdAt.toISOString() });
});

router.delete("/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw!, 10);
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.sendStatus(204);
});

export default router;
