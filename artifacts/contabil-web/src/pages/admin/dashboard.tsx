import { useQuery } from "@tanstack/react-query";
import { useGetAccountantDashboard } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, Users, FileText, Shield, AlertTriangle, CheckCircle2, TrendingUp, Activity } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Link } from "wouter";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
function tok() { return localStorage.getItem("token") ?? ""; }
async function apiGet(p: string) {
  const r = await fetch(`${BASE}${p}`, { headers: { Authorization: `Bearer ${tok()}` } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const ACTION_LABELS: Record<string, string> = {
  login: "Login", register: "Cadastro", hire: "Admissão", fire: "Demissão",
  emit: "Emissão NF", cancel: "Cancelamento NF", update: "Atualização",
  create: "Criação", delete: "Exclusão", schedule: "Agendamento",
  approve: "Aprovação", complete: "Conclusão", generate_invite: "Convite",
  activate: "Ativação", deactivate: "Desativação",
};

const ACTION_COLORS: Record<string, string> = {
  login: "bg-accent text-accent-foreground",
  hire: "bg-green-100 text-green-700",
  fire: "bg-red-100 text-red-700",
  emit: "bg-emerald-100 text-emerald-700",
  cancel: "bg-orange-100 text-orange-700",
  delete: "bg-red-100 text-red-700",
  create: "bg-green-100 text-green-700",
  update: "bg-yellow-100 text-yellow-700",
  approve: "bg-green-100 text-green-700",
  generate_invite: "bg-violet-100 text-violet-700",
  deactivate: "bg-gray-100 text-gray-700",
};

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

type AuditLog = {
  id: number; action: string; username: string; role: string;
  entityName?: string; entity: string; createdAt: string;
};

// Mapa de accountantId → nome (derivado dos dados)
const ACCOUNTANT_NAMES: Record<number, string> = {};

export default function AdminDashboard() {
  const { data, isLoading } = useGetAccountantDashboard();

  const { data: auditLogs = [] } = useQuery<AuditLog[]>({
    queryKey: ["audit-logs-admin"],
    queryFn: () => apiGet("/api/audit-logs?limit=10"),
    refetchInterval: 30_000,
  });

  const { data: obligations = [] } = useQuery<{ id: number; status: string }[]>({
    queryKey: ["obligations-admin"],
    queryFn: () => apiGet("/api/obligations"),
  });

  const { data: fees = [] } = useQuery<{ id: number; status: string; amount: number }[]>({
    queryKey: ["fees-admin"],
    queryFn: () => apiGet("/api/fees"),
  });

  const lateObligations = obligations.filter(o => o.status === "late").length;
  const pendingObligations = obligations.filter(o => o.status === "pending").length;
  const feesOverdue = fees.filter(f => f.status === "overdue").reduce((s, f) => s + Number(f.amount), 0);
  const feesReceived = fees.filter(f => f.status === "paid").reduce((s, f) => s + Number(f.amount), 0);

  // Derived: companies by status
  const activeCompanies = (data?.companies ?? []).filter(c => c.status === "active");
  const inactiveCompanies = (data?.companies ?? []).filter(c => c.status !== "active");

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-8 w-72" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Activity size={20} className="text-primary" />
            Painel do Gestor
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Visão geral da plataforma — todas as empresas, contadores e clientes.
          </p>
        </div>

        {/* KPI principal */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link href="/accountant/companies">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Building2 size={13} /> Empresas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalCompanies ?? 0}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="text-green-600 font-medium">{activeCompanies.length} ativas</span>
                  {inactiveCompanies.length > 0 && `, ${inactiveCompanies.length} inativa${inactiveCompanies.length !== 1 ? "s" : ""}`}
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/accountant/companies">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Users size={13} /> Funcionários
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalEmployeesManaged ?? 0}</p>
                <p className="text-xs text-muted-foreground">em toda a carteira</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/accountant/documents">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <FileText size={13} /> NFs este mês
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-foreground">{data?.totalInvoicesThisMonth ?? 0}</p>
                <p className="text-xs text-muted-foreground">notas emitidas</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/accountant/obligations">
            <Card className={`cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm border-l-4 ${lateObligations > 0 ? "border-l-red-500" : "border-l-green-500"}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <AlertTriangle size={13} /> Obrigações
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className={`text-3xl font-bold ${lateObligations > 0 ? "text-red-600" : "text-foreground"}`}>
                  {pendingObligations}
                </p>
                <p className="text-xs text-muted-foreground">
                  {lateObligations > 0 ? `${lateObligations} atrasada(s)!` : "pendentes no sistema"}
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Honorários + alertas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link href="/accountant/fees">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm border-l-4 border-l-emerald-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Honorários Recebidos</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-emerald-600">{formatCurrency(feesReceived)}</p>
                <p className="text-xs text-muted-foreground">total no histórico</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/accountant/fees">
            <Card className={`cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm border-l-4 ${feesOverdue > 0 ? "border-l-red-500" : "border-l-gray-200"}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Honorários em Atraso</CardTitle>
              </CardHeader>
              <CardContent>
                <p className={`text-2xl font-bold ${feesOverdue > 0 ? "text-red-600" : "text-foreground"}`}>
                  {formatCurrency(feesOverdue)}
                </p>
                <p className="text-xs text-muted-foreground">a receber em atraso</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/audit">
            <Card className="cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Shield size={13} /> Auditoria
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-foreground">{auditLogs.length > 0 ? "Ativo" : "—"}</p>
                <span className="text-xs text-primary hover:underline">Ver logs completos →</span>
              </CardContent>
            </Card>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Carteira de empresas */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Building2 size={15} /> Carteira de Empresas
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(data?.companies ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma empresa cadastrada.</p>
              ) : (
                <div className="divide-y divide-border">
                  {(data?.companies ?? []).map((s) => (
                    <Link key={s.id} href={`/accountant/companies/${s.id}/financials`}>
                      <div className="py-3 px-2 -mx-2 rounded-lg flex items-center justify-between hover:bg-muted/50 transition-colors cursor-pointer">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-foreground">{s.name}</p>
                            <Badge variant={s.status === "active" ? "default" : "secondary"} className="text-xs">
                              {s.status === "active" ? "Ativa" : "Inativa"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                            <Users size={11} /> {s.employeeCount} funcionário{s.employeeCount !== 1 ? "s" : ""}
                            {s.sector ? ` · ${s.sector}` : ""}
                          </p>
                        </div>
                        {s.lastMonthProfit != null && (
                          <span className={`text-sm font-semibold ${Number(s.lastMonthProfit) >= 0 ? "text-green-600" : "text-red-600"}`}>
                            {formatCurrency(Number(s.lastMonthProfit))}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Últimas atividades do sistema */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Shield size={15} /> Atividades Recentes
                </CardTitle>
                <Link href="/admin/audit">
                  <span className="text-xs text-primary hover:underline cursor-pointer">Ver auditoria completa →</span>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-muted-foreground gap-2">
                  <CheckCircle2 size={28} className="opacity-30" />
                  <p className="text-sm">Nenhuma atividade registrada.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {auditLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="flex items-center gap-2.5">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium shrink-0 ${ACTION_COLORS[log.action] ?? "bg-gray-100 text-gray-700"}`}>
                        {ACTION_LABELS[log.action] ?? log.action}
                      </span>
                      <span className="text-xs text-foreground truncate flex-1">
                        <span className="font-medium">{log.username}</span>
                        <span className="text-muted-foreground ml-1 text-[10px]">
                          ({log.role === "accountant" ? "contador" : log.role === "client" ? "cliente" : "gestor"})
                        </span>
                        {log.entityName ? <span className="text-muted-foreground"> · {log.entityName}</span> : ""}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0 font-mono">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
