import DocumentPortal from "@/pages/documents/DocumentPortal";
import { Redirect } from "wouter";
import { useAuth } from "@/context/AuthContext";

export default function ClientDocuments() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect to="/login" />;
  if (user?.role !== "client") {
    return <Redirect to={user?.role === "admin" ? "/admin/dashboard" : "/accountant/dashboard"} />;
  }
  return <DocumentPortal role="client" />;
}
