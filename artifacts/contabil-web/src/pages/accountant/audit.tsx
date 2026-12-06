import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Shield, Download, RefreshCw, Filter } from "lucide-react";
import { exportToCsv } from "@/lib/exportCsv";
import { exportPdf } from "@/lib/exportPdf";
import { useToast } from "@/hooks/use-toast";

interface AuditLog {
  id: number;
  userId: number;
  username: string;
  role: string;
  action: string;
  entity: string;
  entityId: number | null;
  entityName: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  login: "Login", register: "Cadastro", hire: "Admissão", fire: "Demissão",
  emit: "Emissão NF", cancel: "Cancelamento NF", update: "Atualização",
  create: "Criação", delete: "Exclusão", schedule: "Agendamento",
  approve: "Aprovação", complete: "Conclusão", generate_invite: "Convite gerado",
  activate: "Ativação", deactivate: "Desativação",
};

const ENTITY_LABELS: Record<string, string> = {
  user: "Usuário", company: "Empresa", employee: "Funcionário",
  invoice: "Nota Fiscal", financial: "Financeiro", vacation: "Férias",
  invite: "Convite",
};

const ACTION_COLORS: Record<string, string> = {
  login: "bg-accent text-accent-foreground",
  register: "bg-purple-100 text-purple-800",
  hire: "bg-green-100 text-green-800",
  fire: "bg-red-100 text-red-800",
  emit: "bg-emerald-100 text-emerald-800",
  cancel: "bg-orange-100 text-orange-800",
  delete: "bg-red-100 text-red-800",
  create: "bg-green-100 text-green-800",
  update: "bg-yellow-100 text-yellow-800",
  schedule: "bg-secondary text-secondary-foreground",
  approve: "bg-green-100 text-green-800",
  complete: "bg-teal-100 text-teal-800",
  generate_invite: "bg-violet-100 text-violet-800",
  activate: "bg-green-100 text-green-800",
  deactivate: "bg-gray-100 text-gray-800",
};

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).format(new Date(iso));
}

async function fetchAuditLogs(params: Record<string, string>): Promise<AuditLog[]> {
  const token = localStorage.getItem("token");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) { if (v) qs.set(k, v); }
  const res = await fetch(`/api/audit-logs?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Erro ao buscar logs");
  return res.json();
}

export default function AuditPage() {
  const { toast } = useToast();
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const params = { entity, action, fromDate, toDate, limit: "100" };

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["audit-logs", params],
    queryFn: () => fetchAuditLogs(params),
  });

  const handleExport = () => {
    if (!data?.length) return;
    exportToCsv(`auditoria_${new Date().toISOString().slice(0, 10)}.csv`, data.map((r) => ({
      ...r,
      createdAt: formatDateTime(r.createdAt),
      actionLabel: ACTION_LABELS[r.action] ?? r.action,
      entityLabel: ENTITY_LABELS[r.entity] ?? r.entity,
    })), [
      { key: "createdAt", label: "Data/Hora" },
      { key: "username", label: "Usuário" },
      { key: "role", label: "Perfil" },
      { key: "actionLabel", label: "Ação" },
      { key: "entityLabel", label: "Entidade" },
      { key: "entityName", label: "Descrição" },
      { key: "ipAddress", label: "IP" },
    ]);
  };

  const handleExportPdf = () => {
    const opened = exportPdf({
      title: "Relatório de atividades",
      subtitle: "Registros de auditoria correspondentes aos filtros selecionados.",
      referenceDate: new Intl.DateTimeFormat("pt-BR").format(new Date()),
      columns: ["Data e hora", "Usuário", "Perfil", "Ação", "Entidade", "Descrição"],
      rows: (data ?? []).map((log) => [
        formatDateTime(log.createdAt),
        log.username,
        log.role === "accountant" ? "Contador" : log.role === "client" ? "Cliente" : "Administrador",
        ACTION_LABELS[log.action] ?? log.action,
        ENTITY_LABELS[log.entity] ?? log.entity,
        log.entityName ?? "—",
      ]),
    });
    if (!opened) toast({ title: "Não foi possível abrir a impressão", description: "Permita janelas pop-up para salvar o relatório em PDF.", variant: "destructive" });
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Shield size={20} /> Auditoria
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Histórico completo de ações realizadas no sistema.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
              Atualizar
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={!data?.length}>
              <Download size={14} />
              Exportar CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!data?.length} data-testid="button-export-activities-pdf">
              <Download size={14} /> Exportar PDF
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Filter size={14} /> Filtros
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Select
                value={entity || "_all"}
                onValueChange={(v) => setEntity(v === "_all" ? "" : v)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Entidade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">Todas entidades</SelectItem>
                  {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={action || "_all"}
                onValueChange={(v) => setAction(v === "_all" ? "" : v)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Ação" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">Todas ações</SelectItem>
                  {Object.entries(ACTION_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                type="date"
                className="h-8 text-xs"
                placeholder="De"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <Input
                type="date"
                className="h-8 text-xs"
                placeholder="Até"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            {(entity || action || fromDate || toDate) && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 h-7 text-xs"
                onClick={() => { setEntity(""); setAction(""); setFromDate(""); setToDate(""); }}
              >
                Limpar filtros
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-4 space-y-2">
                {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : !data?.length ? (
              <div className="py-16 flex flex-col items-center text-muted-foreground gap-2">
                <Shield size={32} className="opacity-30" />
                <p className="text-sm">Nenhum log encontrado.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground whitespace-nowrap">Data / Hora</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Usuário</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Ação</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Entidade</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Descrição</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((log) => (
                      <tr key={log.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap font-mono">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium text-xs">{log.username}</span>
                          <span className="text-xs text-muted-foreground ml-1.5 capitalize">
                            ({log.role === "accountant" ? "contador" : log.role === "client" ? "cliente" : "admin"})
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_COLORS[log.action] ?? "bg-gray-100 text-gray-800"}`}>
                            {ACTION_LABELS[log.action] ?? log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">
                          {ENTITY_LABELS[log.entity] ?? log.entity}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-foreground max-w-[240px] truncate">
                          {log.entityName ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground font-mono">
                          {log.ipAddress ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-4 py-2.5 border-t bg-muted/20 text-xs text-muted-foreground">
                  {data.length} registro{data.length !== 1 ? "s" : ""} encontrado{data.length !== 1 ? "s" : ""}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
