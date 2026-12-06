import { useState } from "react";
import { useListCompanies } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calculator, TrendingUp, Info, Download, Building2 } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { DEMO_REFERENCE_DATE, DEMO_REFERENCE_YEAR } from "@/lib/demoReference";
import { exportPdf } from "@/lib/exportPdf";
import { useForm } from "react-hook-form";

interface IrResult {
  regime: string;
  annualRevenue: number;
  annualExpenses: number;
  annualProfit: number;
  totalTax: number;
  effectiveRate: number;
  lucroLiquido: number;
  irpj: number;
  csll: number;
  pis: number;
  cofins: number;
  details: Record<string, unknown>;
}

interface IrFormValues {
  annualRevenue: string;
  annualExpenses: string;
  regime: string;
  anexo: string;
  tipo: string;
  periodYear: string;
}

export default function AccountantIR() {
  const { toast } = useToast();
  const { data: companies = [] } = useListCompanies();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("_manual");
  const [loadingCompanyData, setLoadingCompanyData] = useState(false);
  const [loadedCompanyNote, setLoadedCompanyNote] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<IrResult | null>(null);
  const [calculatedInputs, setCalculatedInputs] = useState<{
    annualRevenue: number; annualExpenses: number; regime: string; anexo: string; tipo: string; periodYear: number;
  } | null>(null);

  const form = useForm<IrFormValues>({
    defaultValues: {
      annualRevenue: "",
      annualExpenses: "",
      regime: "simples_nacional",
      anexo: "III",
      tipo: "servicos",
      periodYear: String(DEMO_REFERENCE_YEAR),
    },
  });
  const regime = form.watch("regime");

  const handleLoadCompanyFinancials = async (companyIdValue: string) => {
    setSelectedCompanyId(companyIdValue);
    setLoadedCompanyNote("");
    if (companyIdValue === "_manual") return;
    const company = companies.find((c) => String(c.id) === companyIdValue);
    if (!company) return;

    setLoadingCompanyData(true);
    try {
      const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
      const res = await fetch(`${base}/api/companies/${company.id}/financials`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token") ?? ""}` },
      });
      if (!res.ok) throw new Error("Não foi possível carregar os dados financeiros da empresa.");
      const records = (await res.json()) as Array<{ year: number; revenue: string | number; expenses: string | number }>;
      const targetYear = Number(form.getValues("periodYear")) || DEMO_REFERENCE_YEAR;
      const yearRecords = records.filter((r) => r.year === targetYear);
      const sourceRecords = yearRecords.length > 0 ? yearRecords : records;
      const totalRevenue = sourceRecords.reduce((s, r) => s + Number(r.revenue), 0);
      const totalExpenses = sourceRecords.reduce((s, r) => s + Number(r.expenses), 0);

      form.setValue("annualRevenue", totalRevenue.toFixed(2));
      form.setValue("annualExpenses", totalExpenses.toFixed(2));
      if (
        company.taxRegime === "simples_nacional" ||
        company.taxRegime === "lucro_presumido" ||
        company.taxRegime === "lucro_real"
      ) {
        form.setValue("regime", company.taxRegime);
      }
      setLoadedCompanyNote(
        `Carregado de ${company.name}: acumulado de ${sourceRecords.length} período(s) lançado(s) em ${targetYear}.`,
      );
      toast({
        title: "Dados carregados da empresa",
        description: `${company.name} — ${sourceRecords.length} período(s) somado(s).`,
      });
    } catch (err) {
      toast({
        title: "Erro ao carregar empresa",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setLoadingCompanyData(false);
    }
  };

  const handleCalc = async () => {
    const values = form.getValues();
    const annualRevenue = Number(values.annualRevenue);
    const annualExpenses = Number(values.annualExpenses);
    const periodYear = Number(values.periodYear);
    if (!values.annualRevenue || !values.annualExpenses || !Number.isFinite(annualRevenue) ||
      !Number.isFinite(annualExpenses) || annualRevenue < 0 || annualExpenses < 0 ||
      !Number.isInteger(periodYear) || periodYear < 2000 || periodYear > 2100) {
      toast({ title: "Preencha receita e despesas anuais.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL?.replace(/\/$/, "") ?? ""}/api/ir/calculate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token") ?? ""}`,
        },
        body: JSON.stringify({
          annualRevenue,
          annualExpenses,
          regime: values.regime,
          anexo: values.regime === "simples_nacional" ? values.anexo : undefined,
          tipo: values.regime === "lucro_presumido" ? values.tipo : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao calcular IR");
      setResult(data);
      setCalculatedInputs({
        annualRevenue, annualExpenses, regime: values.regime, anexo: values.anexo, tipo: values.tipo, periodYear,
      });
    } catch (err) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Erro ao calcular.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const regimeLabels: Record<string, string> = {
    simples_nacional: "Simples Nacional",
    lucro_presumido: "Lucro Presumido",
    lucro_real: "Lucro Real",
  };
  const exportResultPdf = () => {
    if (!result || !calculatedInputs) return;
    const assumptions = [
      ["Ano de referência", calculatedInputs.periodYear],
      ["Regime", regimeLabels[calculatedInputs.regime] ?? calculatedInputs.regime],
      ...(calculatedInputs.regime === "simples_nacional" ? [["Anexo", calculatedInputs.anexo] as [string, string]] : []),
      ...(calculatedInputs.regime === "lucro_presumido" ? [["Atividade", calculatedInputs.tipo] as [string, string]] : []),
      ["Receita anual informada", formatCurrency(calculatedInputs.annualRevenue)],
      ["Despesas anuais informadas", formatCurrency(calculatedInputs.annualExpenses)],
      ["Lucro antes dos tributos", formatCurrency(result.annualProfit)],
      ["Tributos estimados", formatCurrency(result.totalTax)],
      ["Alíquota efetiva estimada", `${result.effectiveRate.toFixed(2)}%`],
      ["Resultado após tributos", formatCurrency(result.lucroLiquido)],
    ];
    const opened = exportPdf({
      title: "Simulação demonstrativa de tributos",
      subtitle: "Estimativa para planejamento; não é cálculo oficial nem declaração transmitida.",
      referenceDate: DEMO_REFERENCE_DATE,
      columns: ["Premissa ou resultado", "Valor"],
      rows: assumptions,
    });
    if (!opened) toast({ title: "Não foi possível abrir a impressão", description: "Permita janelas pop-up para salvar o resumo em PDF.", variant: "destructive" });
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-6" data-testid="accountant-ir">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Calculator size={20} /> Calculadora de IR
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Simule tributos estimados com premissas editáveis para planejamento.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Form {...form}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Dados para Cálculo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {companies.length > 0 && (
                <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Building2 size={13} className="text-primary" /> Preencher com dados de uma empresa
                  </label>
                  <Select
                    value={selectedCompanyId}
                    onValueChange={(v) => void handleLoadCompanyFinancials(v)}
                    disabled={loadingCompanyData}
                  >
                    <SelectTrigger data-testid="select-ir-company">
                      <SelectValue placeholder="Digitar manualmente ou selecionar empresa..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_manual">Preenchimento manual</SelectItem>
                      {companies.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {loadedCompanyNote && (
                    <p className="text-xs text-primary font-medium">{loadedCompanyNote}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField control={form.control} name="annualRevenue" render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel>Receita Bruta Anual (R$)</FormLabel>
                    <FormControl><Input {...field} type="number" step="0.01" min="0" placeholder="360000.00" data-testid="input-ir-revenue" /></FormControl>
                  </FormItem>
                )} />
                <FormField control={form.control} name="annualExpenses" render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel>Despesas Anuais (R$)</FormLabel>
                    <FormControl><Input {...field} type="number" step="0.01" min="0" placeholder="200000.00" data-testid="input-ir-expenses" /></FormControl>
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="periodYear" render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel>Ano de referência</FormLabel>
                  <FormControl><Input {...field} type="number" min="2000" max="2100" step="1" data-testid="input-ir-period" /></FormControl>
                </FormItem>
              )} />

              <FormField control={form.control} name="regime" render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel>Regime Tributário</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger data-testid="select-ir-regime"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="simples_nacional">Simples Nacional (até R$ 4,8M/ano)</SelectItem>
                      <SelectItem value="lucro_presumido">Lucro Presumido</SelectItem>
                      <SelectItem value="lucro_real">Lucro Real</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />

              {regime === "simples_nacional" && (
                <FormField control={form.control} name="anexo" render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel>Anexo do Simples</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="I">Anexo I — Comércio</SelectItem>
                        <SelectItem value="III">Anexo III — Serviços em geral</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Serviços contábeis geralmente se enquadram no Anexo III</p>
                  </FormItem>
                )} />
              )}

              {regime === "lucro_presumido" && (
                <FormField control={form.control} name="tipo" render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel>Tipo de Atividade</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="servicos">Serviços (presunção 32%)</SelectItem>
                        <SelectItem value="comercio">Comércio / Indústria (presunção 8%)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
              )}

              <Button className="w-full" onClick={handleCalc} disabled={loading} data-testid="button-calculate-ir">
                {loading ? "Calculando..." : <><Calculator size={16} className="mr-2" /> Calcular Tributos</>}
              </Button>

              <div className="bg-muted/50 rounded-lg p-3 flex gap-2">
                <Info size={14} className="text-muted-foreground mt-0.5 shrink-0" />
                <p className="text-xs text-muted-foreground">
                  Cálculo estimativo para fins de planejamento tributário. Consulte sempre a legislação vigente e considere variações específicas da empresa.
                </p>
              </div>
            </CardContent>
          </Card>
          </Form>

          {result && (
            <Card>
              <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <TrendingUp size={15} /> Simulação — {result.regime}
                    </CardTitle>
                    <Button variant="outline" size="sm" onClick={exportResultPdf} data-testid="button-export-ir-pdf">
                      <Download size={14} className="mr-2" /> Exportar PDF
                    </Button>
                  </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">Ano de referência: {calculatedInputs?.periodYear} · Data-base demonstrativa: {DEMO_REFERENCE_DATE}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-green-50 border border-green-100 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground">Receita Bruta</p>
                    <p className="text-lg font-bold text-green-700">{formatCurrency(result.annualRevenue)}</p>
                  </div>
                  <div className="bg-red-50 border border-red-100 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground">Despesas</p>
                    <p className="text-lg font-bold text-red-600">{formatCurrency(result.annualExpenses)}</p>
                  </div>
                  <div className="bg-orange-50 border border-orange-100 rounded-lg p-3 col-span-2">
                    <p className="text-xs text-muted-foreground">Total de Tributos</p>
                    <div className="flex items-baseline gap-2">
                      <p className="text-2xl font-bold text-orange-600">{formatCurrency(result.totalTax)}</p>
                      <Badge variant="secondary" className="text-xs">{result.effectiveRate.toFixed(2)}% da receita</Badge>
                    </div>
                  </div>
                  <div className="bg-accent border border-border rounded-lg p-3 col-span-2">
                    <p className="text-xs text-muted-foreground">Lucro Líquido após tributos</p>
                    <p className={`text-2xl font-bold ${result.lucroLiquido >= 0 ? "text-primary" : "text-red-600"}`}>
                      {formatCurrency(result.lucroLiquido)}
                    </p>
                  </div>
                </div>

                <Separator />

                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Composição dos Tributos</p>
                  <div className="space-y-2">
                    {[
                      { label: "IRPJ", value: result.irpj, desc: "Imposto de Renda Pessoa Jurídica" },
                      { label: "CSLL", value: result.csll, desc: "Contribuição Social sobre Lucro Líquido" },
                      { label: "PIS", value: result.pis, desc: "PIS/Pasep" },
                      { label: "COFINS", value: result.cofins, desc: "Contribuição para Financiamento da Seguridade" },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between py-1.5 border-b border-border last:border-0">
                        <div>
                          <span className="text-sm font-medium">{item.label}</span>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                        <span className="text-sm font-semibold text-orange-600">{formatCurrency(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {result.details && Object.keys(result.details).length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Detalhes do Regime</p>
                      <div className="space-y-1">
                        {Object.entries(result.details).map(([k, v]) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="text-muted-foreground capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</span>
                            <span className="font-medium">
                              {typeof v === "number"
                                ? (k.toLowerCase().includes("rate") || k.toLowerCase().includes("aliquota"))
                                  ? `${Number(v).toFixed(2)}%`
                                  : (k.toLowerCase().includes("cumulativos") ? (v ? "Sim" : "Não") : formatCurrency(Number(v)))
                                : String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {!result && (
            <Card className="flex items-center justify-center">
              <CardContent className="text-center py-12">
                <Calculator size={40} className="text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Preencha os dados e clique em</p>
                <p className="text-sm font-semibold text-muted-foreground">Calcular Tributos</p>
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Tabela Simples Nacional — Faixas de Tributação</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 pr-4 font-semibold text-muted-foreground">Faixa</th>
                    <th className="text-left py-2 pr-4 font-semibold text-muted-foreground">Receita Bruta Anual</th>
                    <th className="text-right py-2 pr-4 font-semibold text-muted-foreground">Alíq. Nominal (Anx. I)</th>
                    <th className="text-right py-2 font-semibold text-muted-foreground">Alíq. Nominal (Anx. III)</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["1ª", "Até R$ 180.000", "4,00%", "6,00%"],
                    ["2ª", "R$ 180.001 a R$ 360.000", "7,30%", "11,20%"],
                    ["3ª", "R$ 360.001 a R$ 720.000", "9,50%", "13,50%"],
                    ["4ª", "R$ 720.001 a R$ 1.800.000", "10,70%", "16,00%"],
                    ["5ª", "R$ 1.800.001 a R$ 3.600.000", "14,30%", "21,00%"],
                    ["6ª", "R$ 3.600.001 a R$ 4.800.000", "19,00%", "33,00%"],
                  ].map(([faixa, receita, anx1, anx3]) => (
                    <tr key={faixa} className="border-b border-border last:border-0">
                      <td className="py-2 pr-4 font-medium">{faixa}</td>
                      <td className="py-2 pr-4 text-muted-foreground">{receita}</td>
                      <td className="py-2 pr-4 text-right font-mono">{anx1}</td>
                      <td className="py-2 text-right font-mono">{anx3}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
