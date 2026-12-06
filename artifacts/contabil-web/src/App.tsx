import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";

// Cliente
import ClientDashboard from "@/pages/client/dashboard";
import ClientEmployees from "@/pages/client/employees";
import ClientInvoices from "@/pages/client/invoices";
import ClientFinancials from "@/pages/client/financials";
import ClientProfile from "@/pages/client/profile";
import ClientDocuments from "@/pages/client/documents";

// Contador
import AccountantDashboard from "@/pages/accountant/dashboard";
import AccountantCompanies from "@/pages/accountant/companies";
import AccountantFiscalIntegrations from "@/pages/accountant/fiscal-integrations";
import AccountantEmployees from "@/pages/accountant/employees";
import AccountantInvoices from "@/pages/accountant/invoices";
import AccountantFinancials from "@/pages/accountant/financials";
import AccountantVacations from "@/pages/accountant/vacations";
import AccountantProfile from "@/pages/accountant/profile";
import AccountantIR from "@/pages/accountant/ir";
import AccountantInvites from "@/pages/accountant/invites";
import AccountantObligations from "@/pages/accountant/obligations";
import AccountantFees from "@/pages/accountant/fees";
import AccountantDocuments from "@/pages/accountant/documents";

// Gestor (Admin)
import AdminDashboard from "@/pages/admin/dashboard";
import AdminAudit from "@/pages/admin/audit";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect to="/login" />;
  if (user.role === "client") return <Redirect to="/client/dashboard" />;
  if (user.role === "admin") return <Redirect to="/admin/dashboard" />;
  return <Redirect to="/accountant/dashboard" />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={RootRedirect} />
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />

      {/* ── Cliente ── */}
      <Route path="/client/dashboard" component={ClientDashboard} />
      <Route path="/client/employees" component={ClientEmployees} />
      <Route path="/client/invoices" component={ClientInvoices} />
      <Route path="/client/financials" component={ClientFinancials} />
      <Route path="/client/profile" component={ClientProfile} />
      <Route path="/client/documents" component={ClientDocuments} />

      {/* ── Contador ── */}
      <Route path="/accountant/dashboard" component={AccountantDashboard} />
      <Route path="/accountant/companies" component={AccountantCompanies} />
      <Route path="/accountant/companies/:id/fiscal" component={AccountantFiscalIntegrations} />
      <Route path="/accountant/companies/:id/employees" component={AccountantEmployees} />
      <Route path="/accountant/companies/:id/invoices" component={AccountantInvoices} />
      <Route path="/accountant/companies/:id/financials" component={AccountantFinancials} />
      <Route path="/accountant/companies/:id/vacations" component={AccountantVacations} />
      <Route path="/accountant/profile" component={AccountantProfile} />
      <Route path="/accountant/ir" component={AccountantIR} />
      <Route path="/accountant/invites" component={AccountantInvites} />
      <Route path="/accountant/obligations" component={AccountantObligations} />
      <Route path="/accountant/fees" component={AccountantFees} />
      <Route path="/accountant/documents" component={AccountantDocuments} />

      {/* ── Gestor (Admin) ── */}
      <Route path="/admin/dashboard" component={AdminDashboard} />
      <Route path="/admin/audit" component={AdminAudit} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
