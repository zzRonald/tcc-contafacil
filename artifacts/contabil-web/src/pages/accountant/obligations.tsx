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
import { CalendarClock, CheckCircle2, AlertTriangle, Clock, Plus, RefreshCw, Building2, Pencil } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { formatDate } from "@/lib/format";
import { exportToCsv } from "@/lib/exportCsv";
import { Download } from "lucide-react";
import { DEMO_REFERENCE_DATE, getDemoReferenceDate } from "@/lib/demoReference";
import { exportPdf } from "@/lib/exportPdf";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function token() { return localStorage.getItem("token") ?? ""; }

async function apiGet(path: string) {
  const r = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

type Obligation = {
  id: number; companyId: number; name: string; description?: string;
  type: "declaracao" | "pagamento" | "entrega" | "registro";
  dueDate: string; referenceMonth?: number; referenceYear?: number;
  status: "pending" | "submitted" | "late" | "na"; notes?: string;
};

type Company = { id: number; name: string; sector?: string };

const obligationFormSchema = z.object({
  companyId: z.string().min(1, "Selecione uma empresa."),
  name: z.string().trim().min(1, "Informe o nome da obrigação.").max(160, "Use até 160 caracteres."),
  type: z.enum(["declaracao", "pagamento", "entrega", "registro"]),
  dueDate: z.string().min(1, "Informe o prazo."),
  referenceMonth: z.string(),
  referenceYear: z.string(),
  notes: z.string().max(1000, "Use até 1.000 caracteres."),
}).superRefine((values, context) => {
  const hasMonth = values.referenceMonth.trim() !== "";
  const hasYear = values.referenceYear.trim() !== "";
  if (hasMonth !== hasYear) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: [hasMonth ? "referenceYear" : "referenceMonth"],
      message: "Informe mês e ano da competência juntos.",
    });
  }
  if (hasMonth && (!Number.isInteger(Number(values.referenceMonth)) || Number(values.referenceMonth) < 1 || Number(values.referenceMonth) > 12)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["referenceMonth"], message: "Use um mês entre 1 e 12." });
  }
  if (hasYear && (!Number.isInteger(Number(values.referenceYear)) || Number(values.referenceYear) < 2000 || Number(values.referenceYear) > 2100)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["referenceYear"], message: "Use um ano entre 2000 e 2100." });
  }
});
type ObligationFormValues = z.infer<typeof obligationFormSchema>;
const emptyObligationForm: ObligationFormValues = {
  companyId: "", name: "", type: "declaracao", dueDate: "",
  referenceMonth: "", referenceYear: "", notes: "",
};

const typeLabel: Record<string, string> = {
  declaracao: "Declaração", pagamento: "Pagamento", entrega: "Entrega", registro: "Registro",
};
const typeBadgeColor: Record<string, string> = {
  declaracao: "bg-accent text-accent-foreground", pagamento: "bg-orange-100 text-orange-700",
  entrega: "bg-purple-100 text-purple-700", registro: "bg-gray-100 text-gray-700",
};
const statusConfig: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending: { label: "Pendente", color: "bg-yellow-100 text-yellow-700", icon: Clock },
  submitted: { label: "Entregue", color: "bg-green-100 text-green-700", icon: CheckCircle2 },
  late: { label: "Atrasada", color: "bg-red-100 text-red-700", icon: AlertTriangle },
  na: { label: "N/A", color: "bg-gray-100 text-gray-500", icon: Clock },
};
const MONTHS = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function isUrgent(dueDate: string) {
  const due = new Date(`${dueDate.slice(0, 10)}T12:00:00`);
  const diff = (due.getTime() - getDemoReferenceDate().getTime()) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= 7;
}
function isOverdue(dueDate: string, status: string) {
  return status !== "submitted" && status !== "na" && dueDate.slice(0, 10) < DEMO_REFERENCE_DATE;
}
async function ensureOk(response: Response, fallback: string) {
  if (response.ok) return response;
  const payload = await response.json().catch(() => null) as { error?: string } | null;
  throw new Error(payload?.error || fallback);
}

