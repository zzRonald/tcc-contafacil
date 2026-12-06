import type { Request, Response, NextFunction, RequestHandler } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { companiesTable } from "@workspace/db";
import { canAccessCompany } from "../lib/companyAccessPolicy";

export function requireCompanyAccess(paramName = "companyId"): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const raw = req.params[paramName];
    const companyId = Number(Array.isArray(raw) ? raw[0] : raw);
    if (!Number.isSafeInteger(companyId) || companyId <= 0) {
      res.status(400).json({ error: "ID de empresa inválido." });
      return;
    }

    const [company] = await db
      .select({
        accountantId: companiesTable.accountantId,
        clientUserId: companiesTable.clientUserId,
      })
      .from(companiesTable)
      .where(eq(companiesTable.id, companyId));
    if (!company) {
      res.status(404).json({ error: "Empresa não encontrada." });
      return;
    }

    const user = req.user;
    if (!canAccessCompany(user, company)) {
      res.status(403).json({ error: "Você não tem acesso a esta empresa." });
      return;
    }

    next();
  };
}
