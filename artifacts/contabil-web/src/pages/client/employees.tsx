import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, UserCheck, UserX, Plane, HeartPulse } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { formatCurrency } from "@/lib/format";

interface Employee {
  id: number;
  name: string;
  position: string;
  department: string;
  salary: string;
  startDate: string;
  endDate?: string | null;
  status: "active" | "fired" | "vacation" | "leave";
  cpf: string;
  email?: string | null;
}

const STATUS_CONFIG: Record<string, { label: string; badge: "default" | "secondary" | "destructive"; icon: React.ReactNode }> = {
  active:   { label: "Ativo",    badge: "default",     icon: <UserCheck size={12} /> },
  fired:    { label: "Demitido", badge: "destructive",  icon: <UserX size={12} /> },
  vacation: { label: "Férias",   badge: "secondary",    icon: <Plane size={12} /> },
  leave:    { label: "Licença",  badge: "secondary",    icon: <HeartPulse size={12} /> },
};

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export default function ClientEmployees() {
  const { user } = useAuth();
  const companyId = user?.companyId;

  const { data: employees = [], isLoading } = useQuery<Employee[]>({
    queryKey: ["client-employees", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const token = localStorage.getItem("token");
      const res = await fetch(`${BASE}/api/companies/${companyId}/employees`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Erro ao buscar funcionários");
      return res.json();
    },
    enabled: !!companyId,
  });

  const activeCount = employees.filter(e => e.status === "active").length;
  const vacationCount = employees.filter(e => e.status === "vacation").length;
  const leaveCount = employees.filter(e => e.status === "leave").length;
  const firedCount = employees.filter(e => e.status === "fired").length;

  // Group by department
  const byDept = employees.reduce<Record<string, Employee[]>>((acc, emp) => {
    const dept = emp.department || "Sem departamento";
    if (!acc[dept]) acc[dept] = [];
    acc[dept].push(emp);
    return acc;
  }, {});

  if (isLoading) {
    return (
      <AppLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-8 w-56" />
          <div className="grid grid-cols-4 gap-3">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-20" />)}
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
            <Users size={20} /> Equipe
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Funcionários da sua empresa — visão geral da equipe.
          </p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card>
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <UserCheck size={12} className="text-green-500" /> Ativos
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <p className="text-2xl font-bold text-green-600">{activeCount}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Plane size={12} className="text-primary" /> Em Férias
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <p className="text-2xl font-bold text-primary">{vacationCount}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <HeartPulse size={12} className="text-orange-500" /> Em Licença
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <p className="text-2xl font-bold text-orange-600">{leaveCount}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Users size={12} className="text-muted-foreground" /> Total
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <p className="text-2xl font-bold text-foreground">{employees.length}</p>
            </CardContent>
          </Card>
        </div>

        {/* Por departamento */}
        {Object.entries(byDept).length === 0 ? (
          <Card>
            <CardContent className="py-16 flex flex-col items-center text-muted-foreground gap-2">
              <Users size={32} className="opacity-30" />
              <p className="text-sm">Nenhum funcionário cadastrado.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {Object.entries(byDept)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dept, emps]) => (
                <Card key={dept}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold text-foreground">
                      {dept}
                      <span className="ml-2 text-xs text-muted-foreground font-normal">
                        ({emps.length} funcionário{emps.length !== 1 ? "s" : ""})
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="divide-y divide-border">
                      {emps.map((emp) => {
                        const cfg = STATUS_CONFIG[emp.status] ?? STATUS_CONFIG.active;
                        return (
                          <div key={emp.id} className="px-6 py-3 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-semibold flex-shrink-0">
                                {emp.name.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase()}
                              </div>
                              <div>
                                <p className="text-sm font-medium text-foreground">{emp.name}</p>
                                <p className="text-xs text-muted-foreground">{emp.position}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              <div className="text-right hidden sm:block">
                                <p className="text-sm font-semibold text-foreground">
                                  {formatCurrency(Number(emp.salary))}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  desde {formatDate(emp.startDate)}
                                </p>
                              </div>
                              <Badge variant={cfg.badge} className="text-xs flex items-center gap-1">
                                {cfg.icon}
                                {cfg.label}
                              </Badge>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
