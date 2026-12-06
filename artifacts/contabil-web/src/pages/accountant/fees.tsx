import { useState } from "react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { Banknote, CheckCircle2, AlertCircle, Clock, Plus, Download, TrendingUp, Building2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatCurrency } from "@/lib/format";
import { exportToCsv } from "@/lib/exportCsv";
import { DEMO_REFERENCE_DATE, DEMO_REFERENCE_MONTH, DEMO_REFERENCE_YEAR } from "@/lib/demoReference";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
function token() { return localStorage.getItem("token") ?? ""; }
async function apiGet(path: string) {
  const r = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

type Fee = { id: number; companyId: number; month: number; year: number; amount: number; status: "pending" | "paid" | "overdue"; paidAt?: string; notes?: string };
type Company = { id: number; name: string; sector?: string };

const feeFormSchema = z.object({
  companyId: z.string().min(1, "Selecione uma empresa."),
  month: z.string().refine((value) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 12, "Selecione um mês válido."),
  year: z.string().refine((value) => Number.isInteger(Number(value)) && Number(value) >= 2000 && Number(value) <= 2100, "Informe um ano entre 2000 e 2100."),
  amount: z.string().refine((value) => Number.isFinite(Number(value)) && Number(value) > 0, "Informe um valor maior que zero."),
  notes: z.string().max(1000, "Use até 1.000 caracteres."),
});
type FeeFormValues = z.infer<typeof feeFormSchema>;
const emptyFeeForm: FeeFormValues = {
  companyId: "", month: String(DEMO_REFERENCE_MONTH), year: String(DEMO_REFERENCE_YEAR), amount: "", notes: "",
};
const MONTHS = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
const MONTHS_FULL = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

const statusConfig: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending: { label: "Pendente", color: "bg-yellow-100 text-yellow-700", icon: Clock },
  paid: { label: "Pago", color: "bg-green-100 text-green-700", icon: CheckCircle2 },
  overdue: { label: "Vencido", color: "bg-red-100 text-red-700", icon: AlertCircle },
};

