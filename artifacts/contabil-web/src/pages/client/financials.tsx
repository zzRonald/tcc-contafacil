import { useAuth } from "@/context/AuthContext";
import { useListFinancials, getListFinancialsQueryKey } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { TrendingUp, Download, FileText } from "lucide-react";
import { formatCurrency, formatMonth } from "@/lib/format";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { exportToCsv } from "@/lib/exportCsv";
import { exportPdf } from "@/lib/exportPdf";
import { useToast } from "@/hooks/use-toast";
import { DEMO_REFERENCE_DATE } from "@/lib/demoReference";

export default function ClientFinancials() {
  const { user } = useAuth();
  const { toast } = useToast();
  const companyId = user?.companyId ?? 0;
  const { data, isLoading } = useListFinancials(companyId, {
    query: { enabled: !!companyId, queryKey: getListFinancialsQueryKey(companyId) },
  });

  const sorted = (data ?? []).sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month);

  const chartData = sorted.map((r) => ({
    name: `${String(r.month).padStart(2,"0")}/${String(r.year).slice(-2)}`,
    Receita: Number(r.revenue),
    Despesas: Number(r.expenses),
    Lucro: Number(r.profit),
    Impostos: Number(r.taxes),
  }));

  const totals = (data ?? []).reduce(
    (acc, r) => ({
      revenue: acc.revenue + Number(r.revenue),
      expenses: acc.expenses + Number(r.expenses),
      profit: acc.profit + Number(r.profit),
      taxes: acc.taxes + Number(r.taxes),
    }),
    { revenue: 0, expenses: 0, profit: 0, taxes: 0 },
  );

  const handleExport = () => {
    exportToCsv(`meu_financeiro_${DEMO_REFERENCE_DATE}.csv`,
      sorted.slice().reverse().map(r => ({
        periodo: formatMonth(r.month, r.year),
        revenue: Number(r.revenue).toFixed(2),
        expenses: Number(r.expenses).toFixed(2),
        taxes: Number(r.taxes).toFixed(2),
        profit: Number(r.profit).toFixed(2),
      })),
      [
        { key: "periodo", label: "Período" },
        { key: "revenue", label: "Receita (R$)" },
        { key: "expenses", label: "Despesas (R$)" },
        { key: "taxes", label: "Impostos (R$)" },
        { key: "profit", label: "Lucro Líquido (R$)" },
      ]
    );
  };

  const handleExportPdf = () => {
    const ordered = [...(data ?? [])].sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month);
    const opened = exportPdf({
      title: "Demonstrativo Financeiro (DRE Simplificado)",
      subtitle: "Histórico mensal de receitas, despesas, impostos e lucro líquido da empresa.",
      referenceDate: DEMO_REFERENCE_DATE,
      source: "ContaFácil — Portal do Cliente",
      columns: ["Período", "Receita Bruta", "Despesas", "Impostos", "Lucro Líquido"],
      rows: [
        ...ordered.map((r) => [
          formatMonth(r.month, r.year),
          formatCurrency(Number(r.revenue)),
          formatCurrency(Number(r.expenses)),
          formatCurrency(Number(r.taxes)),
          formatCurrency(Number(r.profit)),
        ]),
        [
          "TOTAL ACUMULADO",
          formatCurrency(totals.revenue),
          formatCurrency(totals.expenses),
          formatCurrency(totals.taxes),
          formatCurrency(totals.profit),
        ],
      ],
    });
    if (!opened) {
      toast({
        title: "Não foi possível abrir a impressão",
        description: "Permita janelas pop-up para salvar o demonstrativo em PDF.",
        variant: "destructive",
      });
    }
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="client-financials">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              <TrendingUp size={20} /> Financeiro
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Histórico financeiro mensal da sua empresa.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExport} disabled={!(data ?? []).length}>
              <Download size={14} className="mr-2" /> Exportar CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!(data ?? []).length} data-testid="button-client-export-financials-pdf">
              <FileText size={14} className="mr-2" /> Exportar PDF
            </Button>
          </div>
        </div>

        {!isLoading && (data ?? []).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Receita Total", value: totals.revenue, color: "text-green-600" },
              { label: "Despesas Totais", value: totals.expenses, color: "text-red-600" },
              { label: "Impostos Totais", value: totals.taxes, color: "text-orange-600" },
              { label: "Lucro Total", value: totals.profit, color: totals.profit >= 0 ? "text-green-600" : "text-red-600" },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="pt-4 pb-4">
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className={`text-lg font-bold ${item.color}`}>{formatCurrency(item.value)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {isLoading ? (
          <Skeleton className="h-64" />
        ) : chartData.length > 0 ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Evolução Mensal</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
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
        ) : null}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Histórico Mensal Detalhado</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-12" />)}</div>
            ) : (data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhum registro financeiro encontrado.</p>
            ) : (
              <div className="divide-y divide-border">
                {sorted.reverse().map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between py-3" data-testid={`row-financial-${rec.id}`}>
                    <p className="text-sm font-medium text-foreground capitalize">{formatMonth(rec.month, rec.year)}</p>
                    <div className="flex gap-3 sm:gap-5 text-right">
                      <div>
                        <p className="text-xs text-muted-foreground">Receita</p>
                        <p className="text-sm font-semibold text-green-600">{formatCurrency(Number(rec.revenue))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Despesas</p>
                        <p className="text-sm font-semibold text-red-600">{formatCurrency(Number(rec.expenses))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Impostos</p>
                        <p className="text-sm font-semibold text-orange-600">{formatCurrency(Number(rec.taxes))}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Lucro</p>
                        <p className={`text-sm font-semibold ${Number(rec.profit) >= 0 ? "text-green-600" : "text-red-600"}`}>{formatCurrency(Number(rec.profit))}</p>
                      </div>
                    </div>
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
