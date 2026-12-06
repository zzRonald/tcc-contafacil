import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import "./login.css";

const loginSchema = z.object({
  username: z.string().min(1, "Usuário obrigatório"),
  password: z.string().min(1, "Senha obrigatória"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (data: LoginForm) => {
    setIsPending(true);
    try {
      const user = await login(data.username, data.password);
      if (user.role === "client") {
        setLocation("/client/dashboard");
      } else if (user.role === "admin") {
        setLocation("/admin/dashboard");
      } else {
        setLocation("/accountant/dashboard");
      }
    } catch {
      toast({
        title: "Não foi possível entrar",
        description: "Confira seu usuário e senha e tente novamente.",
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
          <p className="cf-login-eyebrow">Contabilidade que acompanha você</p>
          <h1>
            Mais clareza para cuidar do que <em>vem depois.</em>
          </h1>
          <p className="cf-login-story-description">
            Um espaço confiável para empresas, clientes e contadores trabalharem
            com as mesmas informações — e seguirem na mesma direção.
          </p>
        </div>

        <footer className="cf-login-story-footer">
          <span>© 2026 ContaFácil</span>
          <span><LockKeyhole size={13} aria-hidden="true" /> Acesso protegido</span>
        </footer>

        <div className="cf-login-mobile-brand" aria-hidden="true">
          <span className="cf-login-brand-mark">C</span>
          <span className="cf-login-brand-name">Conta<span>Fácil</span></span>
        </div>
      </section>

      <section className="cf-login-entry" aria-labelledby="cf-login-title">
        <div className="cf-login-form-wrap">
          <p className="cf-login-kicker">Portal de gestão contábil</p>
          <h2 id="cf-login-title">Acesse sua conta.</h2>
          <p className="cf-login-intro">
            Entre com suas credenciais para continuar com sua empresa, equipe e
            informações financeiras.
          </p>

          <Form {...form}>
            <form
              className="cf-login-form"
              onSubmit={form.handleSubmit(onSubmit)}
              noValidate
            >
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
                        placeholder="seu.usuario"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-testid="input-username"
                      />
                    </FormControl>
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
                          placeholder="Digite sua senha"
                          autoComplete="current-password"
                          data-testid="input-password"
                        />
                        <button
                          className="cf-login-reveal"
                          type="button"
                          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((visible) => !visible)}
                          data-testid="button-toggle-password"
                        >
                          {showPassword
                            ? <EyeOff size={17} aria-hidden="true" />
                            : <Eye size={17} aria-hidden="true" />}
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
                disabled={isPending}
                aria-busy={isPending}
                data-testid="button-submit-login"
              >
                <span>{isPending ? "Entrando..." : "Entrar na minha conta"}</span>
                {isPending
                  ? <LoaderCircle size={17} className="cf-login-spinner" aria-hidden="true" />
                  : <ArrowUpRight size={17} aria-hidden="true" />}
              </button>
            </form>
          </Form>

          <p className="cf-login-register">
            Novo cliente?{" "}
            <Link href="/register">Criar conta com código de convite</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
