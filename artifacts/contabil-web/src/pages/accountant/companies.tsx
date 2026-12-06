import { useState, useMemo, useRef } from "react";
import { useLocation } from "wouter";
import {
  useListCompanies,
  useCreateCompany,
  useUpdateCompany,
  getListCompaniesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";
import { lookupCnpj } from "@workspace/api-client-react";
import type { CnpjLookupResult } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Building2, Plus, Users, FileText, TrendingUp, Calendar,
  Mail, Search, Phone, MapPin, Edit3, Power, ChevronRight,
  LoaderCircle, SearchCheck, TriangleAlert, ExternalLink, FileCog,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";
import { isValidCnpj, normalizeCnpj } from "@/lib/cnpj";
import { DebouncedSearchInput } from "@/components/DebouncedSearchInput";

const REGIME_LABEL: Record<string, string> = {
  simples_nacional: "Simples Nacional",
  lucro_presumido: "Lucro Presumido",
  lucro_real: "Lucro Real",
  mei: "MEI",
  outro: "Outro",
};
const REGIME_COLOR: Record<string, string> = {
  simples_nacional: "bg-emerald-100 text-emerald-800 border-emerald-200",
  lucro_presumido: "bg-accent text-accent-foreground border-accent",
  lucro_real: "bg-violet-100 text-violet-800 border-violet-200",
  mei: "bg-amber-100 text-amber-800 border-amber-200",
  outro: "bg-gray-100 text-gray-700 border-gray-200",
};

const companySchema = z.object({
  name: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
  cnpj: z.string().refine(isValidCnpj, "CNPJ inválido — confira os caracteres e dígitos verificadores"),
  taxRegime: z.enum(["simples_nacional", "lucro_presumido", "lucro_real", "mei", "outro"]).optional(),
  sector: z.string().optional(),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")),
  phone: z.string().optional(),
  address: z.string().optional(),
});
type CompanyForm = z.infer<typeof companySchema>;

type Company = {
  id: number; name: string; cnpj?: string | null; sector?: string | null;
  taxRegime?: string | null; email?: string | null; phone?: string | null;
  address?: string | null; status: string; clientUserId?: number | null; createdAt: string;
};

export default function AccountantCompanies() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { data, isLoading } = useListCompanies();
  const createMutation = useCreateCompany();
  const updateMutation = useUpdateCompany();
  const cnpjLookupMutation = useMutation({ mutationFn: (cnpj: string) => lookupCnpj(cnpj) });
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [editCompany, setEditCompany] = useState<Company | null>(null);
  const [search, setSearch] = useState("");
  const [regimeFilter, setRegimeFilter] = useState("_all");
  const [cnpjLookup, setCnpjLookup] = useState<CnpjLookupResult | null>(null);
  const [cnpjDataReviewed, setCnpjDataReviewed] = useState(false);
  const [cnpjError, setCnpjError] = useState("");
  const lookupSequence = useRef(0);

  const form = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: "", cnpj: "", taxRegime: undefined, sector: "", email: "", phone: "", address: "" },
  });
  const editForm = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: "", cnpj: "", taxRegime: undefined, sector: "", email: "", phone: "", address: "" },
  });

  const filtered = useMemo(() => {
    const list = (data ?? []) as Company[];
    return list.filter((c) => {
      const matchSearch = !search || c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.cnpj ?? "").includes(search) || (c.sector ?? "").toLowerCase().includes(search.toLowerCase());
      const matchRegime = regimeFilter === "_all" || c.taxRegime === regimeFilter;
      return matchSearch && matchRegime;
    });
  }, [data, search, regimeFilter]);

  const stats = useMemo(() => {
    const list = (data ?? []) as Company[];
    return {
      total: list.length,
      active: list.filter((c) => c.status === "active").length,
      sn: list.filter((c) => c.taxRegime === "simples_nacional").length,
      lp: list.filter((c) => c.taxRegime === "lucro_presumido").length,
      lr: list.filter((c) => c.taxRegime === "lucro_real").length,
      linked: list.filter((c) => !!c.clientUserId).length,
    };
  }, [data]);

  const onCreate = async (values: CompanyForm) => {
    if (cnpjLookupMutation.isPending) return;
    if (cnpjLookup && normalizeCnpj(values.cnpj) !== cnpjLookup.cnpj) {
      form.setError("cnpj", { message: "O CNPJ mudou. Consulte novamente ou descarte os dados da consulta." });
      return;
    }
    if (cnpjLookup && !cnpjDataReviewed) {
      toast({
        title: "Revise os dados consultados",
        description: "Confirme a revisão dos campos preenchidos ou altere os dados antes de salvar.",
        variant: "destructive",
      });
      return;
    }
    try {
      await createMutation.mutateAsync({
        data: {
          name: values.name,
          cnpj: normalizeCnpj(values.cnpj),
          taxRegime: values.taxRegime ?? null,
          sector: values.sector || null,
          email: values.email || null,
          phone: values.phone || null,
          address: values.address || null,
          status: "active",
        },
      });
      queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
      toast({ title: "Empresa criada com sucesso!" });
      setCreateOpen(false);
      form.reset();
      setCnpjLookup(null);
      setCnpjDataReviewed(false);
    } catch (err: unknown) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Erro ao criar empresa.", variant: "destructive" });
    }
  };

  const onEdit = async (values: CompanyForm) => {
    if (!editCompany) return;
    try {
      await updateMutation.mutateAsync({
        id: editCompany.id,
        data: {
          name: values.name,
          cnpj: normalizeCnpj(values.cnpj),
          taxRegime: values.taxRegime ?? null,
          sector: values.sector || null,
          email: values.email || null,
          phone: values.phone || null,
          address: values.address || null,
        },
      });
      queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
      toast({ title: "Empresa atualizada!" });
      setEditCompany(null);
    } catch {
      toast({ title: "Erro ao atualizar empresa.", variant: "destructive" });
    }
  };

  const toggleStatus = async (id: number, currentStatus: string) => {
    try {
      const newStatus = currentStatus === "active" ? "inactive" : "active";
      await updateMutation.mutateAsync({ id, data: { status: newStatus } });
      queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
      toast({ title: newStatus === "inactive" ? "Empresa inativada." : "Empresa reativada." });
    } catch {
      toast({ title: "Erro ao alterar status.", variant: "destructive" });
    }
  };

  const openEdit = (c: Company) => {
    setEditCompany(c);
    editForm.reset({
      name: c.name,
      cnpj: c.cnpj ?? "",
      taxRegime: (c.taxRegime as CompanyForm["taxRegime"]) ?? undefined,
      sector: c.sector ?? "",
      email: c.email ?? "",
      phone: c.phone ?? "",
      address: c.address ?? "",
    });
  };

  const runCnpjLookup = async () => {
    const value = form.getValues("cnpj");
    const sequence = ++lookupSequence.current;
    setCnpjError("");
    if (!isValidCnpj(value)) {
      form.setError("cnpj", { type: "validate", message: "Informe um CNPJ válido antes de consultar." });
      return;
    }
    try {
      const result = await cnpjLookupMutation.mutateAsync(normalizeCnpj(value));
      if (sequence !== lookupSequence.current || normalizeCnpj(form.getValues("cnpj")) !== result.cnpj) return;
      form.setValue("cnpj", result.cnpj, { shouldDirty: true, shouldValidate: true });
      form.setValue("name", result.legalName, { shouldDirty: true, shouldValidate: true });
      if (result.address) form.setValue("address", result.address, { shouldDirty: true });
      if (result.phone) form.setValue("phone", result.phone, { shouldDirty: true });
      if (result.email) form.setValue("email", result.email, { shouldDirty: true });
      if (result.sector) form.setValue("sector", result.sector, { shouldDirty: true });
      setCnpjLookup(result);
      setCnpjDataReviewed(false);
      toast({ title: "Dados encontrados", description: "Confira os campos preenchidos antes de salvar." });
    } catch (error) {
      if (sequence !== lookupSequence.current) return;
      const message = error instanceof Error ? error.message : "Preencha os dados manualmente e tente novamente mais tarde.";
      setCnpjError(message);
      toast({
        title: "Consulta indisponível",
        description: message,
        variant: "destructive",
      });
    }
  };

  const renderCompanyFormFields = ({
    control,
    allowCnpjLookup = false,
    onEdited,
  }: {
    control: ReturnType<typeof useForm<CompanyForm>>["control"];
    allowCnpjLookup?: boolean;
    onEdited?: () => void;
  }) => (
    <div className="space-y-4">
      <FormField control={control} name="name" render={({ field }) => (
        <FormItem>
          <FormLabel>Razão Social *</FormLabel>
          <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} placeholder="Tech Innovations Ltda" /></FormControl>
          <FormMessage />
        </FormItem>
      )} />
      <div className="grid grid-cols-2 gap-3">
        <FormField control={control} name="cnpj" render={({ field }) => (
          <FormItem>
            <FormLabel>CNPJ *</FormLabel>
            <div className="flex gap-2">
              <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} placeholder="00.000.000/0000-00 ou alfanumérico" /></FormControl>
              {allowCnpjLookup && (
                <Button type="button" variant="outline" size="sm" className="shrink-0 px-2" onClick={runCnpjLookup} disabled={cnpjLookupMutation.isPending}>
                  {cnpjLookupMutation.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <SearchCheck size={14} />}
                  <span className="sr-only">Consultar CNPJ</span>
                </Button>
              )}
            </div>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={control} name="taxRegime" render={({ field }) => (
          <FormItem>
            <FormLabel>Regime Tributário</FormLabel>
            <Select onValueChange={(value) => { field.onChange(value); onEdited?.(); }} value={field.value ?? ""}>
              <FormControl><SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger></FormControl>
              <SelectContent>
                <SelectItem value="simples_nacional">Simples Nacional</SelectItem>
                <SelectItem value="lucro_presumido">Lucro Presumido</SelectItem>
                <SelectItem value="lucro_real">Lucro Real</SelectItem>
                <SelectItem value="mei">MEI</SelectItem>
                <SelectItem value="outro">Outro</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField control={control} name="sector" render={({ field }) => (
          <FormItem>
            <FormLabel>Setor</FormLabel>
            <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} placeholder="Ex: Tecnologia" /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={control} name="email" render={({ field }) => (
          <FormItem>
            <FormLabel>E-mail</FormLabel>
            <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} type="email" placeholder="contato@empresa.com" /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField control={control} name="phone" render={({ field }) => (
          <FormItem>
            <FormLabel>Telefone</FormLabel>
            <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} placeholder="(11) 99999-9999" /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={control} name="address" render={({ field }) => (
          <FormItem>
            <FormLabel>Endereço</FormLabel>
            <FormControl><Input {...field} onChange={(event) => { field.onChange(event); onEdited?.(); }} placeholder="Rua, Nº, Cidade" /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </div>
    </div>
  );

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="accountant-companies">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Building2 size={24} className="text-primary" /> Empresas
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Gerencie a carteira de clientes do escritório
            </p>
          </div>
          <Button onClick={() => { lookupSequence.current += 1; form.reset(); setCnpjLookup(null); setCnpjError(""); setCnpjDataReviewed(false); setCreateOpen(true); }} data-testid="button-new-company">
            <Plus size={16} className="mr-2" /> Nova Empresa
          </Button>
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-foreground" },
            { label: "Ativas", value: stats.active, color: "text-green-600" },
            { label: "Simples Nacional", value: stats.sn, color: "text-emerald-700" },
            { label: "Lucro Presumido", value: stats.lp, color: "text-primary" },
            { label: "Lucro Real", value: stats.lr, color: "text-violet-700" },
            { label: "Com Portal", value: stats.linked, color: "text-primary" },
          ].map((k) => (
            <Card key={k.label} className="py-3 px-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${k.color}`}>{k.value}</p>
            </Card>
          ))}
        </div>

        {/* Search + filter */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <DebouncedSearchInput
              className="pl-9"
              placeholder="Buscar por nome, CNPJ ou setor..."
              ariaLabel="Buscar empresas"
              value={search}
              onValueChange={setSearch}
              dataTestId="input-search-companies"
            />
          </div>
          <Select value={regimeFilter} onValueChange={setRegimeFilter}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="Regime tributário" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os regimes</SelectItem>
              <SelectItem value="simples_nacional">Simples Nacional</SelectItem>
              <SelectItem value="lucro_presumido">Lucro Presumido</SelectItem>
              <SelectItem value="lucro_real">Lucro Real</SelectItem>
              <SelectItem value="mei">MEI</SelectItem>
              <SelectItem value="outro">Outro</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Companies list */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <Building2 size={40} className="mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {search || regimeFilter !== "_all" ? "Nenhuma empresa encontrada." : "Nenhuma empresa cadastrada."}
              </p>
              {!search && regimeFilter === "_all" && (
                <p className="text-xs text-muted-foreground mt-1">Crie uma empresa e gere um convite para o cliente.</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filtered.map((company) => (
              <Card
                key={company.id}
                className={`transition-shadow hover:shadow-md ${company.status === "inactive" ? "opacity-60" : ""}`}
                data-testid={`row-company-${company.id}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <p className="text-base font-semibold text-foreground truncate">{company.name}</p>
                        <Badge variant={company.status === "active" ? "default" : "secondary"} className="text-xs shrink-0">
                          {company.status === "active" ? "Ativa" : "Inativa"}
                        </Badge>
                        {company.taxRegime && (
                          <span className={`text-xs font-medium px-2 py-0.5 rounded border ${REGIME_COLOR[company.taxRegime] ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
                            {REGIME_LABEL[company.taxRegime] ?? company.taxRegime}
                          </span>
                        )}
                        {company.clientUserId ? (
                          <Badge variant="outline" className="text-xs text-green-600 border-green-300 shrink-0">Portal ativo</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs text-amber-600 border-amber-300 shrink-0">Sem portal</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="font-mono">CNPJ: {company.cnpj ?? "—"}</span>
                        {company.sector && <span>{company.sector}</span>}
                        {company.phone && <span className="flex items-center gap-1"><Phone size={11} />{company.phone}</span>}
                        {company.email && <span className="flex items-center gap-1"><Mail size={11} />{company.email}</span>}
                        {company.address && <span className="flex items-center gap-1"><MapPin size={11} />{company.address}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">Criada em {formatDate(company.createdAt)}</p>
                    </div>

                    {/* Right: edit */}
                    <Button variant="ghost" size="icon" onClick={() => openEdit(company)} className="shrink-0 h-8 w-8">
                      <Edit3 size={14} />
                    </Button>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border/50">
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/companies/${company.id}/employees`)} data-testid={`button-employees-${company.id}`}>
                      <Users size={13} className="mr-1.5" /> Funcionários
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/companies/${company.id}/fiscal`)} data-testid={`button-fiscal-integrations-${company.id}`}>
                      <FileCog size={13} className="mr-1.5" /> Integrações fiscais
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/companies/${company.id}/invoices`)} data-testid={`button-invoices-${company.id}`}>
                      <FileText size={13} className="mr-1.5" /> Notas Fiscais
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/companies/${company.id}/financials`)} data-testid={`button-financials-${company.id}`}>
                      <TrendingUp size={13} className="mr-1.5" /> Financeiro
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/companies/${company.id}/vacations`)} data-testid={`button-vacations-${company.id}`}>
                      <Calendar size={13} className="mr-1.5" /> Férias
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`/accountant/invites?companyId=${company.id}`)} data-testid={`button-invite-${company.id}`}>
                      <Mail size={13} className="mr-1.5" /> Convite
                    </Button>
                    <div className="ml-auto">
                      <Button
                        variant="ghost"
                        size="sm"
                        className={company.status === "active" ? "text-destructive hover:text-destructive" : "text-green-600 hover:text-green-700"}
                        onClick={() => toggleStatus(company.id, company.status)}
                        disabled={updateMutation.isPending}
                        data-testid={`button-toggle-${company.id}`}
                      >
                        <Power size={13} className="mr-1.5" />
                        {company.status === "active" ? "Inativar" : "Ativar"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Create dialog */}
        <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) { lookupSequence.current += 1; setCnpjLookup(null); setCnpjDataReviewed(false); } }}>
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Nova Empresa</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onCreate)} className="space-y-4">
                <fieldset disabled={cnpjLookupMutation.isPending || createMutation.isPending}>
                  {renderCompanyFormFields({
                    control: form.control,
                    allowCnpjLookup: true,
                    onEdited: () => { if (cnpjLookup) setCnpjDataReviewed(false); },
                  })}
                </fieldset>
                {cnpjError && (
                  <Alert variant="destructive"><AlertDescription>{cnpjError} Continue manualmente ou tente novamente.</AlertDescription></Alert>
                )}
                {cnpjLookup && (
                  <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                    <TriangleAlert size={16} />
                    <AlertDescription>
                      <p className="font-semibold">Dados de fonte agregadora — não são confirmação oficial da Receita Federal.</p>
                      <p className="mt-1">Consulta em {new Date(cnpjLookup.consultedAt).toLocaleString("pt-BR")} · situação informada: {cnpjLookup.registrationStatus ?? "não disponível"}.</p>
                      <p className="mt-1">Atualização da base: não informada pela fonte. A data de consulta não comprova a atualização do cadastro.</p>
                      <a className="mt-1 inline-flex items-center gap-1 underline" href={cnpjLookup.sourceUrl} target="_blank" rel="noreferrer">
                        {cnpjLookup.source} <ExternalLink size={12} />
                      </a>
                      <label className="mt-3 flex cursor-pointer items-center gap-2 font-medium">
                        <Checkbox checked={cnpjDataReviewed} onCheckedChange={(checked) => setCnpjDataReviewed(checked === true)} />
                        Revisei os campos preenchidos e confirmo os dados para este cadastro
                      </label>
                      <Button type="button" variant="link" className="h-auto p-0 pt-2 text-current" onClick={() => {
                        const currentCnpj = form.getValues("cnpj");
                        form.reset({ name: "", cnpj: currentCnpj, taxRegime: undefined, sector: "", email: "", phone: "", address: "" });
                        setCnpjLookup(null);
                        setCnpjDataReviewed(false);
                        setCnpjError("");
                      }}>Descartar dados consultados e preencher manualmente</Button>
                    </AlertDescription>
                  </Alert>
                )}
                {!cnpjLookup && (
                  <p className="text-xs text-muted-foreground">
                    A consulta é opcional. Se estiver indisponível, você pode continuar preenchendo os campos manualmente.
                  </p>
                )}
                <DialogFooter>
                   <Button type="button" variant="outline" onClick={() => { lookupSequence.current += 1; setCreateOpen(false); }}>Cancelar</Button>
                   <Button type="submit" disabled={createMutation.isPending || cnpjLookupMutation.isPending || (!!cnpjLookup && !cnpjDataReviewed)} data-testid="button-submit-company">
                    {createMutation.isPending ? "Salvando..." : "Criar Empresa"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Edit dialog */}
        <Dialog open={!!editCompany} onOpenChange={(o) => { if (!o) setEditCompany(null); }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Editar Empresa</DialogTitle>
            </DialogHeader>
            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(onEdit)} className="space-y-4">
                {renderCompanyFormFields({ control: editForm.control })}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditCompany(null)}>Cancelar</Button>
                  <Button type="submit" disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? "Salvando..." : "Salvar Alterações"}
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
