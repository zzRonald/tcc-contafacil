import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "@workspace/db";
import { employeesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";
import {
  ImportEmployeesResponse,
  ImportEmployeesBody,
  ImportEmployeesParams,
} from "@workspace/api-zod";
import { companiesTable } from "@workspace/db";
import { validateEmployeeImport } from "../lib/employeeImport";

const router: IRouter = Router();
router.use("/companies/:companyId", requireAuth, requireCompanyAccess());

function validateCpf(cpf: string): string | null {
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) return `CPF inválido: deve conter 11 dígitos (informado: ${digits.length}).`;
  if (/^(\d)\1+$/.test(digits)) return "CPF inválido: todos os dígitos são iguais.";
  return null;
}

function serializeEmployee(e: typeof employeesTable.$inferSelect) {
  return {
    ...e,
    salary: parseFloat(e.salary),
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

router.get("/companies/:companyId/employees", requireAuth, async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const companyId = parseInt(raw!, 10);
    if (isNaN(companyId)) { res.status(400).json({ error: "ID de empresa inválido." }); return; }
    const employees = await db.select().from(employeesTable).where(eq(employeesTable.companyId, companyId));
    res.json(employees.map(serializeEmployee));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao listar funcionários." });
  }
});

router.post("/companies/:companyId/employees", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const companyId = parseInt(raw!, 10);
    const { name, position, department, salary, startDate, cpf, email, phone, status } = req.body;

    const errors: string[] = [];
    if (!name || String(name).trim().length < 2) errors.push("Nome deve ter ao menos 2 caracteres.");
    if (!position || String(position).trim().length < 1) errors.push("Cargo é obrigatório.");
    if (salary == null || isNaN(Number(salary)) || Number(salary) < 0) errors.push("Salário deve ser um valor positivo.");
    if (!startDate) errors.push("Data de admissão é obrigatória (formato: AAAA-MM-DD).");
    if (cpf) {
      const cpfError = validateCpf(String(cpf));
      if (cpfError) errors.push(cpfError);
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) errors.push("E-mail inválido.");

    if (errors.length > 0) {
      res.status(400).json({ error: errors.join(" ") });
      return;
    }

    const [employee] = await db.insert(employeesTable).values({
      companyId, name: String(name).trim(), position: String(position).trim(),
      department: department ?? null, salary: String(salary),
      startDate, cpf: cpf ? String(cpf).replace(/\D/g, "") : null,
      email: email ?? null, phone: phone ?? null,
      status: status ?? "active",
    }).returning();

    await logAudit({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: "hire",
      entity: "employee",
      entityId: employee!.id,
      entityName: String(name).trim(),
      details: { companyId, position: String(position).trim(), salary: Number(salary), startDate },
      ipAddress: req.ip ?? null,
    });

    res.status(201).json(serializeEmployee(employee!));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao cadastrar funcionário." });
  }
});

router.post("/companies/:companyId/employees/import", requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const params = ImportEmployeesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "ID de empresa inválido." });
    return;
  }
  const parsed = ImportEmployeesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Arquivo inválido. Confira os campos e o limite de 100 funcionários." });
    return;
  }
  if (parsed.data.authorized !== true) {
    res.status(400).json({ error: "Confirme que possui autorização para importar esses dados." });
    return;
  }

  const validationError = validateEmployeeImport(parsed.data.employees);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const companyId = params.data.companyId;
  const employees = parsed.data.employees.map((employee) => ({
    companyId,
    name: employee.name.trim(),
    position: employee.position.trim(),
    department: employee.department?.trim() || null,
    salary: String(employee.salary),
    startDate: employee.startDate,
    cpf: employee.cpf.replace(/\D/g, ""),
    email: employee.email?.trim() || null,
    phone: employee.phone?.trim() || null,
    status: "active" as const,
  }));

  const result = await db.transaction(async (tx) => {
    // Serialize imports for the same company before checking for existing CPFs.
    await tx.select({ id: companiesTable.id }).from(companiesTable)
      .where(eq(companiesTable.id, companyId)).for("update");
    const existingEmployees = await tx
      .select({ cpf: employeesTable.cpf })
      .from(employeesTable)
      .where(eq(employeesTable.companyId, companyId));
    const existingCpfs = new Set(existingEmployees.map((employee) => employee.cpf?.replace(/\D/g, "")).filter(Boolean));
    if (employees.some((employee) => existingCpfs.has(employee.cpf))) return null;
    return tx.insert(employeesTable).values(employees).returning({ id: employeesTable.id });
  });
  if (!result) {
    res.status(400).json({ error: "O arquivo contém um CPF já cadastrado nesta empresa. Nenhum funcionário foi importado." });
    return;
  }
  const [company] = await db
    .select({ name: companiesTable.name })
    .from(companiesTable)
    .where(eq(companiesTable.id, companyId));

  await logAudit({
    userId: req.user!.userId,
    username: req.user!.username,
    role: req.user!.role,
    action: "import",
    entity: "employee_import",
    entityId: companyId,
    entityName: company?.name ?? null,
    details: { companyId, importedCount: result.length, purpose: "preparation_only" },
    ipAddress: req.ip ?? null,
  });

  res.status(200).json(ImportEmployeesResponse.parse({ imported: result.length }));
});

