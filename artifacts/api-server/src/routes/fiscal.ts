import { Router, type IRouter } from "express";
import {
  GetFiscalIntegrationStatusParams,
  GetFiscalIntegrationStatusResponse,
  LookupCnpjParams,
  LookupCnpjResponse,
} from "@workspace/api-zod";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { CnpjLookupError, lookupCnpj } from "../lib/cnpj";
import { getFiscalIntegrationStatus } from "../lib/fiscalStatus";

const router: IRouter = Router();

router.get("/cnpj/:cnpj", requireAuth, requireRole("admin", "accountant"), async (req, res): Promise<void> => {
  const rawCnpj = Array.isArray(req.params.cnpj) ? req.params.cnpj[0] : req.params.cnpj;
  const params = LookupCnpjParams.safeParse({ cnpj: rawCnpj });
  if (!params.success) {
    res.status(400).json({ error: "CNPJ inválido." });
    return;
  }

  try {
    const result = await lookupCnpj(params.data.cnpj);
    res.json(LookupCnpjResponse.parse(result));
  } catch (error) {
    if (error instanceof CnpjLookupError) {
      const status = error.kind === "invalid" ? 400 : error.kind === "not_found" ? 404 : 503;
      res.status(status).json({ error: error.message });
      return;
    }
    req.log.error({ error }, "CNPJ lookup failed unexpectedly");
    res.status(503).json({ error: "Consulta indisponível. Você pode continuar manualmente." });
  }
});

router.get(
  "/companies/:companyId/fiscal-integrations",
  requireAuth,
  requireRole("admin", "accountant"),
  requireCompanyAccess(),
  (req, res): void => {
    const raw = Array.isArray(req.params.companyId) ? req.params.companyId[0] : req.params.companyId;
    const params = GetFiscalIntegrationStatusParams.safeParse({ companyId: raw });
    if (!params.success) {
      res.status(400).json({ error: "ID de empresa inválido." });
      return;
    }

    res.json(GetFiscalIntegrationStatusResponse.parse(getFiscalIntegrationStatus(params.data.companyId)));
  },
);

export default router;
