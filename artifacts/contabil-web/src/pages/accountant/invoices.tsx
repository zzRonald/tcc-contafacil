import { useState, useMemo } from "react";
import { useParams } from "wouter";
import {
  useListInvoices,
  useCreateInvoice,
  useUpdateInvoice,
  useListCompanies,
  getListInvoicesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileText, Plus, ArrowLeft, Download, Search, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { exportToCsv } from "@/lib/exportCsv";
import { DEMO_REFERENCE_DATE } from "@/lib/demoReference";
import { DebouncedSearchInput } from "@/components/DebouncedSearchInput";

const invoiceSchema = z.object({
  number: z.string().min(1, "Número da NF é obrigatório"),
  description: z.string().min(1, "Descrição obrigatória"),
  value: z.string().min(1, "Valor obrigatório").refine((v) => !isNaN(Number(v)) && Number(v) > 0, "Valor deve ser positivo"),
  type: z.enum(["entrada", "saida", "servico"]),
  date: z.string().min(1, "Data obrigatória"),
  recipient: z.string().optional(),
});
type InvoiceForm = z.infer<typeof invoiceSchema>;

const TYPE_LABEL: Record<string, string> = { entrada: "Entrada", saida: "Saída", servico: "Serviço" };
const TYPE_CLASS: Record<string, string> = {
  entrada: "bg-green-100 text-green-800 border-green-200",
  saida: "bg-red-100 text-red-800 border-red-200",
  servico: "bg-accent text-accent-foreground border-accent",
};
const STATUS_LABEL: Record<string, string> = { emitida: "Emitida", cancelada: "Cancelada", pendente: "Pendente" };
const STATUS_CLASS: Record<string, string> = {
  emitida: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelada: "bg-red-100 text-red-800 border-red-200",
  pendente: "bg-amber-100 text-amber-800 border-amber-200",
};

type Invoice = { id: number; number: string; description: string; value: string | number; type: string; date: string; recipient?: string | null; status: string; createdAt: string };

export default function AccountantInvoices() {
  const params = useParams<{ id: string }>();
  const companyId = Number(params.id);
  const { data, isLoading } = useListInvoices(companyId, {
    query: { enabled: !!companyId, queryKey: getListInvoicesQueryKey(companyId) },
  });
  const { data: companies } = useListCompanies();
  const company = (companies ?? []).find((c) => c.id === companyId);
  const createMutation = useCreateInvoice();
  const updateMutation = useUpdateInvoice();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("_all");
  const [statusFilter, setStatusFilter] = useState("_all");

  const today = DEMO_REFERENCE_DATE;

  const form = useForm<InvoiceForm>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { number: "", description: "", value: "", type: "servico", date: today, recipient: "" },
  });

  const filtered = useMemo(() => {
    const list = (data ?? []) as Invoice[];
    return list.filter((inv) => {
      const matchSearch = !search ||
        inv.number.toLowerCase().includes(search.toLowerCase()) ||
        inv.description.toLowerCase().includes(search.toLowerCase()) ||
        (inv.recipient ?? "").toLowerCase().includes(search.toLowerCase());
      const matchType = typeFilter === "_all" || inv.type === typeFilter;
      const matchStatus = statusFilter === "_all" || inv.status === statusFilter;
      return matchSearch && matchType && matchStatus;
    });
  }, [data, search, typeFilter, statusFilter]);

  const stats = useMemo(() => {
    const list = (data ?? []) as Invoice[];
    const emitidas = list.filter((i) => i.status === "emitida");
    return {
      total: list.length,
      emitidas: emitidas.length,
      totalEntrada: list.filter((i) => i.type === "entrada").reduce((s, i) => s + Number(i.value), 0),
      totalSaida: list.filter((i) => i.type === "saida").reduce((s, i) => s + Number(i.value), 0),
      totalServico: list.filter((i) => i.type === "servico").reduce((s, i) => s + Number(i.value), 0),
    };
  }, [data]);

  const onSubmit = async (values: InvoiceForm) => {
    try {
      const invoiceData = {
          number: values.number,
          description: values.description,
          value: Number(values.value),
          type: values.type,
          date: values.date,
          recipient: values.recipient || undefined,
      };
      if (editingInvoice) {
        await updateMutation.mutateAsync({ companyId, invoiceId: editingInvoice.id, data: invoiceData });
      } else {
        await createMutation.mutateAsync({ companyId, data: { ...invoiceData, status: "emitida" } });
      }
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(companyId) });
      toast({ title: editingInvoice ? "Registro da nota atualizado" : "Nota fiscal registrada" });
      setOpen(false);
      setEditingInvoice(null);
      form.reset({ number: "", description: "", value: "", type: "servico", date: today, recipient: "" });
    } catch (err: unknown) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Erro ao emitir nota fiscal.", variant: "destructive" });
    }
  };

  const cancelInvoice = async (invoiceId: number) => {
    try {
      await updateMutation.mutateAsync({ companyId, invoiceId, data: { status: "cancelada" } });
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(companyId) });
      toast({ title: "Nota fiscal cancelada." });
    } catch {
      toast({ title: "Erro ao cancelar.", variant: "destructive" });
    }
  };

  const openEmitir = () => {
    const nextNum = `NF-${String((data ?? []).length + 1).padStart(4, "0")}`;
    setEditingInvoice(null);
    form.reset({ number: nextNum, description: "", value: "", type: "servico", date: today, recipient: "" });
    setOpen(true);
  };
  const openEditInvoice = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    form.reset({
      number: invoice.number,
      description: invoice.description,
      value: String(Number(invoice.value)),
      type: invoice.type as InvoiceForm["type"],
      date: invoice.date.slice(0, 10),
      recipient: invoice.recipient ?? "",
    });
    setOpen(true);
  };

  const handleExport = () => {
    exportToCsv(`notas_fiscais_empresa${companyId}_${DEMO_REFERENCE_DATE}.csv`,
      (data ?? []).map((inv) => ({
        ...inv,
        value: Number(inv.value).toFixed(2),
        type: TYPE_LABEL[inv.type] ?? inv.type,
        status: STATUS_LABEL[inv.status] ?? inv.status,
        createdAt: new Date(inv.createdAt).toLocaleString("pt-BR"),
      })),
      [
        { key: "number", label: "Número" },
        { key: "description", label: "Descrição" },
        { key: "type", label: "Tipo" },
        { key: "value", label: "Valor (R$)" },
        { key: "date", label: "Data" },
        { key: "recipient", label: "Destinatário" },
        { key: "status", label: "Status" },
        { key: "createdAt", label: "Emitida em" },
      ]
    );
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="accountant-invoices">
        <div>
          <Link href="/accountant/companies">
            <span className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-1.5 cursor-pointer w-fit">
              <ArrowLeft size={14} /> Empresas
            </span>
          </Link>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <FileText size={24} className="text-primary" /> Notas Fiscais
              </h1>
              <p className="text-sm text-muted-foreground">
                {company ? company.name : `Empresa #${companyId}`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleExport} disabled={!(data ?? []).length}>
                <Download size={16} className="mr-2" /> Exportar CSV
              </Button>
              <Button onClick={openEmitir} data-testid="button-new-invoice">
                <Plus size={16} className="mr-2" /> Emitir NF
              </Button>
            </div>
          </div>
        </div>
        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total NFs", value: stats.total, color: "text-foreground" },
            { label: "Entradas", value: formatCurrency(stats.totalEntrada), color: "text-green-600" },
            { label: "Saídas", value: formatCurrency(stats.totalSaida), color: "text-red-600" },
            { label: "Serviços", value: formatCurrency(stats.totalServico), color: "text-primary" },
          ].map((k) => (
            <Card key={k.label} className="py-3 px-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${k.color}`}>{k.value}</p>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-48">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <DebouncedSearchInput
              className="pl-9"
              placeholder="Buscar por número, descrição ou destinatário..."
              ariaLabel="Buscar notas fiscais"
              value={search}
              onValueChange={setSearch}
              dataTestId="input-search-invoices"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os tipos</SelectItem>
              <SelectItem value="entrada">Entrada</SelectItem>
              <SelectItem value="saida">Saída</SelectItem>
              <SelectItem value="servico">Serviço</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos status</SelectItem>
              <SelectItem value="emitida">Emitida</SelectItem>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="cancelada">Cancelada</SelectItem>
            </SelectContent>
          </Select>
          {(search || typeFilter !== "_all" || statusFilter !== "_all") && (
            <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setTypeFilter("_all"); setStatusFilter("_all"); }}>
              <X size={14} className="mr-1" /> Limpar
            </Button>
          )}
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {filtered.length} nota{filtered.length !== 1 ? "s" : ""} fiscal{filtered.length !== 1 ? "is" : ""}
              {filtered.length !== (data ?? []).length ? ` (de ${(data ?? []).length} total)` : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center">
                <FileText size={36} className="mx-auto text-muted-foreground/30 mb-2" />
                <p className="text-sm text-muted-foreground">
                  {search || typeFilter !== "_all" || statusFilter !== "_all" ? "Nenhuma nota fiscal encontrada." : "Nenhuma nota fiscal emitida."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filtered.map((inv) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between gap-3" data-testid={`row-invoice-${inv.id}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded border shrink-0 ${TYPE_CLASS[inv.type] ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
                        {TYPE_LABEL[inv.type] ?? inv.type}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{inv.number} · {inv.description}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(inv.date)}{inv.recipient ? ` · ${inv.recipient}` : ""}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-bold text-foreground">{formatCurrency(Number(inv.value))}</p>
                        <span className={`text-xs font-medium px-1.5 py-0.5 rounded border ${STATUS_CLASS[inv.status] ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
                          {STATUS_LABEL[inv.status] ?? inv.status}
                        </span>
                      </div>
                      {inv.status === "emitida" && (
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" className="h-8" onClick={() => openEditInvoice(inv)} data-testid={`button-edit-invoice-${inv.id}`}>
                            Editar
                          </Button>
                          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive h-8" onClick={() => cancelInvoice(inv.id)} disabled={updateMutation.isPending}>
                            Cancelar
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingInvoice ? "Editar registro da nota" : "Registrar nota fiscal"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="number" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número da NF</FormLabel>
                      <FormControl><Input {...field} placeholder="NF-0001" data-testid="input-invoice-number" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="type" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-invoice-type"><SelectValue placeholder="Selecione" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="servico">Serviço</SelectItem>
                          <SelectItem value="entrada">Entrada</SelectItem>
                          <SelectItem value="saida">Saída</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição</FormLabel>
                    <FormControl><Input {...field} placeholder="Descrição do serviço/produto" data-testid="input-invoice-description" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="value" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor (R$)</FormLabel>
                      <FormControl><Input {...field} type="number" step="0.01" placeholder="1000.00" data-testid="input-invoice-value" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="date" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data de Emissão</FormLabel>
                      <FormControl><Input {...field} type="date" data-testid="input-invoice-date" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="recipient" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Destinatário (opcional)</FormLabel>
                    <FormControl><Input {...field} placeholder="Nome ou empresa destinatária" data-testid="input-invoice-recipient" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-submit-invoice">
                    {createMutation.isPending || updateMutation.isPending ? "Salvando..." : editingInvoice ? "Salvar alterações" : "Registrar NF"}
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