router.get("/companies/:companyId/employees/:employeeId", requireAuth, async (req, res): Promise<void> => {
  try {
    const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const rawE = Array.isArray(req.params.employeeId) ? req.params.employeeId[0] : req.params.employeeId;
    const companyId = parseInt(rawC!, 10);
    const employeeId = parseInt(rawE!, 10);
    const [employee] = await db.select().from(employeesTable).where(and(eq(employeesTable.companyId, companyId), eq(employeesTable.id, employeeId)));
    if (!employee) { res.status(404).json({ error: "Funcionário não encontrado." }); return; }
    res.json(serializeEmployee(employee));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao buscar funcionário." });
  }
});

router.patch("/companies/:companyId/employees/:employeeId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const rawE = Array.isArray(req.params.employeeId) ? req.params.employeeId[0] : req.params.employeeId;
    const companyId = parseInt(rawC!, 10);
    const employeeId = parseInt(rawE!, 10);

    const updates: Record<string, unknown> = {};
    const textFields = ["name", "position", "department", "startDate", "endDate", "status", "email", "phone"];
    for (const f of textFields) { if (req.body[f] !== undefined) updates[f] = req.body[f]; }
    if (req.body.salary !== undefined) updates.salary = String(req.body.salary);
    if (req.body.cpf !== undefined) {
      const cpfVal = String(req.body.cpf).replace(/\D/g, "");
      if (cpfVal.length !== 11) {
        res.status(400).json({ error: `CPF inválido: deve conter 11 dígitos (informado: ${cpfVal.length}).` });
        return;
      }
      updates.cpf = cpfVal;
    }

    const [employee] = await db.update(employeesTable).set(updates).where(and(eq(employeesTable.companyId, companyId), eq(employeesTable.id, employeeId))).returning();
    if (!employee) { res.status(404).json({ error: "Funcionário não encontrado." }); return; }

    const action = req.body.status === "fired" ? "fire" : "update";
    await logAudit({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action,
      entity: "employee",
      entityId: employee.id,
      entityName: employee.name,
      details: { companyId, changes: updates },
      ipAddress: req.ip ?? null,
    });

    res.json(serializeEmployee(employee));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao atualizar funcionário." });
  }
});

router.delete("/companies/:companyId/employees/:employeeId", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  try {
    const rawC = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const rawE = Array.isArray(req.params.employeeId) ? req.params.employeeId[0] : req.params.employeeId;
    const companyId = parseInt(rawC!, 10);
    const employeeId = parseInt(rawE!, 10);
    await db.delete(employeesTable).where(and(eq(employeesTable.companyId, companyId), eq(employeesTable.id, employeeId)));

    await logAudit({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: "delete",
      entity: "employee",
      entityId: employeeId,
      details: { companyId },
      ipAddress: req.ip ?? null,
    });

    res.sendStatus(204);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao remover funcionário." });
  }
});

export default router;
