import { useState } from "react";
import { useParams } from "wouter";
import {
  useListVacations,
  useCreateVacation,
  useUpdateVacation,
  useListEmployees,
  useListCompanies,
  getListVacationsQueryKey,
  getListEmployeesQueryKey,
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
import { Calendar, Plus, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/format";
import { Link } from "wouter";

const vacSchema = z.object({
  employeeId: z.string().min(1, "Funcionário obrigatório"),
  startDate: z.string().min(1, "Data início obrigatória"),
  endDate: z.string().min(1, "Data fim obrigatória"),
  notes: z.string().optional(),
});
type VacForm = z.infer<typeof vacSchema>;

const statusLabel: Record<string, string> = {
  scheduled: "Agendada",
  approved: "Aprovada",
  completed: "Concluída",
  cancelled: "Cancelada",
};
const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "secondary",
  approved: "default",
  completed: "outline",
  cancelled: "destructive",
};

export default function AccountantVacations() {
  const params = useParams<{ id: string }>();
  const companyId = Number(params.id);
  const { data, isLoading } = useListVacations(companyId, {
    query: { enabled: !!companyId, queryKey: getListVacationsQueryKey(companyId) },
  });
  const { data: employees } = useListEmployees(companyId, {
    query: { enabled: !!companyId, queryKey: getListEmployeesQueryKey(companyId) },
  });
  const { data: companies } = useListCompanies();
  const company = (companies ?? []).find((c) => c.id === companyId);
  const createMutation = useCreateVacation();
  const updateMutation = useUpdateVacation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  const form = useForm<VacForm>({
    resolver: zodResolver(vacSchema),
    defaultValues: { employeeId: "", startDate: "", endDate: "", notes: "" },
  });

  const onSubmit = async (values: VacForm) => {
    try {
      await createMutation.mutateAsync({
        companyId,
        data: {
          employeeId: Number(values.employeeId),
          startDate: values.startDate,
          endDate: values.endDate,
          notes: values.notes || undefined,
          status: "scheduled",
        },
      });
      queryClient.invalidateQueries({ queryKey: getListVacationsQueryKey(companyId) });
      toast({ title: "Férias agendadas!" });
      setOpen(false);
      form.reset();
    } catch {
      toast({ title: "Erro ao agendar férias.", variant: "destructive" });
    }
  };

  const updateStatus = async (vacationId: number, status: "approved" | "cancelled" | "completed") => {
    try {
      await updateMutation.mutateAsync({ companyId, vacationId, data: { status } });
      queryClient.invalidateQueries({ queryKey: getListVacationsQueryKey(companyId) });
      const labels: Record<string, string> = { approved: "aprovadas", cancelled: "canceladas", completed: "concluídas" };
      toast({ title: `Férias ${labels[status] ?? status}.` });
    } catch {
      toast({ title: "Erro ao atualizar status.", variant: "destructive" });
    }
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5" data-testid="accountant-vacations">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/accountant/companies">
              <span className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-1.5 cursor-pointer w-fit">
                <ArrowLeft size={14} /> Empresas
              </span>
            </Link>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Calendar size={24} className="text-primary" /> Férias
            </h1>
            <p className="text-sm text-muted-foreground">
              {company ? company.name : `Empresa #${companyId}`}
            </p>
          </div>
          <Button onClick={() => setOpen(true)} data-testid="button-new-vacation">
            <Plus size={16} className="mr-2" /> Agendar Férias
          </Button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Agenda de Férias</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-14" />)}</div>
            ) : (data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">Nenhuma férias agendada.</p>
            ) : (
              <div className="divide-y divide-border">
                {(data ?? []).map((vac) => (
                  <div key={vac.id} className="py-3 flex items-center justify-between" data-testid={`row-vacation-${vac.id}`}>
                    <div>
                      <p className="text-sm font-medium text-foreground">{vac.employeeName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{formatDate(vac.startDate)} → {formatDate(vac.endDate)}</p>
                      {vac.notes && <p className="text-xs text-muted-foreground italic">{vac.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusVariant[vac.status] ?? "secondary"} className="text-xs">
                        {statusLabel[vac.status] ?? vac.status}
                      </Badge>
                      {vac.status === "scheduled" && (
                        <>
                          <Button size="sm" onClick={() => updateStatus(vac.id, "approved")} disabled={updateMutation.isPending} data-testid={`button-approve-${vac.id}`}>
                            Aprovar
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => updateStatus(vac.id, "cancelled")} disabled={updateMutation.isPending} data-testid={`button-cancel-${vac.id}`}>
                            Cancelar
                          </Button>
                        </>
                      )}
                      {vac.status === "approved" && (
                        <Button size="sm" variant="outline" onClick={() => updateStatus(vac.id, "completed")} disabled={updateMutation.isPending}>
                          Concluir
                        </Button>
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
              <DialogTitle>Agendar Férias</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="employeeId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Funcionário</FormLabel>
                    <FormControl>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger data-testid="select-vacation-employee">
                          <SelectValue placeholder="Selecione o funcionário" />
                        </SelectTrigger>
                        <SelectContent>
                          {(employees ?? []).filter(e => e.status === "active").map(e => (
                            <SelectItem key={e.id} value={String(e.id)}>{e.name} — {e.position}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="startDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Início</FormLabel>
                      <FormControl><Input {...field} type="date" data-testid="input-vacation-start" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="endDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Fim</FormLabel>
                      <FormControl><Input {...field} type="date" data-testid="input-vacation-end" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações (opcional)</FormLabel>
                    <FormControl><Input {...field} placeholder="Ex: Solicitação do funcionário" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-vacation">
                    {createMutation.isPending ? "Salvando..." : "Agendar"}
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
