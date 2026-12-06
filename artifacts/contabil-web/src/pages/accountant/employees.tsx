import { useState, useMemo, useRef } from "react";
import { useParams } from "wouter";
import {
  useListEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  useImportEmployees,
  useListCompanies,
  getListEmployeesQueryKey,
} from "@workspace/api-client-react";
import type { ImportEmployeesInput } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Users, Plus, ArrowLeft, Search, Edit3, UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency, formatDate } from "@/lib/format";
import { Link } from "wouter";
import { DEMO_REFERENCE_DATE } from "@/lib/demoReference";
import { parseEmployeeCsv, type CsvEmployee } from "@/lib/employeeCsv";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Download, FileUp, ShieldCheck, TriangleAlert } from "lucide-react";
import { DebouncedSearchInput } from "@/components/DebouncedSearchInput";

const hireSchema = z.object({
  name: z.string().min(2, "Nome deve ter ao menos 2 caracteres"),
  cpf: z.string().refine((v) => v.replace(/\D/g, "").length === 11, {
    message: "CPF inválido — informe exatamente 11 dígitos",
  }),
  position: z.string().min(1, "Cargo é obrigatório"),
  department: z.string().optional(),
  salary: z.string().min(1, "Salário é obrigatório").refine((v) => !isNaN(Number(v)) && Number(v) > 0, "Salário deve ser um valor positivo"),
  startDate: z.string().min(1, "Data de admissão é obrigatória"),
});
type HireForm = z.infer<typeof hireSchema>;

const editEmpSchema = z.object({
  position: z.string().min(1, "Cargo é obrigatório"),
  department: z.string().optional(),
  salary: z.string().min(1, "Salário é obrigatório").refine((v) => !isNaN(Number(v)) && Number(v) > 0, "Salário deve ser um valor positivo"),
  status: z.enum(["active", "vacation", "leave", "fired"]),
});
type EditEmpForm = z.infer<typeof editEmpSchema>;

const STATUS_LABEL: Record<string, string> = { active: "Ativo", fired: "Demitido", vacation: "Férias", leave: "Licença" };
const STATUS_CLASS: Record<string, string> = {
  active: "bg-green-100 text-green-800 border-green-200",
  fired: "bg-red-100 text-red-800 border-red-200",
  vacation: "bg-accent text-accent-foreground border-accent",
  leave: "bg-amber-100 text-amber-800 border-amber-200",
};

type Employee = {
  id: number; name: string; cpf?: string | null; position: string;
  department?: string | null; salary: string | number; startDate: string;
  endDate?: string | null; status: string;
};

