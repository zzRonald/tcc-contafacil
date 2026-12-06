import { Redirect } from "wouter";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import AppSidebar from "./AppSidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <LoaderCircle size={18} className="animate-spin text-primary" />
          <span>Carregando workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Redirect to="/login" />;
  }

  return (
    <div className="cf-app-shell">
      <AppSidebar />
      <main className="cf-app-main">{children}</main>
    </div>
  );
}
