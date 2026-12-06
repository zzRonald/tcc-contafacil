import DocumentPortal from "@/pages/documents/DocumentPortal";
import { Redirect } from "wouter";
import { useAuth } from "@/context/AuthContext";

export default function AccountantDocuments() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user?.role === "client") return <Redirect to="/client/dashboard" />;
  if (!user) return <Redirect to="/login" />;
  return <DocumentPortal role="accountant" />;
}