export default function AccountantEmployees() {
  const params = useParams<{ id: string }>();
  const companyId = Number(params.id);
  const { data, isLoading } = useListEmployees(companyId, {
    query: { enabled: !!companyId, queryKey: getListEmployeesQueryKey(companyId) },
  });
  const { data: companies } = useListCompanies();
  const company = (companies ?? []).find((c) => c.id === companyId);
  const createMutation = useCreateEmployee();
  const updateMutation = useUpdateEmployee();
  const importMutation = useImportEmployees();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [hireOpen, setHireOpen] = useState(false);
  const [editEmp, setEditEmp] = useState<Employee | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<CsvEmployee[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importServerError, setImportServerError] = useState("");
  const [readingCsv, setReadingCsv] = useState(false);
  const csvSequence = useRef(0);
  const [importAuthorized, setImportAuthorized] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("_all");

  const hireForm = useForm<HireForm>({
    resolver: zodResolver(hireSchema),
    defaultValues: { name: "", cpf: "", position: "", department: "", salary: "", startDate: DEMO_REFERENCE_DATE },
  });
  const editForm = useForm<EditEmpForm>({
    resolver: zodResolver(editEmpSchema),
    defaultValues: { position: "", department: "", salary: "", status: "active" },
  });

  const filtered = useMemo(() => {
    const list = (data ?? []) as Employee[];
    return list.filter((e) => {
      const matchSearch = !search || e.name.toLowerCase().includes(search.toLowerCase()) ||
        (e.position ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (e.department ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (e.cpf ?? "").includes(search);
      const matchStatus = statusFilter === "_all" || e.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [data, search, statusFilter]);

  const stats = useMemo(() => {
    const list = (data ?? []) as Employee[];
    return {
      total: list.length,
      active: list.filter((e) => e.status === "active").length,
      vacation: list.filter((e) => e.status === "vacation").length,
      leave: list.filter((e) => e.status === "leave").length,
      folha: list.filter((e) => e.status === "active").reduce((s, e) => s + Number(e.salary), 0),
    };
  }, [data]);

  const onHire = async (values: HireForm) => {
    try {
      await createMutation.mutateAsync({
        companyId,
        data: {
          name: values.name,
          cpf: values.cpf.replace(/\D/g, ""),
          position: values.position,
          department: values.department || undefined,
          salary: Number(values.salary),
          startDate: values.startDate,
        },
      });
      queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
      toast({ title: "Funcionário contratado!" });
      setHireOpen(false);
      hireForm.reset();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao contratar funcionário.";
      toast({ title: "Erro", description: msg, variant: "destructive" });
    }
  };

  const onEditSave = async (values: EditEmpForm) => {
    if (!editEmp) return;
    try {
      const payload: Record<string, unknown> = {
        position: values.position,
        salary: Number(values.salary),
        status: values.status,
      };
      if (values.department) payload.department = values.department;
      if (values.status === "fired" && editEmp.status !== "fired") {
        payload.endDate = DEMO_REFERENCE_DATE;
      }
      await updateMutation.mutateAsync({ companyId, employeeId: editEmp.id, data: payload });
      queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
      toast({ title: "Funcionário atualizado!" });
      setEditEmp(null);
    } catch {
      toast({ title: "Erro ao atualizar.", variant: "destructive" });
    }
  };

  const fireEmployee = async (emp: Employee) => {
    try {
      await updateMutation.mutateAsync({
        companyId,
        employeeId: emp.id,
        data: { status: "fired", endDate: DEMO_REFERENCE_DATE },
      });
      queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
      toast({ title: "Funcionário demitido." });
    } catch {
      toast({ title: "Erro ao demitir.", variant: "destructive" });
    }
  };

  const selectEmployeeCsv = async (file?: File) => {
    const sequence = ++csvSequence.current;
    setImportRows([]);
    setImportErrors([]);
    setImportServerError("");
    setImportAuthorized(false);
    setImportFileName(file?.name ?? "");
    if (!file) return;
    if (file.size > 64 * 1024) {
      setImportErrors(["O CSV deve ter no máximo 64 KB."]);
      return;
    }
    setReadingCsv(true);
    try {
      const result = parseEmployeeCsv(await file.text());
      if (csvSequence.current !== sequence) return;
      setImportRows(result.employees);
      setImportErrors(result.errors);
    } catch {
      if (csvSequence.current === sequence) setImportErrors(["Não foi possível ler o arquivo. Selecione outro CSV."]);
    } finally {
      if (csvSequence.current === sequence) setReadingCsv(false);
    }
  };

  const downloadEmployeeCsvTemplate = () => {
    const csv = "nome;cpf;cargo;departamento;salario;data_admissao;email;telefone\n";
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-funcionarios-esocial.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const onImportEmployees = async () => {
    if (!importAuthorized || importRows.length === 0) return;
    setImportServerError("");
    try {
      const data: ImportEmployeesInput = { authorized: true, employees: importRows };
      const result = await importMutation.mutateAsync({ companyId, data });
      await queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey(companyId) });
      toast({
        title: "Importação concluída",
        description: `${result.imported} funcionário(s) adicionado(s) para preparação. Nenhum evento foi transmitido ao eSocial.`,
      });
      setImportOpen(false);
      setImportRows([]);
      setImportErrors([]);
      setImportAuthorized(false);
      setImportFileName("");
    } catch (error) {
      const apiError = error as { data?: { error?: string } };
      const message = apiError.data?.error ?? (error instanceof Error ? error.message : "Confira o arquivo e tente novamente.");
      setImportServerError(message);
      toast({
        title: "Não foi possível importar",
        description: message,
        variant: "destructive",
      });
    }
  };

  const openEdit = (emp: Employee) => {
    setEditEmp(emp);
    editForm.reset({
      position: emp.position,
      department: emp.department ?? "",
      salary: String(Number(emp.salary)),
      status: emp.status as EditEmpForm["status"],
    });
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="accountant-employees">
        {/* Header with breadcrumb */}
        <div>
          <Link href="/accountant/companies">
            <span className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-1.5 cursor-pointer w-fit">
              <ArrowLeft size={14} /> Empresas
            </span>
          </Link>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                <Users size={24} className="text-primary" /> Funcionários
              </h1>
              <p className="text-sm text-muted-foreground">
                {company ? company.name : `Empresa #${companyId}`}
                {company?.taxRegime ? ` · ${company.taxRegime.replace("_", " ").replace(/\b\w/g, l => l.toUpperCase())}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setImportOpen(true)} data-testid="button-import-esocial-employees">
                <FileUp size={15} className="mr-2" /> Importar para eSocial
              </Button>
              <Button onClick={() => setHireOpen(true)} data-testid="button-hire-employee">
                <Plus size={16} className="mr-2" /> Contratar
              </Button>
            </div>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Total", value: stats.total, color: "text-foreground" },
            { label: "Ativos", value: stats.active, color: "text-green-600" },
            { label: "Em Férias", value: stats.vacation, color: "text-primary" },
            { label: "Em Licença", value: stats.leave, color: "text-amber-600" },
            { label: "Folha Mensal", value: formatCurrency(stats.folha), color: "text-primary", wide: true },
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
              placeholder="Buscar por nome, cargo, CPF..."
              ariaLabel="Buscar funcionários"
              value={search}
              onValueChange={setSearch}
              dataTestId="input-search-employees"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">Todos os status</SelectItem>
              <SelectItem value="active">Ativos</SelectItem>
              <SelectItem value="vacation">Em Férias</SelectItem>
              <SelectItem value="leave">Em Licença</SelectItem>
              <SelectItem value="fired">Demitidos</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Employee list */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              Equipe — {filtered.length} {filtered.length === 1 ? "funcionário" : "funcionários"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center">
                <Users size={36} className="mx-auto text-muted-foreground/30 mb-2" />
                <p className="text-sm text-muted-foreground">
                  {search || statusFilter !== "_all" ? "Nenhum funcionário encontrado." : "Nenhum funcionário cadastrado."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filtered.map((emp) => (
                  <div key={emp.id} className="py-3 flex items-center justify-between gap-3" data-testid={`row-employee-${emp.id}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Avatar */}
                      <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
                        {emp.name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">{emp.name}</p>
                          <span className={`text-xs font-medium px-1.5 py-0.5 rounded border ${STATUS_CLASS[emp.status] ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
                            {STATUS_LABEL[emp.status] ?? emp.status}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {emp.position}{emp.department ? ` · ${emp.department}` : ""} · CPF: {emp.cpf ?? "—"} · Admitido: {formatDate(emp.startDate)}
                          {emp.endDate ? ` · Saída: ${formatDate(emp.endDate)}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold text-foreground hidden sm:block">{formatCurrency(Number(emp.salary))}</span>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(emp)}>
                        <Edit3 size={14} />
                      </Button>
                      {emp.status === "active" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => fireEmployee(emp)}
                          disabled={updateMutation.isPending}
                          data-testid={`button-fire-${emp.id}`}
                        >
                          <UserX size={14} />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Authorized eSocial preparation import */}
        <Dialog open={importOpen} onOpenChange={(open) => {
          if (importMutation.isPending) return;
          setImportOpen(open);
          if (!open) {
            csvSequence.current += 1;
            setReadingCsv(false);
            setImportRows([]);
            setImportErrors([]);
            setImportServerError("");
            setImportAuthorized(false);
            setImportFileName("");
          }
        }}>
          <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Importar dados para preparação do eSocial</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                <TriangleAlert size={16} />
                <AlertDescription>
                  Esta importação grava os dados no cadastro da empresa para revisão. Ela não valida eventos do governo nem transmite informações ao eSocial. Só importe dados para os quais a empresa autorizou o escritório.
                </AlertDescription>
              </Alert>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <Label htmlFor="employee-csv">Arquivo CSV de funcionários</Label>
                  <Input
                    id="employee-csv"
                    type="file"
                    accept=".csv,text/csv"
                    disabled={importMutation.isPending || readingCsv}
                    onChange={(event) => { void selectEmployeeCsv(event.target.files?.[0]); }}
                    data-testid="input-esocial-employee-csv"
                  />
                  {importFileName && <p className="text-xs text-muted-foreground">{importFileName}</p>}
                </div>
                <Button type="button" variant="outline" onClick={downloadEmployeeCsvTemplate}>
                  <Download size={14} className="mr-2" /> Baixar modelo
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Colunas: nome, CPF, cargo, departamento, salário, data de admissão (AAAA-MM-DD), e-mail e telefone. Limite: 100 funcionários e 64 KB.
              </p>
              {(importErrors.length > 0 || importServerError) && (
                <Alert variant="destructive">
                  <AlertDescription>{importErrors.join(" ") || importServerError}</AlertDescription>
                </Alert>
              )}
              {importRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{importRows.length} funcionário(s) prontos para revisão</p>
                  <div className="max-h-52 overflow-auto rounded-md border">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-muted text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Nome</th>
                          <th className="px-3 py-2">CPF</th>
                          <th className="px-3 py-2">Cargo</th>
                          <th className="px-3 py-2">Departamento</th>
                          <th className="px-3 py-2">Admissão</th>
                          <th className="px-3 py-2">Salário</th>
                          <th className="px-3 py-2">E-mail</th>
                          <th className="px-3 py-2">Telefone</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importRows.map((employee, index) => (
                          <tr key={`${employee.cpf}-${index}`} className="border-t">
                            <td className="px-3 py-2">{employee.name}</td>
                            <td className="px-3 py-2">{employee.cpf}</td>
                            <td className="px-3 py-2">{employee.position}</td>
                            <td className="px-3 py-2">{employee.department ?? "—"}</td>
                            <td className="px-3 py-2">{employee.startDate}</td>
                            <td className="px-3 py-2">{formatCurrency(employee.salary)}</td>
                            <td className="px-3 py-2">{employee.email ?? "—"}</td>
                            <td className="px-3 py-2">{employee.phone ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox disabled={importMutation.isPending} checked={importAuthorized} onCheckedChange={(checked) => setImportAuthorized(checked === true)} />
                <span>Confirmo que tenho autorização da empresa para importar esses dados pessoais e salariais.</span>
              </label>
              <div className="flex items-start gap-2 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
                <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                <span>Envio online ao eSocial permanece desativado. A transmissão exige certificado digital, procuração/autorização e ambiente habilitado.</span>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={importMutation.isPending} onClick={() => {
                csvSequence.current += 1;
                setReadingCsv(false);
                setImportOpen(false);
                setImportRows([]);
                setImportErrors([]);
                setImportServerError("");
                setImportAuthorized(false);
                setImportFileName("");
              }}>Cancelar</Button>
              <Button
                type="button"
                onClick={onImportEmployees}
                disabled={!importAuthorized || readingCsv || importRows.length === 0 || importMutation.isPending || importErrors.length > 0}
                data-testid="button-submit-esocial-import"
              >
                {importMutation.isPending ? "Importando..." : "Importar para preparação"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Hire dialog */}
        <Dialog open={hireOpen} onOpenChange={setHireOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Contratar Funcionário</DialogTitle>
            </DialogHeader>
            <Form {...hireForm}>
              <form onSubmit={hireForm.handleSubmit(onHire)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={hireForm.control} name="name" render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Nome Completo</FormLabel>
                      <FormControl><Input {...field} placeholder="João da Silva" data-testid="input-employee-name" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={hireForm.control} name="cpf" render={({ field }) => (
                    <FormItem>
                      <FormLabel>CPF</FormLabel>
                      <FormControl><Input {...field} placeholder="000.000.000-00" data-testid="input-employee-cpf" /></FormControl>
                      <FormDescription className="text-xs">11 dígitos</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={hireForm.control} name="salary" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Salário (R$)</FormLabel>
                      <FormControl><Input {...field} type="number" step="0.01" placeholder="3000.00" data-testid="input-employee-salary" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={hireForm.control} name="position" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cargo</FormLabel>
                      <FormControl><Input {...field} placeholder="Ex: Analista" data-testid="input-employee-position" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={hireForm.control} name="department" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Departamento</FormLabel>
                      <FormControl><Input {...field} placeholder="Ex: TI" data-testid="input-employee-department" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={hireForm.control} name="startDate" render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Data de Admissão</FormLabel>
                      <FormControl><Input {...field} type="date" data-testid="input-employee-startdate" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setHireOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-employee">
                    {createMutation.isPending ? "Salvando..." : "Contratar"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Edit dialog */}
        <Dialog open={!!editEmp} onOpenChange={(o) => { if (!o) setEditEmp(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Funcionário — {editEmp?.name}</DialogTitle>
            </DialogHeader>
            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(onEditSave)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={editForm.control} name="position" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cargo</FormLabel>
                      <FormControl><Input {...field} placeholder="Ex: Analista" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editForm.control} name="department" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Departamento</FormLabel>
                      <FormControl><Input {...field} placeholder="Ex: TI" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editForm.control} name="salary" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Salário (R$)</FormLabel>
                      <FormControl><Input {...field} type="number" step="0.01" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editForm.control} name="status" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="active">Ativo</SelectItem>
                          <SelectItem value="vacation">Em Férias</SelectItem>
                          <SelectItem value="leave">Em Licença</SelectItem>
                          <SelectItem value="fired">Demitido</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditEmp(null)}>Cancelar</Button>
                  <Button type="submit" disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? "Salvando..." : "Salvar"}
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
