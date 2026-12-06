import { useState } from "react";
import { Eye, EyeOff, TrendingUp } from "lucide-react";
import "./_group.css";

export function Current() {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="flex min-h-screen bg-background text-foreground">
      <section className="hidden flex-1 flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <TrendingUp size={18} className="text-white" />
          </div>
          <span className="text-xl font-bold text-white">ContaFácil</span>
        </div>
        <div className="max-w-xl space-y-4">
          <h2 className="text-3xl font-bold leading-tight text-white">
            Contabilidade precisa,
            <br />
            gestão simplificada.
          </h2>
          <p className="text-base text-sidebar-foreground/70">
            Conecte contadores e clientes em uma plataforma única. Gerencie
            empresas, funcionários, notas fiscais e financeiros com clareza.
          </p>
        </div>
        <p className="text-sm text-sidebar-foreground/40">
          © 2026 ContaFácil. Todos os direitos reservados.
        </p>
      </section>

      <section className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-sm space-y-8">
          <div>
            <div className="mb-7 flex items-center gap-2 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <TrendingUp size={16} className="text-white" />
              </div>
              <span className="text-lg font-bold">ContaFácil</span>
            </div>
            <h1 className="text-2xl font-bold">Entrar na conta</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Use suas credenciais para acessar o sistema.
            </p>
          </div>

          <form className="space-y-5" onSubmit={(event) => event.preventDefault()}>
            <label className="block space-y-2 text-sm font-medium">
              <span>Usuário</span>
              <input
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="seu.usuario"
                autoComplete="username"
              />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              <span>Senha</span>
              <span className="relative block">
                <input
                  className="h-10 w-full rounded-md border border-input bg-background px-3 pr-10 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="••••••••"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
            <button
              className="h-10 w-full rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
              type="submit"
            >
              Entrar
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Novo cliente?{" "}
            <a href="#" className="font-medium text-primary">
              Criar conta com código de convite
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
