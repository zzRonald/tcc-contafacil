import { useState, useEffect } from "react";
import { useSearch } from "wouter";
import { useListCompanies } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Mail, Copy, Plus, CheckCircle, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/format";

interface Invite {
  id: number;
  code: string;
  companyId: number;
  companyName: string | null;
  used: boolean;
  createdAt: string;
  expiresAt: string | null;
  usedBy: number | null;
}

export default function AccountantInvites() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const preselectedCompany = params.get("companyId") ?? "";

  const { data: companies } = useListCompanies();
  const { toast } = useToast();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState(preselectedCompany);

  const token = localStorage.getItem("token") ?? "";

  const fetchInvites = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/invites", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setInvites(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchInvites(); }, []);

  const createInvite = async () => {
    if (!selectedCompany) {
      toast({ title: "Selecione uma empresa para gerar o convite.", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ companyId: Number(selectedCompany) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao criar convite");
      toast({ title: `Convite criado: ${data.code}` });
      fetchInvites();
    } catch (err) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Erro ao criar convite.", variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({ title: `Código copiado: ${code}` });
  };

  const copyLink = (code: string) => {
    const url = `${window.location.origin}/register?code=${code}`;
    navigator.clipboard.writeText(url);
    toast({ title: "Link de cadastro copiado!" });
  };

  const deleteInvite = async (id: number) => {
    try {
      await fetch(`/api/invites/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchInvites();
      toast({ title: "Convite removido." });
    } catch {
      toast({ title: "Erro ao remover convite.", variant: "destructive" });
    }
  };

  return (
    <AppLayout>
      <div className="p-6 space-y-6" data-testid="accountant-invites">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Mail size={20} /> Convites de Acesso
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Gere um código de convite para que o cliente possa criar uma conta vinculada à empresa.
          </p>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Gerar Novo Convite</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-4">
              <div className="flex-1 space-y-1.5">
                <Label>Empresa</Label>
                <Select value={selectedCompany} onValueChange={setSelectedCompany}>
                  <SelectTrigger data-testid="select-invite-company">
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {(companies ?? []).filter(c => c.status === "active").map(c => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                        {!c.clientUserId ? " (sem cliente)" : " (já tem cliente)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={createInvite} disabled={creating} data-testid="button-create-invite">
                <Plus size={16} className="mr-2" />
                {creating ? "Gerando..." : "Gerar Convite"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              O código gerado permite que um cliente crie uma conta e seja automaticamente vinculado à empresa selecionada.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Convites Gerados</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-16" />)}</div>
            ) : invites.length === 0 ? (
              <div className="py-8 text-center">
                <Mail size={32} className="text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Nenhum convite gerado ainda.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {invites.map((inv) => (
                  <div key={inv.id} className="py-4 flex items-center justify-between" data-testid={`row-invite-${inv.id}`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-lg font-bold tracking-widest text-foreground">{inv.code}</span>
                        {inv.used ? (
                          <Badge variant="secondary" className="text-xs text-green-600">
                            <CheckCircle size={10} className="mr-1" /> Utilizado
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs text-amber-600 border-amber-300">
                            <Clock size={10} className="mr-1" /> Disponível
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Empresa: {inv.companyName ?? `#${inv.companyId}`} · Gerado em {formatDate(inv.createdAt)}
                        {inv.expiresAt ? ` · Expira em ${formatDate(inv.expiresAt)}` : " · Sem expiração"}
                      </p>
                    </div>
                    {!inv.used && (
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => copyCode(inv.code)}>
                          <Copy size={13} className="mr-1" /> Código
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => copyLink(inv.code)}>
                          <Copy size={13} className="mr-1" /> Link
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteInvite(inv.id)} className="text-destructive hover:text-destructive">
                          Remover
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Como funciona o convite?</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                <span>Gere um convite para a empresa desejada. Um código de 6 letras será criado.</span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                <span>Envie o <strong>código</strong> ou o <strong>link de cadastro</strong> para o cliente (por e-mail, WhatsApp, etc.).</span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                <span>O cliente acessa o link, cria uma conta usando o código e é automaticamente vinculado à empresa.</span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">4</span>
                <span>A partir de então, o cliente pode ver o dashboard com todas as informações da empresa lançadas por você.</span>
              </li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
