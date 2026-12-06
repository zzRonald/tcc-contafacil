import { useQuery } from "@tanstack/react-query";
import { useGetAccountantDashboard } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, FileText, Calendar, Users, Download, CalendarClock, Banknote, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatCurrency, formatDate, formatMonth } from "@/lib/format";
import { Link } from "wouter";
import { exportToCsv } from "@/lib/exportCsv";
import { DEMO_REFERENCE_DATE, DEMO_REFERENCE_MONTH, DEMO_REFERENCE_YEAR, getDemoReferenceDate } from "@/lib/demoReference";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
function tok() { return localStorage.getItem("token") ?? ""; }
async function apiGet(p: string) { const r = await fetch(`${BASE}${p}`, { headers: { Authorization: `Bearer ${tok()}` } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

type Obligation = { id: number; companyId: number; name: string; dueDate: string; status: string };
type Fee = { id: number; companyId: number; month: number; year: number; amount: number; status: string };

const statusLabel: Record<string, string> = {
  scheduled: "Agendada", approved: "Aprovada", completed: "Concluída", cancelled: "Cancelada",
};
const typeLabel: Record<string, string> = { entrada: "Entrada", saida: "Saída", servico: "Serviço" };

function isUrgent(dueDate: string) {
  const diff = (new Date(`${dueDate.slice(0, 10)}T12:00:00`).getTime() - getDemoReferenceDate().getTime()) / 86400000;
  return diff >= 0 && diff <= 7;
}

export default function AccountantDashboard() {
  const { data, isLoading, isError, refetch } = useGetAccountantDashboard();
  const dashboardPeriods = data as typeof data & {
    invoiceReferenceMonth?: number | null;
    invoiceReferenceYear?: number | null;
  };

  const { data: obligations = [] } = useQuery<Obligation[]>({
    queryKey: ["obligations-dashboard"],
    queryFn: () => apiGet("/api/obligations"),
    refetchInterval: 60_000,
  });
  const { data: fees = [] } = useQuery<Fee[]>({
    queryKey: ["fees-dashboard"],
    queryFn: () => apiGet("/api/fees"),
    refetchInterval: 60_000,
  });

  const urgentObligations = obligations
    .filter(o => o.status === "pending" && isUrgent(o.dueDate))
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
    .slice(0, 5);
  const lateObligations = obligations.filter(o => o.status === "late").length;
  const pendingObligations = obligations.filter(o => o.status === "pending").length;

  const feeMonth = dashboardPeriods?.invoiceReferenceMonth ?? DEMO_REFERENCE_MONTH;
  const feeYear = dashboardPeriods?.invoiceReferenceYear ?? DEMO_REFERENCE_YEAR;
  const currentMonthFees = fees.filter(f => f.month === feeMonth && f.year === feeYear);
  const feesReceived = currentMonthFees.filter(f => f.status === "paid").reduce((s, f) => s + Number(f.amount), 0);
  const feesOverdue = fees.filter(f => f.status === "overdue").reduce((s, f) => s + Number(f.amount), 0);
  const feesPendingCount = currentMonthFees.filter(f => f.status !== "paid").length;

  const handleExportSummary = () => {
    if (!data?.companies?.length) return;
    exportToCsv(`resumo_carteira_${DEMO_REFERENCE_DATE}.csv`,
      (data.companies ?? []).map(c => ({
        name: c.name,
        status: c.status === "active" ? "Ativa" : "Inativa",
        employees: c.employeeCount,
        sector: c.sector ?? "",
        lastMonthProfit: c.lastMonthProfit != null ? Number(c.lastMonthProfit).toFixed(2) : "",
      })),
      [
        { key: "name", label: "Empresa" },
        { key: "status", label: "Status" },
        { key: "employees", label: "Funcionários" },
        { key: "sector", label: "Setor" },
        { key: "lastMonthProfit", label: "Lucro Último Mês (R$)" },
      ],
      {
        source: "Carteira ContaFácil; dados demonstrativos e registros lançados, não oficiais.",
        referenceDate: "10/12/2026",
      },
    );
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-8 w-64" />
          <div className="grid grid-cols-2 gap-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      </AppLayout>
    );
  }

  if (isError) {
    return (
      <AppLayout>
        <section className="cf-dashboard" aria-labelledby="dashboard-error-title">
          <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-muted-foreground">Carteira contábil</p>
            <h1 id="dashboard-error-title" className="mt-2 text-xl font-bold text-foreground">Não foi possível carregar o painel</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Confira sua conexão e tente atualizar os dados novamente.</p>
            <Button className="mt-5" variant="outline" onClick={() => void refetch()}>Tentar novamente</Button>
          </div>
        </section>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="cf-dashboard space-y-6" data-testid="accountant-dashboard">
        <div className="cf-page-heading">
          <div>
            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.16em] text-muted-foreground">Visão da carteira</p>
            <h1 className="cf-page-title">Painel do Contador</h1>
            <p className="cf-page-subtitle">Empresas, rotinas e pendências em um só lugar.</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportSummary} disabled={!data?.companies?.length}>
            <Download size={14} className="mr-2" /> Exportar Carteira
          </Button>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-4">
          <Link href="/accountant/companies">
            <Card data-testid="card-total-companies" className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Building2 size={13} /> Empresas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalCompanies ?? 0}</p>
                <p className="text-xs text-muted-foreground">{data?.activeCompanies ?? 0} ativas</p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/accountant/companies">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Users size={13} /> Funcionários
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalEmployeesManaged ?? 0}</p>
                <p className="text-xs text-muted-foreground">em gestão</p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/accountant/documents">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <FileText size={13} /> NFs {dashboardPeriods?.invoiceReferenceMonth && dashboardPeriods.invoiceReferenceYear
                    ? `· ${formatMonth(dashboardPeriods.invoiceReferenceMonth, dashboardPeriods.invoiceReferenceYear)}`
                    : "· sem período"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalInvoicesThisMonth ?? 0}</p>
                <p className="text-xs text-muted-foreground">notas emitidas</p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/accountant/obligations">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Calendar size={13} /> Férias pend.
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-amber-600">{(data?.pendingVacations ?? []).length}</p>
                <p className="text-xs text-muted-foreground">aguardando aprovação</p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Honorários + Obrigações */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                 <Banknote size={13} /> Honorários Recebidos no Mês
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-600">{formatCurrency(feesReceived)}</p>
              <p className="text-xs text-muted-foreground">{formatMonth(feeMonth, feeYear)} · {feesPendingCount > 0 ? `${feesPendingCount} pendente(s)` : "Em dia"}</p>
            </CardContent>
          </Card>
          <Card className={`border-l-4 ${feesOverdue > 0 ? "border-l-red-500" : "border-l-gray-200"}`}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Banknote size={13} /> Honorários em Atraso
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className={`text-2xl font-bold ${feesOverdue > 0 ? "text-red-600" : "text-foreground"}`}>{formatCurrency(feesOverdue)}</p>
              <Link href="/accountant/fees">
                <span className="text-xs text-primary hover:underline cursor-pointer">Gerenciar honorários →</span>
              </Link>
            </CardContent>
          </Card>
          <Card className={`border-l-4 ${lateObligations > 0 ? "border-l-red-500" : urgentObligations.length > 0 ? "border-l-orange-400" : "border-l-green-500"}`}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <CalendarClock size={13} /> Obrigações
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className={`text-2xl font-bold ${lateObligations > 0 ? "text-red-600" : "text-foreground"}`}>{pendingObligations}</p>
              <p className="text-xs text-muted-foreground">
                {lateObligations > 0 ? `${lateObligations} atrasada(s)!` : urgentObligations.length > 0 ? `${urgentObligations.length} vence em 7 dias` : "Sem urgências"}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Resumo das Empresas */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Building2 size={15} /> Resumo das Empresas
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.companies ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma empresa.</p>
              ) : (
                <div className="divide-y divide-border">
                  {(data?.companies ?? []).map((s) => (
                    <Link key={s.id} href={`/accountant/companies/${s.id}/financials`}>
                      <div className="py-3 px-2 -mx-2 rounded-lg flex items-center justify-between hover:bg-muted/50 transition-colors cursor-pointer" data-testid={`row-company-${s.id}`}>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-foreground">{s.name}</p>
                            <Badge variant={s.status === "active" ? "default" : "secondary"} className="text-xs">
                              {s.status === "active" ? "Ativa" : "Inativa"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Users size={11} /> {s.employeeCount} funcionário{s.employeeCount !== 1 ? "s" : ""}
                            {s.sector ? ` · ${s.sector}` : ""}
                          </p>
                        </div>
                        {s.lastMonthProfit != null && (
                          <span className={`text-sm font-semibold ${Number(s.lastMonthProfit) >= 0 ? "text-green-600" : "text-red-600"}`}>
                            {formatCurrency(Number(s.lastMonthProfit))}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            {/* Obrigações Urgentes */}
            {(urgentObligations.length > 0 || lateObligations > 0) && (
              <Card className="border-orange-200 bg-orange-50/40">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-orange-700">
                      <AlertTriangle size={15} /> Obrigações Urgentes
                    </CardTitle>
                    <Link href="/accountant/obligations">
                      <span className="text-xs text-primary hover:underline cursor-pointer">Ver agenda →</span>
                    </Link>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {urgentObligations.map(o => (
                      <div key={o.id} className="flex items-center justify-between text-sm">
                        <span className="font-medium truncate flex-1">{o.name}</span>
                        <span className="text-xs text-orange-700 font-semibold ml-2 shrink-0">
                          {formatDate(o.dueDate)}
                        </span>
                      </div>
                    ))}
                    {lateObligations > 0 && (
                      <div className="flex items-center gap-2 text-sm text-red-700 font-medium pt-1 border-t border-orange-200">
                        <AlertTriangle size={13} />
                        {lateObligations} obrigação(ões) atrasada(s)
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Férias Agendadas */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Calendar size={15} /> Férias para Aprovar
                </CardTitle>
              </CardHeader>
              <CardContent>
                {(data?.pendingVacations ?? []).length === 0 ? (
                  <div className="flex flex-col items-center py-6 text-muted-foreground gap-2">
                    <CheckCircle2 size={24} className="opacity-30" />
                    <p className="text-sm">Nenhuma férias pendente.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {(data?.pendingVacations ?? []).slice(0, 4).map((vac) => (
                      <div key={vac.id} className="py-2.5 flex items-center justify-between" data-testid={`row-vacation-${vac.id}`}>
                        <div>
                          <p className="text-sm font-medium text-foreground">{vac.employeeName}</p>
                          <p className="text-xs text-muted-foreground">{formatDate(vac.startDate)} → {formatDate(vac.endDate)}</p>
                        </div>
                        <Badge variant="secondary" className="text-xs">{statusLabel[vac.status] ?? vac.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Notas Fiscais Recentes */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FileText size={15} /> Notas Fiscais Recentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(data?.recentInvoices ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma nota fiscal.</p>
            ) : (
              <div className="divide-y divide-border">
                {(data?.recentInvoices ?? []).slice(0, 6).map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between" data-testid={`row-invoice-${inv.id}`}>
                    <div>
                      <p className="text-sm font-medium text-foreground truncate max-w-[280px]">{inv.description}</p>
                      <p className="text-xs text-muted-foreground">{typeLabel[inv.type] ?? inv.type} · {formatDate(inv.date)}</p>
                    </div>
                    <span className="text-sm font-semibold">{formatCurrency(Number(inv.value))}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
