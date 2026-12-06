import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useLocation, Link } from "wouter";
import {
  useCreateUser,
  useDeleteUser,
  useListUsers,
  useListCompanies,
  useGetClientDashboard,
  getListUsersQueryKey,
} from "@workspace/api-client-react";
import type { User } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  User as UserIcon,
  LogOut,
  UserPlus,
  ShieldCheck,
  KeyRound,
  Save,
  Building2,
  FolderOpen,
  FileText,
  TrendingUp,
  Users,
  CalendarClock,
  Banknote,
  Mail,
  Calculator,
  Trash2,
  ArrowRight,
  Calendar,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/format";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres"),
  email: z.string().trim().email("Informe um e-mail válido").optional().or(z.literal("")),
});
type ProfileForm = z.infer<typeof profileSchema>;

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Informe sua senha atual"),
  newPassword: z.string().min(3, "Nova senha deve ter ao menos 3 caracteres"),
  confirmPassword: z.string().min(1, "Confirme a nova senha"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "As senhas não coincidem",
});
type PasswordForm = z.infer<typeof passwordSchema>;

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório"),
  username: z.string().trim().min(2, "Usuário obrigatório"),
  password: z.string().min(3, "Senha mínima de 3 caracteres"),
  role: z.enum(["admin", "accountant", "client"]),
  email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")),
});
type CreateUserForm = z.infer<typeof createUserSchema>;

const ROLE_LABEL: Record<string, string> = {
  admin: "Gestor",
  accountant: "Contador",
  client: "Cliente",
};

const ROLE_BADGE_CLASS: Record<string, string> = {
  admin: "bg-primary/15 text-primary border-primary/25",
  accountant: "bg-emerald-100 text-emerald-800 border-emerald-200",
  client: "bg-amber-100 text-amber-800 border-amber-200",
};