export default function ObligationsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("_all");
  const [typeFilter, setTypeFilter] = useState("_all");
  const [companyFilter, setCompanyFilter] = useState("_all");
  const [showDialog, setShowDialog] = useState(false);
  const [editingObligation, setEditingObligation] = useState<Obligation | null>(null);
  const form = useForm<ObligationFormValues>({
    resolver: zodResolver(obligationFormSchema),
    defaultValues: emptyObligationForm,
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const { data: obligations = [], isLoading } = useQuery<Obligation[]>({
    queryKey: ["obligations"],
    queryFn: () => apiGet("/api/obligations"),
  });
  const { data: companies = [] } = useQuery<Company[]>({
    queryKey: ["companies"],
    queryFn: () => apiGet("/api/companies"),
  });

  const updateMut = useMutation({
    mutationFn: ({ ob, data }: { ob: Obligation; data: Record<string, unknown>; isFormSave?: boolean }) =>
      fetch(`${BASE}/api/companies/${ob.companyId}/obligations/${ob.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify(data),
      }).then((response) => ensureOk(response, "Não foi possível atualizar a obrigação.")),
    onSuccess: async (_response, variables) => {
      await qc.invalidateQueries({ queryKey: ["obligations"] });
      if (variables.isFormSave) {
        setShowDialog(false);
        setEditingObligation(null);
         form.reset(emptyObligationForm);
      }
      toast({ title: variables.isFormSave ? "Obrigação salva" : "Obrigação atualizada" });
    },
    onError: (error) => toast({ title: "Erro ao atualizar", description: error.message, variant: "destructive" }),
  });

  const createMut = useMutation({
    mutationFn: ({ companyId, data }: { companyId: number; data: Record<string, unknown> }) =>
      fetch(`${BASE}/api/companies/${companyId}/obligations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify(data),
      }).then((response) => ensureOk(response, "Não foi possível criar a obrigação.")),
      onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["obligations"] });
      setShowDialog(false);
        setEditingObligation(null);
      form.reset(emptyObligationForm);
      toast({ title: "Obrigação criada" });
    },
    onError: (error) => toast({ title: "Erro ao criar", description: error.message, variant: "destructive" }),
  });

  const companyMap = Object.fromEntries(companies.map(c => [c.id, c]));

  const filtered = obligations.filter(ob => {
    if (statusFilter !== "_all" && ob.status !== statusFilter) return false;
    if (typeFilter !== "_all" && ob.type !== typeFilter) return false;
    if (companyFilter !== "_all" && String(ob.companyId) !== companyFilter) return false;
    return true;
  }).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

  const totalPending = obligations.filter(o => o.status === "pending").length;
  const totalLate = obligations.filter(o => o.status === "late" || isOverdue(o.dueDate, o.status)).length;
  const totalSubmitted = obligations.filter(o => o.status === "submitted").length;
  const totalUrgent = obligations.filter(o => o.status === "pending" && isUrgent(o.dueDate)).length;

  function openNewObligation() {
    setEditingObligation(null);
    form.reset(emptyObligationForm);
    setShowDialog(true);
  }

  function openEditObligation(ob: Obligation) {
    setEditingObligation(ob);
    form.reset({
      companyId: String(ob.companyId),
      name: ob.name,
      type: ob.type,
      dueDate: ob.dueDate.slice(0, 10),
      referenceMonth: ob.referenceMonth ? String(ob.referenceMonth) : "",
      referenceYear: ob.referenceYear ? String(ob.referenceYear) : "",
      notes: ob.notes ?? "",
    });
    setShowDialog(true);
  }

  function handleSaveObligation(values: ObligationFormValues) {
    const month = Number(values.referenceMonth);
    const year = Number(values.referenceYear);
    const payload = {
      name: values.name.trim(), type: values.type, dueDate: values.dueDate,
      referenceMonth: values.referenceMonth ? month : null,
      referenceYear: values.referenceYear ? year : null,
      notes: values.notes.trim() || null,
    };
    if (editingObligation) {
      updateMut.mutate({ ob: editingObligation, data: payload, isFormSave: true });
    } else {
      createMut.mutate({
        companyId: Number(values.companyId),
        data: { ...payload, referenceMonth: payload.referenceMonth ?? undefined, referenceYear: payload.referenceYear ?? undefined },
      });
    }
  }

  function handleExport() {
    exportToCsv(
      `agenda_fiscal_${DEMO_REFERENCE_DATE}.csv`,
      filtered.map(ob => ({
        empresa: companyMap[ob.companyId]?.name ?? String(ob.companyId),
        obrigacao: ob.name,
        tipo: typeLabel[ob.type],
        prazo: ob.dueDate,
        competencia: ob.referenceMonth ? `${MONTHS[ob.referenceMonth - 1]}/${ob.referenceYear}` : "",
        status: statusConfig[ob.status].label,
      })),
      [
        { key: "empresa", label: "Empresa" },
        { key: "obrigacao", label: "Obrigação" },
        { key: "tipo", label: "Tipo" },
        { key: "prazo", label: "Prazo" },
        { key: "competencia", label: "Competência" },
        { key: "status", label: "Status" },
      ]
    );
  }
  function handleExportPdf() {
    const opened = exportPdf({
      title: "Relatório de prazos e obrigações",
      subtitle: "Agenda fiscal conforme os filtros selecionados.",
      referenceDate: new Intl.DateTimeFormat("pt-BR").format(new Date()),
      columns: ["Empresa", "Obrigação", "Tipo", "Prazo", "Competência", "Status"],
      rows: filtered.map((ob) => [
        companyMap[ob.companyId]?.name ?? String(ob.companyId),
        ob.name,
        typeLabel[ob.type],
        formatDate(ob.dueDate),
        ob.referenceMonth ? `${MONTHS[ob.referenceMonth - 1]}/${ob.referenceYear}` : "—",
        statusConfig[ob.status]?.label ?? ob.status,
      ]),
    });
    if (!opened) toast({ title: "Não foi possível abrir a impressão", description: "Permita janelas pop-up para salvar o relatório em PDF.", variant: "destructive" });
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <CalendarClock className="h-6 w-6 text-primary" />
              Agenda Fiscal
            </h1>
            <p className="text-muted-foreground text-sm mt-1">Controle de obrigações acessórias e prazos fiscais</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExport}><Download className="h-4 w-4 mr-1" />Exportar CSV</Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!filtered.length} data-testid="button-export-deadlines-pdf"><Download className="h-4 w-4 mr-1" />Exportar PDF</Button>
            <Button size="sm" onClick={openNewObligation}><Plus className="h-4 w-4 mr-1" />Nova Obrigação</Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="border-l-4 border-l-yellow-400">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Pendentes</p>
              <p className="text-3xl font-bold text-yellow-600">{totalPending}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-red-500">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Atrasadas</p>
              <p className="text-3xl font-bold text-red-600">{totalLate}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-orange-400">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Urgentes (7d)</p>
              <p className="text-3xl font-bold text-orange-600">{totalUrgent}</p>
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-green-500">
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Entregues</p>
              <p className="text-3xl font-bold text-green-600">{totalSubmitted}</p>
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
            <SelectTrigger className="w-40"><SelectValue placeholder="Todos os status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os status</SelectItem>
              <SelectItem value="pending">Pendente</SelectItem>
              <SelectItem value="submitted">Entregue</SelectItem>
              <SelectItem value="late">Atrasada</SelectItem>
              <SelectItem value="na">N/A</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Todos os tipos" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os tipos</SelectItem>
              <SelectItem value="declaracao">Declaração</SelectItem>
              <SelectItem value="pagamento">Pagamento</SelectItem>
              <SelectItem value="entrega">Entrega</SelectItem>
              <SelectItem value="registro">Registro</SelectItem>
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
                <CalendarClock className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>Nenhuma obrigação encontrada</p>
              </div>
            ) : (
              <div className="divide-y">
                {filtered.map(ob => {
                  const cfg = statusConfig[ob.status];
                  const Icon = cfg.icon;
                  const overdue = isOverdue(ob.dueDate, ob.status);
                  const urgent = ob.status === "pending" && isUrgent(ob.dueDate);
                  const company = companyMap[ob.companyId];
                  return (
                    <div key={ob.id} className={`flex items-center gap-4 px-5 py-4 hover:bg-muted/30 transition-colors ${overdue ? "bg-red-50/60" : urgent ? "bg-orange-50/40" : ""}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm">{ob.name}</span>
                          {overdue && <span className="text-xs font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded">ATRASADA</span>}
                          {urgent && !overdue && <span className="text-xs font-bold text-orange-600 bg-orange-100 px-1.5 py-0.5 rounded">URGENTE</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Building2 className="h-3 w-3" />{company?.name ?? `Empresa #${ob.companyId}`}
                          </span>
                          {ob.referenceMonth && ob.referenceYear && (
                            <span className="text-xs text-muted-foreground">Competência: {MONTHS[ob.referenceMonth - 1]}/{ob.referenceYear}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${typeBadgeColor[ob.type]}`}>{typeLabel[ob.type]}</span>
                        <div className="text-center">
                          <p className="text-xs text-muted-foreground">Prazo</p>
                          <p className={`text-sm font-semibold ${overdue ? "text-red-600" : ""}`}>{formatDate(ob.dueDate)}</p>
                        </div>
                        <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${cfg.color}`}>
                          <Icon className="h-3 w-3" />{cfg.label}
                        </span>
                        {ob.status === "pending" && (
                          <Button size="sm" variant="outline" className="text-xs h-7 text-green-700 border-green-300 hover:bg-green-50"
                            onClick={() => updateMut.mutate({ ob, data: { status: "submitted" } })}>
                            <CheckCircle2 className="h-3 w-3 mr-1" />Entregar
                          </Button>
                        )}
                        {ob.status === "submitted" && (
                          <Button size="sm" variant="ghost" className="text-xs h-7 text-muted-foreground"
                            onClick={() => updateMut.mutate({ ob, data: { status: "pending" } })}>
                            <RefreshCw className="h-3 w-3 mr-1" />Reverter
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="h-7" onClick={() => openEditObligation(ob)} aria-label={`Editar ${ob.name}`} data-testid={`button-edit-obligation-${ob.id}`}>
                          <Pencil className="mr-1 h-3 w-3" />Editar
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create Dialog */}
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>{editingObligation ? "Editar Obrigação Fiscal" : "Nova Obrigação Fiscal"}</DialogTitle></DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSaveObligation)} className="space-y-4" noValidate>
                <FormField control={form.control} name="companyId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Empresa</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={Boolean(editingObligation)}>
                      <FormControl><SelectTrigger data-testid="select-obligation-company"><SelectValue placeholder="Selecione..." /></SelectTrigger></FormControl>
                      <SelectContent>{companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome da obrigação</FormLabel>
                    <FormControl><Input {...field} maxLength={160} placeholder="ex: PGDAS-D Junho 2026" data-testid="input-obligation-name" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField control={form.control} name="type" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl><SelectTrigger data-testid="select-obligation-type"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="declaracao">Declaração</SelectItem>
                          <SelectItem value="pagamento">Pagamento</SelectItem>
                          <SelectItem value="entrega">Entrega</SelectItem>
                          <SelectItem value="registro">Registro</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="dueDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Prazo</FormLabel>
                      <FormControl><Input {...field} type="date" data-testid="input-obligation-due-date" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField control={form.control} name="referenceMonth" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mês de competência</FormLabel>
                      <FormControl><Input {...field} type="number" min={1} max={12} placeholder="ex: 6" data-testid="input-obligation-month" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="referenceYear" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ano</FormLabel>
                      <FormControl><Input {...field} type="number" min={2000} max={2100} placeholder="ex: 2026" data-testid="input-obligation-year" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações</FormLabel>
                    <FormControl><Input {...field} maxLength={1000} placeholder="Opcional..." data-testid="input-obligation-notes" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMut.isPending || updateMut.isPending}>
                    {createMut.isPending || updateMut.isPending ? "Salvando..." : editingObligation ? "Salvar alterações" : "Criar"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