export default function FeesPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("_all");
  const [companyFilter, setCompanyFilter] = useState("_all");
  const [yearFilter, setYearFilter] = useState(String(DEMO_REFERENCE_YEAR));
  const [showDialog, setShowDialog] = useState(false);
  const form = useForm<FeeFormValues>({
    resolver: zodResolver(feeFormSchema),
    defaultValues: emptyFeeForm,
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const { data: fees = [], isLoading } = useQuery<Fee[]>({
    queryKey: ["fees"],
    queryFn: () => apiGet("/api/fees"),
  });
  const { data: companies = [] } = useQuery<Company[]>({
    queryKey: ["companies"],
    queryFn: () => apiGet("/api/companies"),
  });

  const updateMut = useMutation({
    mutationFn: ({ fee, status }: { fee: Fee; status: string }) =>
      fetch(`${BASE}/api/companies/${fee.companyId}/fees/${fee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ status, paidAt: status === "paid" ? DEMO_REFERENCE_DATE : undefined }),
      }).then((response) => ensureOk(response, "Não foi possível atualizar o honorário.")),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["fees"] }); toast({ title: "Honorário atualizado" }); },
    onError: (error) => toast({ title: "Erro ao atualizar", description: error.message, variant: "destructive" }),
  });

  const createMut = useMutation({
    mutationFn: ({ companyId, data }: { companyId: number; data: Omit<FeeFormValues, "companyId"> }) =>
      fetch(`${BASE}/api/companies/${companyId}/fees`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ month: Number(data.month), year: Number(data.year), amount: Number(data.amount), notes: data.notes || undefined }),
      }).then((response) => ensureOk(response, "Não foi possível criar o honorário.")),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["fees"] });
      setShowDialog(false);
      form.reset(emptyFeeForm);
      toast({ title: "Honorário criado" });
    },
    onError: (error) => toast({ title: "Erro ao criar", description: error.message, variant: "destructive" }),
  });

  const companyMap = Object.fromEntries(companies.map(c => [c.id, c]));

  const filtered = fees.filter(f => {
    if (statusFilter !== "_all" && f.status !== statusFilter) return false;
    if (companyFilter !== "_all" && String(f.companyId) !== companyFilter) return false;
    if (yearFilter !== "_all" && String(f.year) !== yearFilter) return false;
    return true;
  }).sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month || a.companyId - b.companyId);

  const totalReceivable = fees.filter(f => f.status !== "paid").reduce((s, f) => s + f.amount, 0);
  const totalReceived = fees.filter(f => f.status === "paid").reduce((s, f) => s + f.amount, 0);
  const totalOverdue = fees.filter(f => f.status === "overdue").reduce((s, f) => s + f.amount, 0);
  const totalPending = fees.filter(f => f.status === "pending").length;
  const totalOverdueCount = fees.filter(f => f.status === "overdue").length;

  const years = [...new Set(fees.map(f => String(f.year)))].sort((a, b) => Number(b) - Number(a));

  async function ensureOk(response: Response, fallback: string) {
    if (response.ok) return response;
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error || fallback);
  }

  function handleExport() {
    exportToCsv(
      `honorarios_${DEMO_REFERENCE_DATE}.csv`,
      filtered.map(f => ({
        empresa: companyMap[f.companyId]?.name ?? String(f.companyId),
        mes: MONTHS_FULL[f.month - 1],
        ano: String(f.year),
        valor: String(f.amount),
        status: statusConfig[f.status].label,
        pagoEm: f.paidAt ?? "",
      })),
      [
        { key: "empresa", label: "Empresa" },
        { key: "mes", label: "Mês" },
        { key: "ano", label: "Ano" },
        { key: "valor", label: "Valor (R$)" },
        { key: "status", label: "Status" },
        { key: "pagoEm", label: "Pago em" },
      ]
    );
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Banknote className="h-6 w-6 text-emerald-600" />
              Honorários
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de mensalidades e recebimentos dos clientes</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExport}><Download className="h-4 w-4 mr-1" />Exportar CSV</Button>
            <Button size="sm" onClick={() => { form.reset(emptyFeeForm); setShowDialog(true); }}><Plus className="h-4 w-4 mr-1" />Novo Lançamento</Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Recebido</p>
              <p className="text-2xl font-bold text-emerald-600">{formatCurrency(totalReceived)}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-yellow-400">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">A Receber</p>
              <p className="text-2xl font-bold text-yellow-600">{formatCurrency(totalReceivable)}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-red-500">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Em Atraso</p>
              <p className="text-2xl font-bold text-red-600">{formatCurrency(totalOverdue)}</p>
              <p className="text-xs text-muted-foreground">{totalOverdueCount} cliente(s)</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-blue-400">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Pendentes</p>
              <p className="text-2xl font-bold text-primary">{totalPending}</p>
              <p className="text-xs text-muted-foreground">lançamentos</p>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger className="w-52"><SelectValue placeholder="Todas as empresas" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todas as empresas</SelectItem>
              {companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os status</SelectItem>
              <SelectItem value="pending">Pendente</SelectItem>
              <SelectItem value="paid">Pago</SelectItem>
              <SelectItem value="overdue">Vencido</SelectItem>
            </SelectContent>
          </Select>
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os anos</SelectItem>
              {years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-4 space-y-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Banknote className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>Nenhum honorário encontrado</p>
              </div>
            ) : (
              <div className="divide-y">
                {filtered.map(f => {
                  const cfg = statusConfig[f.status];
                  const Icon = cfg.icon;
                  const company = companyMap[f.companyId];
                  return (
                    <div key={f.id} className="flex items-center gap-4 px-5 py-4 hover:bg-muted/30 transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                          <span className="font-medium text-sm truncate">{company?.name ?? `Empresa #${f.companyId}`}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 pl-6">{MONTHS_FULL[f.month - 1]} de {f.year}</p>
                        {f.notes && <p className="text-xs text-muted-foreground pl-6 italic">{f.notes}</p>}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-base font-bold">{formatCurrency(f.amount)}</span>
                        <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${cfg.color}`}>
                          <Icon className="h-3 w-3" />{cfg.label}
                        </span>
                        {f.paidAt && <span className="text-xs text-muted-foreground">Pago em {f.paidAt}</span>}
                        {f.status !== "paid" && (
                          <Button size="sm" variant="outline" className="text-xs h-7 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            onClick={() => updateMut.mutate({ fee: f, status: "paid" })}>
                            <CheckCircle2 className="h-3 w-3 mr-1" />Marcar pago
                          </Button>
                        )}
                        {f.status === "paid" && (
                          <Button size="sm" variant="ghost" className="text-xs h-7 text-muted-foreground"
                            onClick={() => updateMut.mutate({ fee: f, status: "pending" })}>
                            Reverter
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create Dialog */}
        <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) form.reset(emptyFeeForm); }}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Novo Honorário</DialogTitle></DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(({ companyId, ...data }) => createMut.mutate({ companyId: Number(companyId), data }))} className="space-y-4" noValidate>
                <FormField control={form.control} name="companyId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Empresa</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger data-testid="select-fee-company"><SelectValue placeholder="Selecione..." /></SelectTrigger></FormControl>
                      <SelectContent>{companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField control={form.control} name="month" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mês</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>{MONTHS_FULL.map((m, i) => <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="year" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ano</FormLabel>
                      <FormControl><Input {...field} type="number" min={2000} max={2100} data-testid="input-fee-year" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor (R$)</FormLabel>
                    <FormControl><Input {...field} type="number" min="0.01" step="0.01" placeholder="ex: 850.00" data-testid="input-fee-amount" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações</FormLabel>
                    <FormControl><Input {...field} maxLength={1000} placeholder="Opcional..." data-testid="input-fee-notes" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMut.isPending}>{createMut.isPending ? "Salvando..." : "Criar"}</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
