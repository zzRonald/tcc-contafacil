import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@workspace/api-client-react";
import "./login.css";

const registerSchema = z.object({
  name: z.string().min(3, "Nome deve ter ao menos 3 caracteres"),
  username: z
    .string()
    .min(3, "Usuário deve ter ao menos 3 caracteres")
    .regex(/^[a-zA-Z0-9._-]+$/, "Use apenas letras, números, ponto, traço ou sublinhado"),
  password: z.string().min(6, "Senha deve ter ao menos 6 caracteres"),
  inviteCode: z.string().min(1, "Código de convite é obrigatório"),
});
type RegisterForm = z.infer<typeof registerSchema>;

interface InviteDetails {
  code: string;
  companyId: number;
  companyName: string;
  accountantName: string;
  used: boolean;
  expiresAt: string | null;
}

export default function RegisterPage() {
  const { setSession } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [inviteDetails, setInviteDetails] = useState<InviteDetails | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [checkingInvite, setCheckingInvite] = useState(false);

  const params = new URLSearchParams(search);
  const codeFromUrl = params.get("code") ?? "";

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", username: "", password: "", inviteCode: codeFromUrl },
  });

  const inviteCheckTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inviteRequest = useRef<AbortController | null>(null);

  const checkInvite = async (code: string) => {
    inviteRequest.current?.abort();
    if (!code || code.length < 4) {
      setInviteDetails(null);
      setInviteError(null);
      setCheckingInvite(false);
      return;
    }
    const controller = new AbortController();
    inviteRequest.current = controller;
    setCheckingInvite(true);
    setInviteError(null);
    try {
      const res = await fetch(`/api/invites/${encodeURIComponent(code.toUpperCase())}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setInviteError(data.error ?? "Código inválido");
        setInviteDetails(null);
      } else {
        setInviteDetails(data);
        setInviteError(null);
      }
    } catch {
      if (!controller.signal.aborted) setInviteError("Erro ao validar código");
    } finally {
      if (!controller.signal.aborted) setCheckingInvite(false);
    }
  };

  useEffect(() => {
    if (!codeFromUrl) return;
    inviteCheckTimer.current = setTimeout(() => {
      void checkInvite(codeFromUrl);
    }, 250);
    return () => {
      if (inviteCheckTimer.current) clearTimeout(inviteCheckTimer.current);
      inviteRequest.current?.abort();
    };
  }, [codeFromUrl]);

  useEffect(
    () => () => {
      if (inviteCheckTimer.current) clearTimeout(inviteCheckTimer.current);
      inviteRequest.current?.abort();
    },
    [],
  );

  const scheduleInviteCheck = (rawCode: string) => {
    if (inviteCheckTimer.current) clearTimeout(inviteCheckTimer.current);
    inviteRequest.current?.abort();
    const code = rawCode.trim().toUpperCase();
    if (code.length < 4) {
      setInviteDetails(null);
      setInviteError(null);
      setCheckingInvite(false);
      return;
    }
    setInviteDetails(null);
    setInviteError(null);
    setCheckingInvite(false);
    inviteCheckTimer.current = setTimeout(() => {
      void checkInvite(code);
    }, 350);
  };

  const onSubmit = async (values: RegisterForm) => {
    setIsPending(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          username: values.username,
          password: values.password,
          inviteCode: values.inviteCode.toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao criar conta");

      setSession(data.token as string, data.user as User);
      toast({ title: "Conta criada com sucesso!", description: "Bem-vindo ao ContaFácil." });
      setLocation("/client/dashboard");
    } catch (err) {
      toast({
        title: "Erro ao criar conta",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <main className="cf-login">
      <section className="cf-login-story" aria-label="Sobre a ContaFácil">
        <div className="cf-login-brand" aria-label="ContaFácil">
          <span className="cf-login-brand-mark" aria-hidden="true">C</span>
          <span className="cf-login-brand-name">Conta<span>Fácil</span></span>
        </div>

        <div className="cf-login-story-copy">
          <p className="cf-login-eyebrow">Acesso do cliente</p>
          <h1>
            Sua empresa conectada ao <em>escritório.</em>
          </h1>
          <p className="cf-login-story-description">
            Informe o código enviado pelo seu contador para acompanhar documentos,
            notas fiscais, equipe e resultados financeiros em tempo real.
          </p>
        </div>

        <footer className="cf-login-story-footer">
          <span>© 2026 ContaFácil</span>
          <span><LockKeyhole size={13} aria-hidden="true" /> Cadastro via convite</span>
        </footer>

        <div className="cf-login-mobile-brand" aria-hidden="true">
          <span className="cf-login-brand-mark">C</span>
          <span className="cf-login-brand-name">Conta<span>Fácil</span></span>
        </div>
      </section>

      <section className="cf-login-entry" aria-labelledby="cf-register-title">
        <div className="cf-login-form-wrap">
          <p className="cf-login-kicker">Novo acesso de cliente</p>
          <h2 id="cf-register-title">Crie sua conta.</h2>
          <p className="cf-login-intro">
            Use o código de convite do seu contador para vincular sua empresa automaticamente.
          </p>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="cf-login-form" noValidate>
              <FormField
                control={form.control}
                name="inviteCode"
                render={({ field }) => (
                  <FormItem className="cf-login-field">
                    <FormLabel className="cf-login-label">Código de Convite</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ex: TCC26A"
                        className="cf-login-input font-mono tracking-widest uppercase"
                        onChange={(e) => {
                          field.onChange(e);
                          scheduleInviteCheck(e.target.value);
                        }}
                        data-testid="input-invite-code"
                      />
                    </FormControl>
                    {checkingInvite && <FormDescription>Validando código...</FormDescription>}
                    {inviteDetails && !inviteError && (
                      <div className="mt-1 p-2.5 bg-emerald-50 border border-emerald-200 rounded-md flex items-start gap-2">
                        <CheckCircle size={15} className="text-emerald-700 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-emerald-800">{inviteDetails.companyName}</p>
                          <p className="text-xs text-emerald-700">Contador: {inviteDetails.accountantName}</p>
                        </div>
                      </div>
                    )}
                    {inviteError && (
                      <div className="mt-1 p-2.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2">
                        <AlertCircle size={15} className="text-red-600 mt-0.5 shrink-0" />
                        <p className="text-xs text-red-600">{inviteError}</p>
                      </div>
                    )}
                    <FormMessage className="cf-login-error" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="cf-login-field">
                    <FormLabel className="cf-login-label">Nome Completo</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="cf-login-input"
                        placeholder="João da Silva"
                        autoComplete="name"
                        data-testid="input-name"
                      />
                    </FormControl>
                    <FormMessage className="cf-login-error" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem className="cf-login-field">
                    <FormLabel className="cf-login-label">Usuário</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        className="cf-login-input"
                        placeholder="joao.silva"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-testid="input-register-username"
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Letras, números, ponto ou traço — sem espaços
                    </FormDescription>
                    <FormMessage className="cf-login-error" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem className="cf-login-field">
                    <FormLabel className="cf-login-label">Senha</FormLabel>
                    <FormControl>
                      <span className="cf-login-input-wrap">
                        <Input
                          {...field}
                          className="cf-login-input cf-login-password-input"
                          type={showPassword ? "text" : "password"}
                          placeholder="Mínimo 6 caracteres"
                          autoComplete="new-password"
                          data-testid="input-register-password"
                        />
                        <button
                          className="cf-login-reveal"
                          type="button"
                          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((v) => !v)}
                        >
                          {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                        </button>
                      </span>
                    </FormControl>
                    <FormMessage className="cf-login-error" />
                  </FormItem>
                )}
              />

              <button
                className="cf-login-submit"
                type="submit"
                disabled={isPending || !!inviteError}
                aria-busy={isPending}
                data-testid="button-submit-register"
              >
                <span>{isPending ? "Criando conta..." : "Criar minha conta"}</span>
                {isPending ? (
                  <LoaderCircle size={17} className="cf-login-spinner" aria-hidden="true" />
                ) : (
                  <ArrowUpRight size={17} aria-hidden="true" />
                )}
              </button>
            </form>
          </Form>

          <p className="cf-login-register">
            Já tem uma conta? <Link href="/login">Entrar agora</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
