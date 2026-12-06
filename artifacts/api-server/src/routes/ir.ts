import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

interface TaxBand {
  limit: number;
  rate: number;
  deduction: number;
}

const simplesAnexoI: TaxBand[] = [
  { limit: 180000,    rate: 0.04,  deduction: 0 },
  { limit: 360000,    rate: 0.073, deduction: 5940 },
  { limit: 720000,    rate: 0.095, deduction: 13860 },
  { limit: 1800000,   rate: 0.107, deduction: 22500 },
  { limit: 3600000,   rate: 0.143, deduction: 87300 },
  { limit: 4800000,   rate: 0.19,  deduction: 378000 },
];

const simplesAnexoIII: TaxBand[] = [
  { limit: 180000,    rate: 0.06,  deduction: 0 },
  { limit: 360000,    rate: 0.112, deduction: 9360 },
  { limit: 720000,    rate: 0.135, deduction: 17640 },
  { limit: 1800000,   rate: 0.16,  deduction: 35640 },
  { limit: 3600000,   rate: 0.21,  deduction: 125640 },
  { limit: 4800000,   rate: 0.33,  deduction: 648000 },
];

function calcSimples(revenue: number, bands: TaxBand[]): number {
  if (revenue <= 0) return 0;
  for (const band of bands) {
    if (revenue <= band.limit) {
      const taxBase = revenue * band.rate - band.deduction;
      return Math.max(0, taxBase);
    }
  }
  const last = bands[bands.length - 1]!;
  return revenue * last.rate - last.deduction;
}

function calcLucroPresumido(revenue: number, expenses: number, tipo: string) {
  const presumption = tipo === "servicos" ? 0.32 : 0.08;
  const lucroPresumido = revenue * presumption;

  const irpjBase = lucroPresumido;
  const irpj = irpjBase * 0.15;
  const adicionalIrpj = Math.max(0, irpjBase - 240000) * 0.10;

  const csllBase = revenue * (tipo === "servicos" ? 0.32 : 0.12);
  const csll = csllBase * 0.09;

  const pis = revenue * 0.0065;
  const cofins = revenue * 0.03;

  const totalTax = irpj + adicionalIrpj + csll + pis + cofins;
  const profit = revenue - expenses - totalTax;

  return { irpj: irpj + adicionalIrpj, csll, pis, cofins, totalTax, profit, lucroPresumido, adicionalIrpj };
}

function calcLucroReal(revenue: number, expenses: number) {
  const profit = revenue - expenses;

  const irpjBase = Math.max(0, profit);
  const irpj = irpjBase * 0.15;
  const adicionalIrpj = Math.max(0, irpjBase - 240000) * 0.10;

  const csll = Math.max(0, profit) * 0.09;
  const pis = revenue * 0.0165;
  const cofins = revenue * 0.076;

  const totalTax = irpj + adicionalIrpj + csll + pis + cofins;
  const lucroLiquido = profit - totalTax;

  return { irpj: irpj + adicionalIrpj, csll, pis, cofins, totalTax, profit, lucroLiquido, adicionalIrpj };
}

router.post("/ir/calculate", requireAuth, async (req, res): Promise<void> => {
  try {
    const { annualRevenue, annualExpenses, regime, anexo, tipo } = req.body;

    if (annualRevenue == null || annualExpenses == null || !regime) {
      res.status(400).json({ error: "Informe receita anual, despesas anuais e regime tributário." });
      return;
    }

    const revenue = Number(annualRevenue);
    const expenses = Number(annualExpenses);

    if (!Number.isFinite(revenue) || !Number.isFinite(expenses) || revenue < 0 || expenses < 0) {
      res.status(400).json({ error: "Receita e despesas anuais devem ser valores válidos e não negativos." });
      return;
    }

    if (regime === "simples_nacional") {
      if (anexo !== undefined && (typeof anexo !== "string" || !["I", "III", "comercio", "servicos"].includes(anexo))) {
        res.status(400).json({ error: "Anexo inválido. Use I ou III." });
        return;
      }
      const bands = anexo === "I" || anexo === "comercio" ? simplesAnexoI : simplesAnexoIII;
      const totalTax = calcSimples(revenue, bands);
      const profit = revenue - expenses;
      const lucroLiquido = profit - totalTax;
      const effectiveRate = revenue > 0 ? (totalTax / revenue) * 100 : 0;

      const aliquotaNominal = (() => {
        for (const band of bands) {
          if (revenue <= band.limit) return band.rate * 100;
        }
        return bands[bands.length - 1]!.rate * 100;
      })();

      res.json({
        regime: "Simples Nacional",
        annualRevenue: revenue,
        annualExpenses: expenses,
        annualProfit: profit,
        totalTax,
        effectiveRate,
        lucroLiquido,
        irpj: totalTax * 0.345,
        csll: totalTax * 0.09,
        pis: totalTax * 0.035,
        cofins: totalTax * 0.13,
        details: {
          aliquotaNominal,
          aliquotaEfetiva: effectiveRate,
          anexo: anexo ?? "III (Serviços)",
          faixa: revenue <= 180000 ? "1ª Faixa" : revenue <= 360000 ? "2ª Faixa" : revenue <= 720000 ? "3ª Faixa" : revenue <= 1800000 ? "4ª Faixa" : revenue <= 3600000 ? "5ª Faixa" : "6ª Faixa",
          limiteSimples: "R$ 4.800.000/ano",
        },
      });
    } else if (regime === "lucro_presumido") {
      const tipoNeg = tipo ?? "servicos";
      if (typeof tipoNeg !== "string" || !["servicos", "comercio"].includes(tipoNeg)) {
        res.status(400).json({ error: "Tipo de atividade inválido." });
        return;
      }
      const calc = calcLucroPresumido(revenue, expenses, tipoNeg);
      const effectiveRate = revenue > 0 ? (calc.totalTax / revenue) * 100 : 0;
      const lucroLiquido = revenue - expenses - calc.totalTax;

      res.json({
        regime: "Lucro Presumido",
        annualRevenue: revenue,
        annualExpenses: expenses,
        annualProfit: revenue - expenses,
        totalTax: calc.totalTax,
        effectiveRate,
        lucroLiquido,
        irpj: calc.irpj,
        csll: calc.csll,
        pis: calc.pis,
        cofins: calc.cofins,
        details: {
          lucroPresumido: calc.lucroPresumido,
          percentualPresuncao: tipoNeg === "servicos" ? "32% (Serviços)" : "8% (Comércio/Indústria)",
          adicionalIRPJ: calc.adicionalIrpj,
          aliquotaEfetiva: effectiveRate,
          irpjBase: calc.lucroPresumido,
        },
      });
    } else if (regime === "lucro_real") {
      const calc = calcLucroReal(revenue, expenses);
      const effectiveRate = revenue > 0 ? (calc.totalTax / revenue) * 100 : 0;

      res.json({
        regime: "Lucro Real",
        annualRevenue: revenue,
        annualExpenses: expenses,
        annualProfit: calc.profit,
        totalTax: calc.totalTax,
        effectiveRate,
        lucroLiquido: calc.lucroLiquido,
        irpj: calc.irpj,
        csll: calc.csll,
        pis: calc.pis,
        cofins: calc.cofins,
        details: {
          lucroAntesTributos: calc.profit,
          adicionalIRPJ: calc.adicionalIrpj,
          aliquotaEfetiva: effectiveRate,
          pisCofinsNaoCumulativos: true,
        },
      });
    } else {
      res.status(400).json({ error: "Regime tributário inválido. Use: simples_nacional, lucro_presumido ou lucro_real." });
    }
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao calcular IR." });
  }
});

export default router;
