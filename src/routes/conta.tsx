import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Code2,
  Globe2,
  LoaderCircle,
  Mail,
  ShieldCheck,
} from "lucide-react";
import AccountClient, { type AccountTab } from "@/components/account-client";
import { ThemeToggle } from "@/components/theme-toggle";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

const allowedTabs: AccountTab[] = ["visao-geral", "planos", "api", "dominios", "documentacao"];

export const Route = createFileRoute("/conta")({
  validateSearch: (search: Record<string, unknown>): { tab?: AccountTab } =>
    allowedTabs.includes(search["tab"] as AccountTab) ? { tab: search["tab"] as AccountTab } : {},
  head: () => ({
    meta: [
      { title: "Minha conta — Glimb Mail" },
      {
        name: "description",
        content:
          "Gerencie seu plano, consumo, chaves de API, domínios e documentação do Glimb Mail.",
      },
    ],
  }),
  component: ContaPage,
});

function ContaPage() {
  const { tab } = Route.useSearch();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setUser(session?.user ?? null),
    );
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
  };
  if (user === undefined)
    return (
      <div className="account-root">
        <div className="account-loading" role="status">
          <LoaderCircle className="account-spin" size={24} /> Carregando sua conta…
        </div>
      </div>
    );
  if (!user) return <SignIn />;
  const metadata = user.user_metadata;
  const displayName = String(
    metadata["full_name"] || metadata["name"] || user.email || "Sua conta",
  );
  return (
    <AccountClient
      key={user.id}
      user={{ displayName, email: user.email ?? "" }}
      initialTab={tab ?? "visao-geral"}
      onSignOut={signOut}
    />
  );
}

export function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const source = hash.has("error") ? hash : url.searchParams;
    const callbackError = source.get("error");
    if (!callbackError) return;
    const code = source.get("error_code") || callbackError;
    setError(
      code === "access_denied" || code === "user_cancelled"
        ? "Login cancelado. Você pode tentar novamente quando quiser."
        : "Não foi possível concluir o login. Tente novamente.",
    );
    // Keep unrelated URL state and any session tokens for the auth client's callback handling.
    for (const params of [url.searchParams, hash]) {
      if (!params.has("error")) continue;
      for (const key of ["error", "error_code", "error_description", "state"]) params.delete(key);
    }
    if (source === hash) url.hash = hash.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: authError } =
        mode === "in"
          ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
          : await supabase.auth.signUp({
              email: email.trim(),
              password,
              options: { emailRedirectTo: `${window.location.origin}/conta` },
            });
      if (authError) {
        setError(
          mode === "in"
            ? "Não foi possível entrar. Confira seu e-mail e senha ou tente novamente."
            : "Não foi possível criar a conta. Confira os dados e tente novamente.",
        );
        return;
      }
      if (mode === "up" && !data.session)
        setNotice("Verifique seu e-mail para confirmar a conta e entrar.");
    } catch {
      setError("Não foi possível conectar. Tente novamente em alguns instantes.");
    } finally {
      setBusy(false);
    }
  };
  const oauth = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/conta`,
      });
      if (result.error) setError("Não foi possível entrar agora. Tente novamente.");
    } catch {
      setError("Não foi possível conectar ao login. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <a className="auth-brand" href="/" aria-label="Glimb Mail — caixa pública">
          <img className="theme-logo-dark" src="/assets/glimb-wordmark.webp" alt="" />
          <img className="theme-logo-light" src="/assets/glimb-wordmark-blue.webp" alt="" />
          <span>mail</span>
        </a>
        <div className="auth-header-actions">
          <a className="auth-back" href="/">
            <ArrowLeft size={16} /> <span>Voltar à caixa</span>
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-intro" aria-labelledby="auth-intro-title">
          <span className="auth-eyebrow">
            <span /> SEU ESPAÇO GLIMB
          </span>
          <h1 id="auth-intro-title">
            Tudo conectado.
            <br />
            <span>Do seu jeito.</span>
          </h1>
          <p className="auth-intro-description">
            Um lugar para gerenciar sua conta, conectar suas integrações e acompanhar cada próximo
            passo.
          </p>
          <div className="auth-features">
            <div className="auth-feature">
              <span className="auth-feature-icon">
                <Code2 size={21} />
              </span>
              <div>
                <h2>Sua API, sob controle</h2>
                <p>Chaves de acesso e consumo em um só painel.</p>
              </div>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon">
                <Globe2 size={21} />
              </span>
              <div>
                <h2>Um espaço para seus domínios</h2>
                <p>Cadastre e acompanhe a verificação de cada domínio.</p>
              </div>
            </div>
          </div>
          <div className="auth-public-note">
            <span className="auth-public-icon">
              <Mail size={20} />
            </span>
            <div>
              <p>Só precisa de um e-mail temporário?</p>
              <a href="/">
                Use a caixa pública sem criar conta <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </section>
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-heading">
            <span className="auth-card-icon">
              <Mail size={23} strokeWidth={1.8} />
            </span>
            <h2 id="auth-title">{mode === "in" ? "Bem-vindo de volta" : "Crie sua conta"}</h2>
            <p>
              {mode === "in"
                ? "Entre para acessar o seu Glimb Mail."
                : "Seu próximo passo começa por aqui."}
            </p>
          </div>
          <button
            type="button"
            className="auth-google"
            disabled={busy}
            onClick={() => {
              void oauth();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.97-3.38.97-2.6 0-4.81-1.76-5.6-4.12H3.06v2.59A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.4 13.93A6 6 0 0 1 6.09 12c0-.67.11-1.32.31-1.93V7.48H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.52l3.34-2.59Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.95c1.47 0 2.79.51 3.83 1.51l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.48l3.34 2.59c.79-2.36 3-4.12 5.6-4.12Z"
              />
            </svg>
            Continuar com Google
          </button>
          <div className="auth-divider">
            <span>ou use seu e-mail</span>
          </div>
          <form onSubmit={submit} className="auth-form" aria-busy={busy}>
            <div className="auth-field">
              <label htmlFor="account-email">E-mail</label>
              <input
                id="account-email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={busy}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="account-password">Senha</label>
              <div className="auth-password">
                <input
                  id="account-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "in" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "up" ? 8 : undefined}
                  maxLength={128}
                  placeholder={mode === "up" ? "Pelo menos 8 caracteres" : "Digite sua senha"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={busy}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {error && (
              <div className="auth-alert auth-error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="auth-alert auth-notice" role="status">
                {notice}
              </div>
            )}
            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle className="account-spin" size={18} /> Aguarde…
                </>
              ) : (
                <>
                  {mode === "in" ? "Entrar na minha conta" : "Criar conta gratuita"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
          <p className="auth-switch">
            {mode === "in" ? "Ainda não tem conta?" : "Já tem uma conta?"}{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(mode === "in" ? "up" : "in");
                setShowPassword(false);
                setError("");
                setNotice("");
              }}
            >
              {mode === "in" ? "Criar conta" : "Entrar"}
            </button>
          </p>
          <a className="auth-mobile-public" href="/">
            Usar caixa pública sem entrar <ArrowUpRight size={15} />
          </a>
          <div className="auth-security">
            <ShieldCheck size={15} /> Conexão protegida
          </div>
        </section>
      </main>
      <footer className="auth-footer">
        <span>Glimb Mail</span>
        <span>Menos ruído. Mais possibilidades.</span>
      </footer>
    </div>
  );
}
