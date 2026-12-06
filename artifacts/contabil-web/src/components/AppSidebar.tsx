import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Building2,
  FileText,
  FolderOpen,
  TrendingUp,
  User,
  LogOut,
  Calculator,
  Mail,
  Shield,
  CalendarClock,
  Banknote,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DEMO_REFERENCE_DATE, getDemoReferenceDate } from "@/lib/demoReference";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

async function fetchJson<T>(path: string, token: string | null): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badgeCount?: number;
}

const clientNav: NavItem[] = [
  { label: "Dashboard", href: "/client/dashboard", icon: <LayoutDashboard size={18} /> },
  { label: "Funcionários", href: "/client/employees", icon: <Users size={18} /> },
  { label: "Notas Fiscais", href: "/client/invoices", icon: <FileText size={18} /> },
  { label: "Documentos", href: "/client/documents", icon: <FolderOpen size={18} /> },
  { label: "Financeiro", href: "/client/financials", icon: <TrendingUp size={18} /> },
  { label: "Perfil", href: "/client/profile", icon: <User size={18} /> },
];

const accountantNav: NavItem[] = [
  { label: "Dashboard", href: "/accountant/dashboard", icon: <LayoutDashboard size={18} /> },
  { label: "Empresas", href: "/accountant/companies", icon: <Building2 size={18} /> },
  { label: "Documentos", href: "/accountant/documents", icon: <FolderOpen size={18} /> },
  { label: "Agenda Fiscal", href: "/accountant/obligations", icon: <CalendarClock size={18} /> },
  { label: "Honorários", href: "/accountant/fees", icon: <Banknote size={18} /> },
  { label: "Convites", href: "/accountant/invites", icon: <Mail size={18} /> },
  { label: "Calc. IR", href: "/accountant/ir", icon: <Calculator size={18} /> },
  { label: "Perfil", href: "/accountant/profile", icon: <User size={18} /> },
];

const adminNav: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: <LayoutDashboard size={18} /> },
  { label: "Empresas", href: "/accountant/companies", icon: <Building2 size={18} /> },
  { label: "Documentos", href: "/accountant/documents", icon: <FolderOpen size={18} /> },
  { label: "Agenda Fiscal", href: "/accountant/obligations", icon: <CalendarClock size={18} /> },
  { label: "Honorários", href: "/accountant/fees", icon: <Banknote size={18} /> },
  { label: "Auditoria", href: "/admin/audit", icon: <Shield size={18} /> },
  { label: "Perfil", href: "/accountant/profile", icon: <User size={18} /> },
];

export default function AppSidebar() {
  const { user, token, logout } = useAuth();
  const [location] = useLocation();

  const isStaff = user?.role === "admin" || user?.role === "accountant";
  const isClient = user?.role === "client";

  const { data: obligations = [] } = useQuery<Array<{ status: string; dueDate: string }>>({
    queryKey: ["sidebar-obligations", user?.id],
    queryFn: () => fetchJson("/api/obligations", token),
    enabled: Boolean(token && isStaff),
    staleTime: 60_000,
  });

  const { data: fees = [] } = useQuery<Array<{ status: string }>>({
    queryKey: ["sidebar-fees", user?.id],
    queryFn: () => fetchJson("/api/fees", token),
    enabled: Boolean(token && isStaff),
    staleTime: 60_000,
  });

  const { data: clientDocs = [] } = useQuery<Array<{ status: string }>>({
    queryKey: ["sidebar-client-docs", user?.companyId],
    queryFn: () => fetchJson(`/api/companies/${user?.companyId}/documents`, token),
    enabled: Boolean(token && isClient && user?.companyId),
    staleTime: 60_000,
  });

  const urgentOrLateObligations = obligations.filter((ob) => {
    if (ob.status === "submitted" || ob.status === "na") return false;
    if (ob.status === "late" || ob.dueDate.slice(0, 10) < DEMO_REFERENCE_DATE) return true;
    const diffDays =
      (new Date(`${ob.dueDate.slice(0, 10)}T12:00:00`).getTime() - getDemoReferenceDate().getTime()) /
      86_400_000;
    return diffDays >= 0 && diffDays <= 7;
  }).length;

  const overdueFeesCount = fees.filter((f) => f.status === "overdue").length;
  const clientNeedsChangesCount = clientDocs.filter((d) => d.status === "needs_changes").length;

  const baseNav =
    user?.role === "admin"
      ? adminNav
      : user?.role === "client"
      ? clientNav
      : accountantNav;

  const navItems: NavItem[] = baseNav.map((item) => {
    if (item.href === "/accountant/obligations" && urgentOrLateObligations > 0) {
      return { ...item, badgeCount: urgentOrLateObligations };
    }
    if (item.href === "/accountant/fees" && overdueFeesCount > 0) {
      return { ...item, badgeCount: overdueFeesCount };
    }
    if (item.href === "/client/documents" && clientNeedsChangesCount > 0) {
      return { ...item, badgeCount: clientNeedsChangesCount };
    }
    return item;
  });

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  const roleLabel =
    user?.role === "admin"
      ? "Gestor"
      : user?.role === "accountant"
      ? "Contador"
      : "Cliente";

  return (
    <aside className="cf-sidebar" data-testid="sidebar">
      <div className="cf-sidebar-brand" aria-label="ContaFácil">
        <span className="cf-sidebar-mark" aria-hidden="true">C</span>
        <span className="cf-sidebar-wordmark cf-sidebar-brand-name">Conta<span>Fácil</span></span>
      </div>

      <p className="cf-sidebar-caption">Workspace</p>
      <nav className="cf-sidebar-nav" aria-label="Navegação principal">
        {navItems.map((item) => {
          const active = location.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="cf-sidebar-link"
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              title={item.label}
              data-testid={`nav-${item.label.toLowerCase().replace(/\s|\./g, "-")}`}
            >
              {item.icon}
              <span className="cf-sidebar-link-label flex-1">{item.label}</span>
              {item.badgeCount ? (
                <span
                  className="ml-auto inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-amber-300/90 px-1.5 text-[10px] font-bold text-[#102d30]"
                  aria-label={`${item.badgeCount} pendência(s)`}
                >
                  {item.badgeCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="cf-sidebar-footer">
        <Link href={isClient ? "/client/profile" : "/accountant/profile"}>
          <div className="cf-sidebar-user cursor-pointer hover:opacity-90 transition-opacity">
            <div className="cf-sidebar-avatar" aria-hidden="true">
              {initials}
            </div>
            <div className="cf-sidebar-user-copy">
              <p className="cf-sidebar-user-name" data-testid="sidebar-username">{user?.name}</p>
              <p className="cf-sidebar-role">{roleLabel}</p>
            </div>
          </div>
        </Link>
        <button
          onClick={logout}
          aria-label="Sair"
          data-testid="button-logout"
          className="cf-sidebar-logout"
        >
          <LogOut size={16} />
          <span className="cf-sidebar-logout-label">Sair</span>
        </button>
      </div>
    </aside>
  );
}
