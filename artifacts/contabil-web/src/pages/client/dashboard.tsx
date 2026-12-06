import { useGetClientDashboard } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Users, FileText, Calendar, DollarSign } from "lucide-react";
import { Link } from "wouter";
import { formatCurrency, formatDate, formatMonth } from "@/lib/format";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Button } from "@/components/ui/button";

const typeLabel: Record<string, string> = { entrada: "Entrada", saida: "Saída", servico: "Serviço" };
const typeBadge: Record<string, "default" | "secondary" | "destructive"> = {
  entrada: "default",
  saida: "destructive",
  servico: "secondary",
};
const vacStatusLabel: Record<string, string> = {
  scheduled: "Agendada", approved: "Aprovada", completed: "Concluída", cancelled: "Cancelada",
};

export default function ClientDashboard() {
  const { data, isLoading, isError, refetch } = useGetClientDashboard();

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-8 w-64" />
          <div className="grid grid-cols-3 gap-4">
            {[1,2,3].map(i => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      </AppLayout>
    );
  }

  if (isError) {
    return (
      <AppLayout>
        <section className="cf-dashboard" aria-labelledby="client-dashboard-error-title">
          <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-muted-foreground">Visão da empresa</p>
            <h1 id="client-dashboard-error-title" className="mt-2 text-xl font-bold text-foreground">Não foi possível carregar os dados</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Confira sua conexão e tente atualizar o painel novamente.</p>
            <Button className="mt-5" variant="outline" onClick={() => void refetch()}>Tentar novamente</Button>
          </div>
        </section>
      </AppLayout>
    );
  }

  const fin = data?.currentMonthFinancial;
  const chartData = [...(data?.financialHistory ?? [])]
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
    .map((r) => ({
      name: `${String(r.month).padStart(2, "0")}/${String(r.year).slice(-2)}`,
      Receita: Number(r.revenue),
      Despesas: Number(r.expenses),
      Lucro: Number(r.profit),
    }));

  return (
    <AppLayout>
      <div className="cf-dashboard space-y-6" data-testid="client-dashboard">
        <div>
          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.16em] text-muted-foreground">Visão da empresa</p>
          <h1 className="cf-page-title break-words">{data?.company?.name ?? "—"}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>CNPJ: {data?.company?.cnpj ?? "—"}</span>
            {data?.company?.sector && <span>· {data.company.sector}</span>}
            <Badge variant={data?.company?.status === "active" ? "default" : "secondary"} className="text-xs">
              {data?.company?.status === "active" ? "Ativa" : "Inativa"}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3">
          <Link href="/client/financials">
            <Card data-testid="card-revenue" className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <TrendingUp size={12} className="text-green-500" /> Receita do Período
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-4 px-4">
                <p className="text-xl font-bold text-green-600">{formatCurrency(fin?.revenue ?? 0)}</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/client/financials">
            <Card data-testid="card-expenses" className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <TrendingDown size={12} className="text-red-500" /> Despesas do Período
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-4 px-4">
                <p className="text-xl font-bold text-red-600">{formatCurrency(fin?.expenses ?? 0)}</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/client/financials">
            <Card data-testid="card-profit" className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <DollarSign size={12} className="text-primary" /> Lucro Líquido
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-4 px-4">
                <p className={`text-xl font-bold ${(fin?.profit ?? 0) >= 0 ? "text-green-600" : "text-red-600"}`}>
                  {formatCurrency(fin?.profit ?? 0)}
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/client/employees">
            <Card data-testid="card-employees" className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-1 pt-4 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Users size={12} /> Funcionários
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-4 px-4">
                <p className="text-xl font-bold text-foreground" data-testid="text-employee-count">{data?.activeEmployees ?? 0}</p>
                <p className="text-xs text-muted-foreground">de {data?.totalEmployees ?? 0} total</p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {fin && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Resumo do período de referência — {fin.month && fin.year ? formatMonth(fin.month, fin.year) : "—"}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: "Receita Bruta", value: fin.revenue, color: "text-green-600" },
                  { label: "Despesas", value: fin.expenses, color: "text-red-600" },
                  { label: "Impostos", value: fin.taxes, color: "text-orange-600" },
                  { label: "Lucro Líquido", value: fin.profit, color: (fin.profit ?? 0) >= 0 ? "text-green-600" : "text-red-600" },
                ].map((item) => (
                  <div key={item.label} className="text-center p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <p className={`text-base font-bold mt-1 ${item.color}`}>{formatCurrency(item.value ?? 0)}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {chartData.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp size={15} /> Evolução Financeira (últimos 3 períodos lançados)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Receita" fill="hsl(160 60% 40%)" radius={[3,3,0,0]} />
                  <Bar dataKey="Despesas" fill="hsl(0 72% 51%)" radius={[3,3,0,0]} />
                  <Bar dataKey="Lucro" fill="hsl(82 35% 51%)" radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FileText size={15} /> Notas Fiscais · {fin?.month && fin.year ? formatMonth(fin.month, fin.year) : "sem período"}
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">Até cinco registros dos últimos três meses de dados financeiros.</p>
            </CardHeader>
            <CardContent>
              {(data?.recentInvoices ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma nota fiscal registrada.</p>
              ) : (
                <div className="space-y-1">
                  {(data?.recentInvoices ?? []).map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between py-2 border-b border-border last:border-0" data-testid={`row-invoice-${inv.id}`}>
                      <div className="flex items-center gap-2">
                        <Badge variant={typeBadge[inv.type] ?? "secondary"} className="text-xs shrink-0">
                          {typeLabel[inv.type] ?? inv.type}
                        </Badge>
                        <div>
                          <p className="text-sm font-medium text-foreground truncate max-w-[150px]">{inv.description}</p>
                          <p className="text-xs text-muted-foreground">{formatDate(inv.date)}</p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-foreground shrink-0">{formatCurrency(Number(inv.value))}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Calendar size={15} /> Férias Agendadas
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.upcomingVacations ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma férias agendada.</p>
              ) : (
                <div className="space-y-1">
                  {(data?.upcomingVacations ?? []).map((vac) => (
                    <div key={vac.id} className="flex items-center justify-between py-2 border-b border-border last:border-0" data-testid={`row-vacation-${vac.id}`}>
                      <div>
                        <p className="text-sm font-medium text-foreground">{vac.employeeName}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(vac.startDate)} → {formatDate(vac.endDate)}</p>
                      </div>
                      <Badge variant={vac.status === "approved" ? "default" : "secondary"} className="text-xs">
                        {vacStatusLabel[vac.status] ?? vac.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