export default function ProfileView() {
  const { user, token, logout, updateUser } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const isAccountant = user?.role === "accountant";
  const isClient = user?.role === "client";

  const { data: usersList = [], isLoading: loadingUsers } = useListUsers({
    query: {
      enabled: isAdmin,
      queryKey: getListUsersQueryKey(),
    },
  });

  const { data: companies = [] } = useListCompanies({
    query: {
      enabled: isAccountant || isAdmin,
      queryKey: ["/api/companies"],
    },
  });

  const { data: clientDashboard } = useGetClientDashboard({
    query: {
      enabled: isClient,
      queryKey: ["/api/dashboard/client"],
    },
  });

  const createUser = useCreateUser();
  const deleteUser = useDeleteUser();

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
    },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newUserForm = useForm<CreateUserForm>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      name: "",
      username: "",
      password: "",
      role: "client",
      email: "",
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        name: user.name ?? "",
        email: user.email ?? "",
      });
    }
  }, [user, profileForm]);

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  const onSaveProfile = async (values: ProfileForm) => {
    setSavingProfile(true);
    try {
      const res = await fetch(`${BASE}/api/auth/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token ?? localStorage.getItem("token") ?? ""}`,
        },
        body: JSON.stringify({
          name: values.name,
          email: values.email ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar o perfil.");
      updateUser(data as User);
      toast({ title: "Perfil atualizado", description: "Suas informações foram salvas com sucesso." });
    } catch (err) {
      toast({
        title: "Erro ao atualizar",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const onSavePassword = async (values: PasswordForm) => {
    setSavingPassword(true);
    try {
      const res = await fetch(`${BASE}/api/auth/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token ?? localStorage.getItem("token") ?? ""}`,
        },
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível alterar a senha.");
      passwordForm.reset();
      toast({ title: "Senha alterada", description: "Use sua nova senha nos próximos acessos." });
    } catch (err) {
      toast({
        title: "Erro ao alterar senha",
        description: err instanceof Error ? err.message : "Confira sua senha atual e tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const onCreateUser = async (values: CreateUserForm) => {
    try {
      await createUser.mutateAsync({
        data: {
          name: values.name,
          username: values.username,
          password: values.password,
          role: values.role,
          email: values.email || null,
        },
      });
      await queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: "Usuário criado com sucesso!" });
      setCreateUserOpen(false);
      newUserForm.reset();
    } catch (err) {
      toast({
        title: "Erro ao criar usuário",
        description: err instanceof Error ? err.message : "Verifique se o usuário já existe.",
        variant: "destructive",
      });
    }
  };

  const onDeleteUser = async (target: User) => {
    if (target.id === user?.id) return;
    try {
      await deleteUser.mutateAsync({ id: target.id });
      await queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      toast({ title: `Usuário ${target.name} removido.` });
    } catch {
      toast({ title: "Não foi possível remover o usuário.", variant: "destructive" });
    }
  };

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  const roleText = ROLE_LABEL[user?.role ?? ""] ?? "Usuário";

  return (
    <AppLayout>
      <div className="p-6 max-w-5xl mx-auto space-y-6" data-testid="profile-page">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <UserIcon size={22} className="text-primary" /> Meu Perfil
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Gerencie suas informações pessoais, segurança da conta e atalhos do workspace.
            </p>
          </div>
          <Button
            variant="outline"
            className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            onClick={handleLogout}
            data-testid="button-logout-profile"
          >
            <LogOut size={15} className="mr-2" /> Sair da conta
          </Button>
        </div>

        {/* Identity Summary Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="w-16 h-16 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center font-bold text-xl shrink-0 shadow-sm">
                {initials}
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-bold text-foreground truncate" data-testid="text-user-name">
                    {user?.name ?? "—"}
                  </h2>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${ROLE_BADGE_CLASS[user?.role ?? ""] ?? "bg-muted text-foreground"}`}>
                    {roleText}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
                  <span data-testid="text-username">@{user?.username ?? "—"}</span>
                  {user?.email && (
                    <span className="flex items-center gap-1.5">
                      <Mail size={13} /> {user.email}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <Calendar size={13} /> Membro desde {formatDate(user?.createdAt)}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Editable Forms: Personal Info + Security */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck size={17} className="text-primary" /> Dados Pessoais
              </CardTitle>
              <CardDescription>Atualize seu nome de exibição e e-mail de contato.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...profileForm}>
                <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
                  <FormField
                    control={profileForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome completo</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Seu nome completo" data-testid="input-profile-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={profileForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>E-mail</FormLabel>
                        <FormControl>
                          <Input {...field} type="email" placeholder="seu.email@empresa.com.br" data-testid="input-profile-email" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" disabled={savingProfile} className="w-full sm:w-auto" data-testid="button-save-profile">
                    <Save size={15} className="mr-2" />
                    {savingProfile ? "Salvando..." : "Salvar alterações"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <KeyRound size={17} className="text-primary" /> Segurança e Senha
              </CardTitle>
              <CardDescription>Altere sua senha de acesso ao sistema.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...passwordForm}>
                <form onSubmit={passwordForm.handleSubmit(onSavePassword)} className="space-y-4">
                  <FormField
                    control={passwordForm.control}
                    name="currentPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Senha atual</FormLabel>
                        <FormControl>
                          <Input {...field} type="password" placeholder="Digite sua senha atual" data-testid="input-current-password" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Nova senha</FormLabel>
                          <FormControl>
                            <Input {...field} type="password" placeholder="Nova senha" data-testid="input-new-password" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirmar senha</FormLabel>
                          <FormControl>
                            <Input {...field} type="password" placeholder="Repita a senha" data-testid="input-confirm-password" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <Button type="submit" variant="outline" disabled={savingPassword} className="w-full sm:w-auto" data-testid="button-save-password">
                    <KeyRound size={15} className="mr-2" />
                    {savingPassword ? "Alterando..." : "Atualizar senha"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>

        {/* Client-specific section */}
        {isClient && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Building2 size={17} className="text-primary" /> Empresa Vinculada
              </CardTitle>
              <CardDescription>Acesso rápido aos módulos da sua empresa.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {clientDashboard?.company && (
                <div className="p-4 rounded-lg border bg-muted/30 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-foreground">{clientDashboard.company.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      CNPJ: {clientDashboard.company.cnpj ?? "—"}
                      {clientDashboard.company.sector ? ` · ${clientDashboard.company.sector}` : ""}
                    </p>
                  </div>
                  <Badge variant={clientDashboard.company.status === "active" ? "default" : "secondary"}>
                    {clientDashboard.company.status === "active" ? "Ativa" : "Inativa"}
                  </Badge>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Documentos", href: "/client/documents", icon: FolderOpen },
                  { label: "Notas Fiscais", href: "/client/invoices", icon: FileText },
                  { label: "Financeiro", href: "/client/financials", icon: TrendingUp },
                  { label: "Funcionários", href: "/client/employees", icon: Users },
                ].map((item) => (
                  <Link key={item.href} href={item.href}>
                    <div className="p-3 rounded-lg border hover:border-primary/40 hover:bg-muted/40 transition-colors cursor-pointer flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <item.icon size={15} className="text-primary" /> {item.label}
                      </span>
                      <ArrowRight size={14} className="text-muted-foreground" />
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Accountant-specific section */}
        {isAccountant && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Building2 size={17} className="text-primary" /> Carteira e Atalhos do Contador
              </CardTitle>
              <CardDescription>
                {companies.length} {companies.length === 1 ? "empresa sob sua gestão" : "empresas sob sua gestão"}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {companies.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {companies.map((c) => (
                    <Link key={c.id} href={`/accountant/companies/${c.id}/financials`}>
                      <Badge variant="outline" className="py-1.5 px-3 cursor-pointer hover:bg-muted transition-colors">
                        <Building2 size={12} className="mr-1.5 text-primary" /> {c.name}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: "Empresas", href: "/accountant/companies", icon: Building2 },
                  { label: "Documentos", href: "/accountant/documents", icon: FolderOpen },
                  { label: "Agenda Fiscal", href: "/accountant/obligations", icon: CalendarClock },
                  { label: "Honorários", href: "/accountant/fees", icon: Banknote },
                  { label: "Convites", href: "/accountant/invites", icon: Mail },
                  { label: "Calculadora IR", href: "/accountant/ir", icon: Calculator },
                ].map((item) => (
                  <Link key={item.href} href={item.href}>
                    <div className="p-3 rounded-lg border hover:border-primary/40 hover:bg-muted/40 transition-colors cursor-pointer flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <item.icon size={15} className="text-primary" /> {item.label}
                      </span>
                      <ArrowRight size={14} className="text-muted-foreground" />
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Admin-specific User Management */}
        {isAdmin && (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Users size={17} className="text-primary" /> Usuários do Sistema
                  </CardTitle>
                  <CardDescription>
                    Gerencie os acessos de gestores, contadores e clientes da plataforma.
                  </CardDescription>
                </div>
                <Button size="sm" onClick={() => setCreateUserOpen(true)} data-testid="button-create-user">
                  <UserPlus size={15} className="mr-2" /> Novo Usuário
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loadingUsers ? (
                <p className="text-sm text-muted-foreground py-4">Carregando usuários...</p>
              ) : (
                <div className="divide-y divide-border">
                  {usersList.map((u) => (
                    <div key={u.id} className="py-3 flex items-center justify-between gap-3" data-testid={`row-user-${u.id}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                          {u.name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-foreground truncate">{u.name}</p>
                            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${ROLE_BADGE_CLASS[u.role] ?? "bg-muted"}`}>
                              {ROLE_LABEL[u.role] ?? u.role}
                            </span>
                            {u.id === user?.id && (
                              <Badge variant="secondary" className="text-[10px]">Você</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            @{u.username}{u.email ? ` · ${u.email}` : ""}
                          </p>
                        </div>
                      </div>
                      {u.id !== user?.id && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                          onClick={() => onDeleteUser(u)}
                          disabled={deleteUser.isPending}
                          aria-label={`Remover ${u.name}`}
                          data-testid={`button-delete-user-${u.id}`}
                        >
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Create User Dialog (Admin) */}
        <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Criar Novo Usuário</DialogTitle>
            </DialogHeader>
            <Form {...newUserForm}>
              <form onSubmit={newUserForm.handleSubmit(onCreateUser)} className="space-y-4">
                <FormField control={newUserForm.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome completo</FormLabel>
                    <FormControl><Input {...field} placeholder="Nome completo" data-testid="input-new-user-name" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={newUserForm.control} name="username" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Usuário</FormLabel>
                    <FormControl><Input {...field} placeholder="nome.usuario" data-testid="input-new-user-username" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={newUserForm.control} name="password" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Senha</FormLabel>
                    <FormControl><Input {...field} type="password" placeholder="••••••" data-testid="input-new-user-password" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={newUserForm.control} name="email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>E-mail (opcional)</FormLabel>
                    <FormControl><Input {...field} type="email" placeholder="email@exemplo.com" data-testid="input-new-user-email" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={newUserForm.control} name="role" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Perfil</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger data-testid="select-new-user-role">
                          <SelectValue placeholder="Selecione o perfil" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="admin">Gestor</SelectItem>
                        <SelectItem value="accountant">Contador</SelectItem>
                        <SelectItem value="client">Cliente</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={createUser.isPending} data-testid="button-submit-new-user">
                    {createUser.isPending ? "Criando..." : "Criar Usuário"}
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
