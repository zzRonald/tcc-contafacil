import { useState, useEffect, useRef } from "react";
import { useParams } from "wouter";
import {
  useListFinancials,
  useCreateFinancial,
  useUpdateFinancial,
  useListCompanies,
  getListFinancialsQueryKey,
  type FinancialRecord,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { TrendingUp, Plus, ArrowLeft, Download, Pencil, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatMonth } from "@/lib/format";
import { Link } from "wouter";
import { exportToCsv } from "@/lib/exportCsv";
import { exportPdf } from "@/lib/exportPdf";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { DEMO_REFERENCE_DATE, DEMO_REFERENCE_MONTH, DEMO_REFERENCE_YEAR } from "@/lib/demoReference";

const finSchema = z.object({
  month: z.string().min(1).refine((v) => Number(v) >= 1 && Number(v) <= 12, "Mês deve ser entre 1 e 12"),
  year: z.string().refine((v) => Number.isInteger(Number(v)) && Number(v) >= 2000 && Number(v) <= 2100, "Informe um ano entre 2000 e 2100"),
  revenue: z.string().min(1, "Receita é obrigatória").refine((v) => !isNaN(Number(v)) && Number(v) >= 0, "Valor inválido"),
  expenses: z.string().min(1, "Despesas são obrigatórias").refine((v) => !isNaN(Number(v)) && Number(v) >= 0, "Valor inválido"),
  profit: z.string().min(1, "Lucro é obrigatório").refine((v) => !isNaN(Number(v)), "Valor inválido"),
  taxes: z.string().refine((v) => v === "" || (!isNaN(Number(v)) && Number(v) >= 0), "Impostos inválidos"),
  notes: z.string().optional(),
});
type FinForm = z.infer<typeof finSchema>;

export default function AccountantFinancials() {
  const params = useParams<{ id: string }>();
  const companyId = Number(params.id);
  const { data, isLoading } = useListFinancials(companyId, {
    query: { enabled: !!companyId, queryKey: getListFinancialsQueryKey(companyId) },
  });
  const { data: companies } = useListCompanies();
  const company = (companies ?? []).find((c) => c.id === companyId);
  const createMutation = useCreateFinancial();
  const updateMutation = useUpdateFinancial();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FinancialRecord | null>(null);

  const form = useForm<FinForm>({
    resolver: zodResolver(finSchema),
    defaultValues: {
      month: String(DEMO_REFERENCE_MONTH),
      year: String(DEMO_REFERENCE_YEAR),
      revenue: "",
      expenses: "",
      profit: "",
      taxes: "",
      notes: "",
    },
  });

  const profitManuallyEdited = useRef(false);

  const watchRevenue = form.watch("revenue");
  const watchExpenses = form.watch("expenses");
  const watchTaxes = form.watch("taxes");

  const effectiveTaxes =
    watchTaxes !== "" && Number.isFinite(Number(watchTaxes))
      ? Number(watchTaxes)
      : watchRevenue !== "" && Number.isFinite(Number(watchRevenue))
      ? Number((Math.max(0, Number(watchRevenue) * 0.06)).toFixed(2))
      : null;

  const suggestedProfit =
    watchRevenue !== "" &&
    watchExpenses !== "" &&
    Number.isFinite(Number(watchRevenue)) &&
    Number.isFinite(Number(watchExpenses))
      ? Number((Number(watchRevenue) - Number(watchExpenses) - (effectiveTaxes ?? 0)).toFixed(2))
      : null;

  useEffect(() => {
    if (!open || profitManuallyEdited.current) return;
    if (suggestedProfit != null) {
      form.setValue("profit", suggestedProfit.toFixed(2), { shouldValidate: false });
    }
  }, [open, suggestedProfit, form]);

  const onSubmit = async (values: FinForm) => {
    try {
      const profit = Number(values.profit);
      const taxes = values.taxes ? Number(values.taxes) : Math.max(0, Number(values.revenue) * 0.06);
      if (editingRecord) {
        await updateMutation.mutateAsync({
          companyId,
          financialId: editingRecord.id,
          data: {
            revenue: Number(values.revenue),
            expenses: Number(values.expenses),
            profit,
            taxes,
            notes: values.notes || null,
          },
        });
      } else {
        const duplicatePeriod = (data ?? []).some((record) => record.month === Number(values.month) && record.year === Number(values.year));
        if (duplicatePeriod) {
          form.setError("month", { message: "Já existe um registro para este período. Edite o registro existente." });
          toast({ title: "Período já lançado", description: "Edite o registro existente para evitar duplicidade.", variant: "destructive" });
          return;
        }
        await createMutation.mutateAsync({
          companyId,
          data: {
            month: Number(values.month),
            year: Number(values.year),
            revenue: Number(values.revenue),
            expenses: Number(values.expenses),
            profit,
            taxes,
            notes: values.notes || undefined,
          },
        });
      }
      queryClient.invalidateQueries({ queryKey: getListFinancialsQueryKey(companyId) });
      toast({ title: editingRecord ? "Registro financeiro atualizado!" : "Registro financeiro criado!" });
      setOpen(false);
      setEditingRecord(null);
      form.reset();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar registro.";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const openNewRecord = () => {
    profitManuallyEdited.current = false;
    setEditingRecord(null);
    form.reset({
      month: String(DEMO_REFERENCE_MONTH), year: String(DEMO_REFERENCE_YEAR),
      revenue: "", expenses: "", profit: "", taxes: "", notes: "",
    });
    setOpen(true);
  };

  const openEditRecord = (record: FinancialRecord) => {
    profitManuallyEdited.current = true;
    setEditingRecord(record);
    form.reset({
      month: String(record.month),
      year: String(record.year),
      revenue: String(Number(record.revenue)),
      expenses: String(Number(record.expenses)),
      profit: String(Number(record.profit)),
      taxes: String(Number(record.taxes)),
      notes: record.notes ?? "",
    });
    setOpen(true);
  };

  const chartData = [...(data ?? [])]
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
    .map((r) => ({
      name: `${String(r.month).padStart(2,"0")}/${r.year}`,
      Receita: Number(r.revenue),
      Despesas: Number(r.expenses),
      Lucro: Number(r.profit),
    }));

  const latestRecord = [...(data ?? [])].sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month)[0];

  const handleExport = () => {
    exportToCsv(`financeiro_empresa${companyId}_${DEMO_REFERENCE_DATE}.csv`,
      [...(data ?? [])].sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month).map(r => ({
        periodo: formatMonth(r.month, r.year),
        revenue: Number(r.revenue).toFixed(2),
        expenses: Number(r.expenses).toFixed(2),
        taxes: Number(r.taxes).toFixed(2),
        profit: Number(r.profit).toFixed(2),
        notes: r.notes ?? "",
      })),
      [
        { key: "periodo", label: "Período" },
        { key: "revenue", label: "Receita (R$)" },
        { key: "expenses", label: "Despesas (R$)" },
        { key: "taxes", label: "Impostos (R$)" },
        { key: "profit", label: "Lucro Líquido (R$)" },
        { key: "notes", label: "Observações" },
      ]
    );
  };

  const handleExportPdf = () => {
    const ordered = [...(data ?? [])].sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month);
    const totalRevenue = ordered.reduce((s, r) => s + Number(r.revenue), 0);
    const totalExpenses = ordered.reduce((s, r) => s + Number(r.expenses), 0);
    const totalTaxes = ordered.reduce((s, r) => s + Number(r.taxes), 0);
    const totalProfit = ordered.reduce((s, r) => s + Number(r.profit), 0);
    const opened = exportPdf({
      title: `Demonstrativo Financeiro (DRE Simplificado) — ${company?.name ?? `Empresa #${companyId}`}`,
      subtitle: "Resumo mensal de receitas, despesas, impostos e resultado líquido.",
      referenceDate: DEMO_REFERENCE_DATE,
      source: "ContaFácil — Módulo Financeiro",
      columns: ["Período", "Receita Bruta", "Despesas", "Impostos", "Lucro Líquido", "Observações"],
      rows: [
        ...ordered.map((r) => [
          formatMonth(r.month, r.year),
          formatCurrency(Number(r.revenue)),
          formatCurrency(Number(r.expenses)),
          formatCurrency(Number(r.taxes)),
          formatCurrency(Number(r.profit)),
          r.notes ?? "—",
        ]),
        [
          "TOTAL ACUMULADO",
          formatCurrency(totalRevenue),
          formatCurrency(totalExpenses),
          formatCurrency(totalTaxes),
          formatCurrency(totalProfit),
          `${ordered.length} período(s)`,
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
      <div className="p-6 space-y-5" data-testid="accountant-financials">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/accountant/companies">
              <span className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-1.5 cursor-pointer w-fit">
                <ArrowLeft size={14} /> Empresas
              </span>
            </Link>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <TrendingUp size={24} className="text-primary" /> Financeiro
            </h1>
            <p className="text-sm text-muted-foreground">
              {company ? company.name : `Empresa #${companyId}`}
              {latestRecord ? ` · Último: ${formatMonth(latestRecord.month, latestRecord.year)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExport} disabled={!(data ?? []).length}>
              <Download size={16} className="mr-2" /> Exportar CSV
            </Button>
            <Button variant="outline" onClick={handleExportPdf} disabled={!(data ?? []).length} data-testid="button-export-financials-pdf">
              <FileText size={16} className="mr-2" /> Exportar PDF
            </Button>
            <Button onClick={openNewRecord} data-testid="button-new-financial">
              <Plus size={16} className="mr-2" /> Novo Registro
            </Button>
          </div>
        </div>

        {!isLoading && chartData.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Evolução Mensal</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(214 32% 91%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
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

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Registros Financeiros</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-12" />)}</div>
            ) : (data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhum registro financeiro.</p>
            ) : (
              <div className="divide-y divide-border">
                {[...(data ?? [])].sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month).map((rec) => (
                    <div key={rec.id} className="py-3 flex items-center justify-between gap-3" data-testid={`row-financial-${rec.id}`}>
                    <p className="text-sm font-medium text-foreground capitalize">{formatMonth(rec.month, rec.year)}</p>
                    <div className="flex items-center gap-3">
                    <div className="flex gap-4 text-right">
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
                        <p className="text-xs text-muted-foreground">Lucro Líq.</p>
                        <p className={`text-sm font-semibold ${Number(rec.profit) >= 0 ? "text-green-600" : "text-red-600"}`}>{formatCurrency(Number(rec.profit))}</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Editar registro ${formatMonth(rec.month, rec.year)}`} onClick={() => openEditRecord(rec)} data-testid={`button-edit-financial-${rec.id}`}>
                      <Pencil size={15} />
                    </Button>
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
              <DialogTitle>{editingRecord ? "Editar Registro Financeiro" : "Novo Registro Financeiro"}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="month" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Mês</FormLabel>
                      <FormControl><Input {...field} type="number" min="1" max="12" data-testid="input-fin-month" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="year" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ano</FormLabel>
                      <FormControl><Input {...field} type="number" min="2000" data-testid="input-fin-year" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="revenue" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Receita Bruta (R$)</FormLabel>
                    <FormControl><Input {...field} type="number" step="0.01" data-testid="input-fin-revenue" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="expenses" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Despesas Totais (R$)</FormLabel>
                    <FormControl><Input {...field} type="number" step="0.01" data-testid="input-fin-expenses" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="taxes" render={({ field }) => (
                    <FormItem>
                    <FormLabel>Impostos (R$)</FormLabel>
                      <FormControl><Input {...field} type="number" min="0" step="0.01" placeholder="Deixe vazio para estimativa de 6%" data-testid="input-fin-taxes" /></FormControl>
                      <FormDescription className="text-xs">Se vazio, estima-se 6% sobre a receita.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="profit" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lucro Líquido (R$)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.01"
                        onChange={(e) => {
                          profitManuallyEdited.current = true;
                          field.onChange(e);
                        }}
                        placeholder={suggestedProfit != null ? String(suggestedProfit.toFixed(2)) : ""}
                        data-testid="input-fin-profit"
                      />
                    </FormControl>
                    {suggestedProfit != null && (
                      <FormDescription className="flex items-center justify-between gap-2 text-xs">
                        <span>Receita − Despesas − Impostos = {formatCurrency(suggestedProfit)}</span>
                        {profitManuallyEdited.current && (
                          <button
                            type="button"
                            className="text-primary font-medium hover:underline"
                            onClick={() => {
                              profitManuallyEdited.current = false;
                              form.setValue("profit", suggestedProfit.toFixed(2));
                            }}
                          >
                            Recalcular
                          </button>
                        )}
                      </FormDescription>
                    )}
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações (opcional)</FormLabel>
                    <FormControl><Input {...field} placeholder="Notas sobre o período" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-submit-financial">
                    {createMutation.isPending || updateMutation.isPending ? "Salvando..." : editingRecord ? "Salvar alterações" : "Criar Registro"}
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
