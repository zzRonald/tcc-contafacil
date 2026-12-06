import { useAuth } from "@/context/AuthContext";
import { useListInvoices, getListInvoicesQueryKey } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, TrendingUp, TrendingDown, Download } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { exportToCsv } from "@/lib/exportCsv";
import { DEMO_REFERENCE_DATE } from "@/lib/demoReference";

const typeLabel: Record<string, string> = { entrada: "Entrada", saida: "Saída", servico: "Serviço" };
const typeBadge: Record<string, "default" | "secondary" | "destructive"> = {
  entrada: "default",
  saida: "destructive",
  servico: "secondary",
};
const statusLabel: Record<string, string> = { emitida: "Emitida", cancelada: "Cancelada", pendente: "Pendente" };

export default function ClientInvoices() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? 0;
  const { data, isLoading } = useListInvoices(companyId, {
    query: { enabled: !!companyId, queryKey: getListInvoicesQueryKey(companyId) },
  });

  const totalEntrada = (data ?? []).filter(i => i.type === "entrada" && i.status === "emitida").reduce((s, i) => s + Number(i.value), 0);
  const totalSaida = (data ?? []).filter(i => i.type === "saida" && i.status === "emitida").reduce((s, i) => s + Number(i.value), 0);
  const totalServico = (data ?? []).filter(i => i.type === "servico" && i.status === "emitida").reduce((s, i) => s + Number(i.value), 0);

  const handleExport = () => {
    exportToCsv(`minhas_notas_fiscais_${DEMO_REFERENCE_DATE}.csv`,
      (data ?? []).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(inv => ({
        number: inv.number,
        description: inv.description,
        type: typeLabel[inv.type] ?? inv.type,
        value: Number(inv.value).toFixed(2),
        date: inv.date,
        recipient: inv.recipient ?? "",
        status: statusLabel[inv.status] ?? inv.status,
      })),
      [
        { key: "number", label: "Número" },
        { key: "description", label: "Descrição" },
        { key: "type", label: "Tipo" },
        { key: "value", label: "Valor (R$)" },
        { key: "date", label: "Data" },
        { key: "recipient", label: "Destinatário" },
        { key: "status", label: "Status" },
      ]
    );
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="client-invoices">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              <FileText size={20} /> Notas Fiscais
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Histórico completo de notas fiscais da sua empresa.</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={!(data ?? []).length}>
            <Download size={14} className="mr-2" /> Exportar CSV
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Card>
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><TrendingUp size={12} className="text-green-500" /> Total Entradas</p>
              <p className="text-lg font-bold text-green-600">{formatCurrency(totalEntrada)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><TrendingDown size={12} className="text-red-500" /> Total Saídas</p>
              <p className="text-lg font-bold text-red-600">{formatCurrency(totalSaida)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1"><FileText size={12} className="text-primary" /> Total Serviços</p>
              <p className="text-lg font-bold text-primary">{formatCurrency(totalServico)}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Todas as Notas ({(data ?? []).length})</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[1,2,3].map(i => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : (data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma nota fiscal encontrada.</p>
            ) : (
              <div className="divide-y divide-border">
                {(data ?? []).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between py-3" data-testid={`row-invoice-${inv.id}`}>
                    <div className="flex items-center gap-3">
                      <Badge variant={typeBadge[inv.type] ?? "secondary"} className="text-xs shrink-0">
                        {typeLabel[inv.type] ?? inv.type}
                      </Badge>
                      <div>
                        <p className="text-sm font-medium text-foreground">{inv.number} · {inv.description}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(inv.date)}{inv.recipient ? ` · ${inv.recipient}` : ""}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold text-foreground">{formatCurrency(Number(inv.value))}</span>
                      <Badge variant={inv.status === "emitida" ? "outline" : "secondary"} className="text-xs">
                        {statusLabel[inv.status] ?? inv.status}
                      </Badge>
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
