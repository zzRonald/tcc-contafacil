import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { companiesTable, employeesTable, invoicesTable, vacationsTable, financialsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/dashboard/client", requireAuth, requireRole("client", "admin"), async (req, res): Promise<void> => {
  const companyId = req.user!.companyId;
  if (!companyId) {
    res.status(404).json({ error: "No company linked to this account" });
    return;
  }

  const [company] = await db.select().from(companiesTable).where(eq(companiesTable.id, companyId));
  if (!company) { res.status(404).json({ error: "Company not found" }); return; }

  const employees = await db.select().from(employeesTable).where(eq(employeesTable.companyId, companyId));
  const activeEmployees = employees.filter(e => e.status === "active").length;

  const financialHistory = await db.select().from(financialsTable).where(eq(financialsTable.companyId, companyId));
  const sortedFinancialHistory = [...financialHistory]
    .sort((a, b) => b.year - a.year || b.month - a.month)[0];
  const currentMonthFinancial = sortedFinancialHistory;
  const referenceMonth = currentMonthFinancial?.month;
  const referenceYear = currentMonthFinancial?.year;
  const referencePeriodIndex = referenceYear && referenceMonth
    ? referenceYear * 12 + referenceMonth
    : null;
  const startPeriodIndex = referencePeriodIndex == null ? null : referencePeriodIndex - 2;
  const startPeriod = referenceMonth && referenceYear
    ? new Date(referenceYear, referenceMonth - 3, 1)
    : null;
  const startPeriodKey = startPeriod
    ? `${startPeriod.getFullYear()}-${String(startPeriod.getMonth() + 1).padStart(2, "0")}`
    : null;

  const allInvoices = await db.select().from(invoicesTable).where(eq(invoicesTable.companyId, companyId));
  const recentInvoices = [...allInvoices]
    .filter(i => {
      if (!startPeriodKey || referenceYear == null || referenceMonth == null) return true;
      const period = i.date.slice(0, 7);
      return period >= startPeriodKey && period <= `${referenceYear}-${String(referenceMonth).padStart(2, "0")}`;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .slice(0, 5);
  const thisMonthInvoices = allInvoices.filter(i =>
    i.date.slice(0, 7) === `${referenceYear}-${String(referenceMonth).padStart(2, "0")}`
  );

  const allVacations = await db.select().from(vacationsTable).where(eq(vacationsTable.companyId, companyId));
  const upcomingVacations = allVacations
    .filter(v => v.status === "scheduled" || v.status === "approved")
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 5);

  res.json({
    company: { ...company, createdAt: company.createdAt.toISOString(), updatedAt: company.updatedAt.toISOString() },
    currentMonthFinancial: currentMonthFinancial ? {
      revenue: parseFloat(currentMonthFinancial.revenue),
      expenses: parseFloat(currentMonthFinancial.expenses),
      profit: parseFloat(currentMonthFinancial.profit),
      taxes: parseFloat(currentMonthFinancial.taxes),
      month: currentMonthFinancial.month,
      year: currentMonthFinancial.year,
    } : null,
    totalEmployees: employees.length,
    activeEmployees,
    recentInvoices: recentInvoices.map(i => ({ ...i, value: parseFloat(i.value), createdAt: i.createdAt.toISOString(), updatedAt: i.updatedAt.toISOString() })),
    totalInvoicesThisMonth: thisMonthInvoices.length,
    upcomingVacations: upcomingVacations.map(v => ({ ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() })),
    financialHistory: [...financialHistory]
      .filter(f => startPeriodIndex == null || (f.year * 12 + f.month >= startPeriodIndex && f.year * 12 + f.month <= referencePeriodIndex!))
      .sort((a, b) => a.year - b.year || a.month - b.month)
      .map(f => ({
      ...f, revenue: parseFloat(f.revenue), expenses: parseFloat(f.expenses),
      profit: parseFloat(f.profit), taxes: parseFloat(f.taxes),
      createdAt: f.createdAt.toISOString(), updatedAt: f.updatedAt.toISOString(),
    })),
  });
});

