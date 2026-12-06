import { useState } from "react";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  MoveUpRight,
  ShieldCheck,
} from "lucide-react";
import "./_group.css";

export function Premium() {
  const [showPassword, setShowPassword] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");

  return (
    <main className="cf-premium">
      <style>{`
        .cf-premium {
          --cf-ink: #183a3d;
          --cf-ink-deep: #102d30;
          --cf-paper: #f5f2e9;
          --cf-paper-light: #fbfaf6;
          --cf-line: #dedfd5;
          --cf-muted: #737c76;
          --cf-citrus: #d8e5a5;
          min-height: 100dvh;
          display: grid;
          grid-template-columns: minmax(380px, 0.94fr) minmax(460px, 1.06fr);
          color: var(--cf-ink);
          background: var(--cf-paper);
          font-family: "Avenir Next", "Segoe UI", ui-sans-serif, system-ui, sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        .cf-premium * { box-sizing: border-box; }
        .cf-story {
          position: relative;
          display: flex;
          min-height: 100dvh;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
          padding: clamp(30px, 4.2vw, 62px);
          color: #f4f3e9;
          background:
            radial-gradient(ellipse at 84% 34%, rgba(101, 133, 115, .17), transparent 37%),
            linear-gradient(143deg, #1e4547 0%, var(--cf-ink-deep) 78%);
        }
        .cf-story::before {
          position: absolute;
          inset: 0;
          pointer-events: none;
          content: "";
          opacity: .13;
          background-image: linear-gradient(rgba(237, 239, 221, .14) 1px, transparent 1px), linear-gradient(90deg, rgba(237, 239, 221, .14) 1px, transparent 1px);
          background-size: 58px 58px;
          mask-image: linear-gradient(135deg, black, transparent 76%);
        }
        .cf-story::after {
          position: absolute;
          right: -170px;
          bottom: 15%;
          width: 430px;
          height: 430px;
          border: 1px solid rgba(231, 238, 209, .16);
          border-radius: 50%;
          box-shadow: 0 0 0 42px rgba(231, 238, 209, .035), 0 0 0 84px rgba(231, 238, 209, .025);
          content: "";
          pointer-events: none;
        }
        .cf-brand, .cf-story-copy, .cf-story-footer { position: relative; z-index: 1; }
        .cf-brand {
          display: inline-flex;
          width: fit-content;
          align-items: center;
          gap: 12px;
          color: inherit;
          text-decoration: none;
        }
        .cf-brand-mark {
          display: grid;
          width: 40px;
          height: 40px;
          place-items: center;
          border: 1px solid rgba(230, 236, 215, .36);
          border-radius: 12px 12px 12px 3px;
          color: var(--cf-citrus);
          font-family: Georgia, serif;
          font-size: 21px;
          font-weight: 700;
          transform: rotate(-3deg);
        }
        .cf-brand-name { font-size: 17px; font-weight: 650; letter-spacing: -.045em; }
        .cf-brand-name span { color: var(--cf-citrus); font-weight: 450; }
        .cf-story-copy { width: 100%; max-width: 600px; margin: auto auto 36px; padding-top: 68px; text-align: center; }
        .cf-eyebrow {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          color: #b8c7b4;
          font-size: 10px;
          font-weight: 650;
          letter-spacing: .18em;
          text-transform: uppercase;
        }
        .cf-eyebrow::before { width: 22px; height: 1px; background: var(--cf-citrus); content: ""; }
        .cf-story h2 {
          max-width: 580px;
          margin: 22px 0 17px;
          font-family: Georgia, "Times New Roman", serif;
          font-size: clamp(42px, 5.1vw, 70px);
          font-weight: 400;
          letter-spacing: -.06em;
          line-height: .99;
        }
        .cf-story h2 em { color: var(--cf-citrus); font-weight: 400; }
        .cf-story-desc { max-width: 400px; margin: 0 auto; color: #c4d0c8; font-size: 14px; line-height: 1.75; }
        .cf-story-footer { display: flex; align-items: center; justify-content: space-between; color: #9db1a6; font-size: 10px; letter-spacing: .03em; }
        .cf-side-label { display: inline-flex; align-items: center; gap: 8px; }
        .cf-side-label svg { color: var(--cf-citrus); }
        .cf-entry {
          display: flex;
          min-height: 100dvh;
          flex-direction: column;
          justify-content: center;
          padding: clamp(28px, 5vw, 78px);
          background:
            radial-gradient(ellipse at 100% 0%, rgba(220, 222, 202, .42), transparent 36%),
            var(--cf-paper);
        }
        .cf-mobile-brand { display: none; }
        .cf-form-wrap { width: 100%; max-width: 424px; margin: 0 auto; }
        .cf-kicker { margin: 0 0 13px; color: #758178; font-size: 10px; font-weight: 700; letter-spacing: .17em; text-transform: uppercase; }
        .cf-entry h1 {
          margin: 0;
          color: var(--cf-ink);
          font-family: Georgia, "Times New Roman", serif;
          font-size: clamp(37px, 4vw, 48px);
          font-weight: 400;
          letter-spacing: -.06em;
          line-height: 1.06;
        }
        .cf-intro { max-width: 350px; margin: 13px 0 35px; color: #68766f; font-size: 14px; line-height: 1.65; }
        .cf-form { display: grid; gap: 21px; }
        .cf-field { display: grid; gap: 8px; }
        .cf-field label { color: #314d4c; font-size: 12px; font-weight: 650; }
        .cf-input-wrap { position: relative; }
        .cf-input {
          width: 100%;
          height: 54px;
          padding: 0 16px;
          border: 1px solid #d5d9d0;
          border-radius: 3px;
          outline: none;
          color: #183a3d;
          background: rgba(255, 255, 255, .58);
          font: inherit;
          font-size: 14px;
          transition: border-color .18s ease, box-shadow .18s ease, background .18s ease;
        }
        .cf-input::placeholder { color: #9ba49d; }
        .cf-input:hover { border-color: #a9b7a9; }
        .cf-input:focus-visible { border-color: #2d6863; background: #fffefa; box-shadow: 0 0 0 3px rgba(45, 104, 99, .14); }
        .cf-password-input { padding-right: 53px; }
        .cf-reveal {
          position: absolute;
          top: 50%;
          right: 10px;
          display: grid;
          width: 36px;
          height: 36px;
          place-items: center;
          border: 0;
          border-radius: 3px;
          color: #63766e;
          background: transparent;
          cursor: pointer;
          transform: translateY(-50%);
        }
        .cf-reveal:hover { color: var(--cf-ink); background: #e9ede3; }
        .cf-reveal:focus-visible, .cf-submit:focus-visible, .cf-register a:focus-visible { outline: 3px solid rgba(45, 104, 99, .35); outline-offset: 3px; }
        .cf-submit {
          display: flex;
          height: 55px;
          align-items: center;
          justify-content: space-between;
          margin-top: 6px;
          padding: 0 17px 0 20px;
          border: 1px solid var(--cf-ink);
          border-radius: 3px;
          color: #f8f6ee;
          background: var(--cf-ink);
          cursor: pointer;
          font: inherit;
          font-size: 13px;
          font-weight: 650;
          transition: background .18s ease, transform .18s ease;
        }
        .cf-submit:hover { background: #245153; }
        .cf-submit:active { transform: translateY(1px); }
        .cf-submit svg { color: var(--cf-citrus); }
        .cf-register { margin: 27px 0 0; color: #697771; text-align: center; font-size: 12px; line-height: 1.7; }
        .cf-register a { color: #22534f; font-weight: 700; text-decoration-color: #91a79b; text-underline-offset: 3px; }
        .cf-register a:hover { color: #102d30; text-decoration-thickness: 2px; }
        .cf-simulated {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 37px;
          padding-top: 17px;
          border-top: 1px solid #dedfd5;
          color: #748077;
          font-size: 10px;
          line-height: 1.65;
        }
        .cf-simulated svg { flex: 0 0 auto; margin-top: 1px; color: #54766a; }
        .cf-feedback { min-height: 18px; margin: -7px 0 0; color: #45675e; font-size: 11px; }
        @media (max-width: 820px) {
          .cf-premium { display: flex; flex-direction: column; }
          .cf-story { min-height: auto; padding: 25px clamp(24px, 7vw, 48px) 26px; }
          .cf-story > .cf-brand:not(.cf-mobile-brand), .cf-story-copy, .cf-story-footer { display: none; }
          .cf-mobile-brand { display: inline-flex; order: -1; margin-bottom: 30px; }
          .cf-story-copy { display: block; padding-top: 0; margin: 0 0 19px; }
          .cf-story h2 { max-width: 490px; margin: 13px 0 8px; font-size: clamp(33px, 7vw, 46px); }
          .cf-story-desc { max-width: 440px; font-size: 12px; }
          .cf-entry { min-height: auto; flex: 1; padding: 45px clamp(24px, 8vw, 58px) 42px; }
          .cf-intro { margin-bottom: 27px; }
          .cf-simulated { margin-top: 29px; }
        }
        @media (max-width: 480px) {
          .cf-story { padding: 22px 22px 24px; }
          .cf-mobile-brand { margin-bottom: 26px; }
          .cf-brand-mark { width: 35px; height: 35px; }
          .cf-story h2 { font-size: 36px; }
          .cf-entry { padding: 37px 23px 36px; }
          .cf-entry h1 { font-size: 39px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .cf-premium *, .cf-premium *::before, .cf-premium *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
        }
      `}</style>

      <section className="cf-story" aria-label="Sobre a ContaFácil">
        <a className="cf-brand" href="/" aria-label="ContaFácil, início">
          <span className="cf-brand-mark" aria-hidden="true">C</span>
          <span className="cf-brand-name">Conta<span>Fácil</span></span>
        </a>

        <div className="cf-story-copy">
          <p className="cf-eyebrow">Contabilidade que acompanha você</p>
          <h2>Mais clareza para cuidar do que <em>vem depois.</em></h2>
          <p className="cf-story-desc">
            Um espaço confiável para empresas, clientes e contadores trabalharem
            com as mesmas informações — e seguirem na mesma direção.
          </p>
        </div>

        <footer className="cf-story-footer">
          <span>© 2026 ContaFácil</span>
          <span className="cf-side-label"><LockKeyhole size={12} aria-hidden="true" /> Acesso protegido</span>
        </footer>

        <a className="cf-brand cf-mobile-brand" href="/" aria-label="ContaFácil, início">
          <span className="cf-brand-mark" aria-hidden="true">C</span>
          <span className="cf-brand-name">Conta<span>Fácil</span></span>
        </a>
      </section>

      <section className="cf-entry" aria-labelledby="cf-login-title">
        <div className="cf-form-wrap">
          <p className="cf-kicker">Área do cliente</p>
          <h1 id="cf-login-title">Boas-vindas<br />de volta.</h1>
          <p className="cf-intro">Entre com suas credenciais para acessar sua conta e continuar de onde parou.</p>

          <form
            className="cf-form"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitMessage("Prévia demonstrativa: seus dados não foram enviados.");
            }}
          >
            <div className="cf-field">
              <label htmlFor="cf-username">Usuário</label>
              <input
                className="cf-input"
                id="cf-username"
                name="username"
                placeholder="seu.usuario"
                autoComplete="username"
                required
              />
            </div>
            <div className="cf-field">
              <label htmlFor="cf-password">Senha</label>
              <span className="cf-input-wrap">
                <input
                  className="cf-input cf-password-input"
                  id="cf-password"
                  name="password"
                  placeholder="Digite sua senha"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  className="cf-reveal"
                  type="button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </span>
            </div>
            <p className="cf-feedback" role="status" aria-live="polite">{submitMessage}</p>
            <button className="cf-submit" type="submit">
              <span>Entrar na minha conta</span>
              <MoveUpRight size={17} aria-hidden="true" />
            </button>
          </form>

          <p className="cf-register">
            Novo cliente?{" "}
            <a href="/register">Criar conta com código de convite</a>
          </p>

          <div className="cf-simulated">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Prévia com cenário de dados simulado até 10/12/2026.</span>
          </div>
        </div>
      </section>
    </main>
  );
}