router.get("/dashboard/accountant", requireAuth, requireRole("accountant", "admin"), async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const role = req.user!.role;

  const allCompanies = role === "admin"
    ? await db.select().from(companiesTable)
    : await db.select().from(companiesTable).where(eq(companiesTable.accountantId, userId));

  const totalCompanies = allCompanies.length;
  const activeCompanies = allCompanies.filter(c => c.status === "active").length;

  const companySummaries = await Promise.all(allCompanies.map(async (c) => {
    const employees = await db.select().from(employeesTable).where(eq(employeesTable.companyId, c.id));
    const financials = await db.select().from(financialsTable).where(eq(financialsTable.companyId, c.id));
    const lastRecord = financials.sort((a, b) => b.year - a.year || b.month - a.month)[0];
    return {
      id: c.id, name: c.name, cnpj: c.cnpj, sector: c.sector, status: c.status,
      employeeCount: employees.length,
      lastMonthProfit: lastRecord ? parseFloat(lastRecord.profit) : null,
      lastFinancialMonth: lastRecord?.month ?? null,
      lastFinancialYear: lastRecord?.year ?? null,
    };
  }));

  const totalEmployeesManaged = companySummaries.reduce((sum, c) => sum + c.employeeCount, 0);

  const latestPeriod = companySummaries
    .filter(c => c.lastFinancialMonth != null && c.lastFinancialYear != null)
    .sort((a, b) =>
      b.lastFinancialYear! - a.lastFinancialYear! || b.lastFinancialMonth! - a.lastFinancialMonth!
    )[0];

  const allInvoicesList = await Promise.all(allCompanies.map(c =>
    db.select().from(invoicesTable).where(eq(invoicesTable.companyId, c.id))
  ));
  const allInvoicesFlat = allInvoicesList.flat();
  const thisMonthInvoices = latestPeriod
    ? allInvoicesFlat.filter(i =>
      i.date.slice(0, 7) === `${latestPeriod.lastFinancialYear}-${String(latestPeriod.lastFinancialMonth).padStart(2, "0")}`
    )
    : [];
  const startPeriod = latestPeriod
    ? new Date(latestPeriod.lastFinancialYear!, latestPeriod.lastFinancialMonth! - 3, 1)
    : null;
  const startPeriodKey = startPeriod
    ? `${startPeriod.getFullYear()}-${String(startPeriod.getMonth() + 1).padStart(2, "0")}`
    : null;
  const endPeriodKey = latestPeriod
    ? `${latestPeriod.lastFinancialYear}-${String(latestPeriod.lastFinancialMonth).padStart(2, "0")}`
    : null;
  const recentInvoices = allInvoicesFlat.sort((a, b) =>
    b.date.localeCompare(a.date) || b.id - a.id
  ).filter(i => !startPeriodKey || (i.date.slice(0, 7) >= startPeriodKey && i.date.slice(0, 7) <= endPeriodKey!)).slice(0, 5);

  const allVacationsList = await Promise.all(allCompanies.map(c =>
    db.select().from(vacationsTable).where(eq(vacationsTable.companyId, c.id))
  ));
  const pendingVacations = allVacationsList.flat()
    .filter(v => v.status === "scheduled")
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 10);

  res.json({
    totalCompanies,
    activeCompanies,
    totalEmployeesManaged,
    totalInvoicesThisMonth: thisMonthInvoices.length,
    invoiceReferenceMonth: latestPeriod?.lastFinancialMonth ?? null,
    invoiceReferenceYear: latestPeriod?.lastFinancialYear ?? null,
    companies: companySummaries,
    pendingVacations: pendingVacations.map(v => ({ ...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString() })),
    recentInvoices: recentInvoices.map(i => ({ ...i, value: parseFloat(i.value), createdAt: i.createdAt.toISOString(), updatedAt: i.updatedAt.toISOString() })),
  });
});

export default router;
