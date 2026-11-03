import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  Globe2,
  Layers3,
  LoaderCircle,
  LockKeyhole,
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
  const oauth = async (provider: "google" | "lovable") => {
    setBusy(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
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
    <div className="account-root account-gate-root">
      <header className="account-gate-header">
        <a className="account-brand" href="/" aria-label="Glimb Mail — caixa pública">
          <img className="theme-logo-dark" src="/assets/glimb-mark.webp" alt="" />
          <img className="theme-logo-light" src="/assets/glimb-mark-blue.webp" alt="" />
          <strong>
            Glimb<span>mail</span>
          </strong>
        </a>
        <div className="theme-header-actions">
          <ThemeToggle />
          <a className="account-back-link" href="/">
            <ArrowLeft size={15} /> Voltar à caixa pública
          </a>
        </div>
      </header>
      <main className="account-gate-main">
        <section className="account-gate-copy">
          <span className="account-eyebrow">
            <span /> UM ESPAÇO PARA A SUA OPERAÇÃO
          </span>
          <h1>
            Mais possibilidades.
            <br />
            <span>Do seu jeito.</span>
          </h1>
          <p>
            O e-mail temporário continua aberto a todos. Entre quando quiser organizar suas
            integrações e preparar seu próprio tempmail.
          </p>
          <div className="account-gate-features">
            <div>
              <span>
                <Layers3 size={20} />
              </span>
              <section>
                <h2>Planos para cada próximo passo</h2>
                <p>Acompanhe seu plano e o consumo das suas integrações.</p>
              </section>
            </div>
            <div>
              <span>
                <Code2 size={20} />
              </span>
              <section>
                <h2>Sua operação conectada por API</h2>
                <p>Crie chaves de acesso e consulte caixas direto dos seus sistemas.</p>
              </section>
            </div>
            <div>
              <span>
                <Globe2 size={20} />
              </span>
              <section>
                <h2>Seu domínio, sua identidade</h2>
                <p>Cadastre e verifique seu domínio para preparar o recebimento próprio.</p>
              </section>
            </div>
          </div>
          <div className="account-gate-footnote">
            <ShieldCheck size={15} /> Você escolhe quando entrar. A caixa pública segue disponível.
          </div>
        </section>
        <section className="account-signin-card">
          <span className="account-signin-symbol">
            <LockKeyhole size={25} />
          </span>
          <span className="account-eyebrow">BEM-VINDO À SUA CONTA</span>
          <h2>
            {mode === "in" ? "O próximo passo" : "Sua nova conta"}
            <br />
            começa com você.
          </h2>
          <p>
            {mode === "in"
              ? "Entre para acessar planos, API e domínios."
              : "Crie sua conta gratuita para conectar sua operação."}
          </p>
          <div className="grid gap-2 mt-5">
            <button
              className="account-button account-button-primary"
              disabled={busy}
              onClick={() => {
                void oauth("google");
              }}
            >
              Continuar com Google <ArrowRight size={16} />
            </button>
            <button
              className="account-button account-button-secondary"
              disabled={busy}
              onClick={() => {
                void oauth("lovable");
              }}
            >
              Continuar com Lovable <ArrowRight size={16} />
            </button>
          </div>
          <div className="account-signin-divider">
            <span>ou use seu e-mail</span>
          </div>
          <form onSubmit={submit} className="grid gap-3">
            <div className="account-create-form !mt-0">
              <label htmlFor="account-email">
                E-mail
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
              </label>
            </div>
            <div className="account-create-form !mt-0">
              <label htmlFor="account-password">
                Senha
                <input
                  id="account-password"
                  type="password"
                  autoComplete={mode === "in" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "up" ? 8 : undefined}
                  maxLength={128}
                  placeholder={mode === "up" ? "Pelo menos 8 caracteres" : "Sua senha"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy}
                />
              </label>
            </div>
            {error && (
              <div className="account-alert account-alert-error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="account-alert account-alert-info" role="status">
                {notice}
              </div>
            )}
            <button type="submit" className="account-button account-button-primary" disabled={busy}>
              {busy ? <LoaderCircle className="account-spin" size={16} /> : <Mail size={16} />}
              {mode === "in" ? "Entrar" : "Criar conta gratuita"}
            </button>
          </form>
          <button
            className="account-button account-button-secondary account-full-width mt-3"
            disabled={busy}
            onClick={() => {
              setMode(mode === "in" ? "up" : "in");
              setError("");
              setNotice("");
            }}
          >
            {mode === "in" ? "Não tem conta? Criar agora" : "Já tem conta? Entrar"}
          </button>
          <div className="account-signin-checks">
            <span>
              <Check size={13} /> Login seguro
            </span>
            <span>
              <Check size={13} /> Plano Free disponível
            </span>
          </div>
          <div className="account-signin-divider">
            <span>ou continue sem entrar</span>
          </div>
          <a className="account-button account-button-secondary" href="/">
            <Mail size={16} /> Usar e-mail temporário público <ArrowUpRight size={15} />
          </a>
          <p className="account-signin-note">
            O login é opcional para criar e receber e-mails nos domínios públicos.
          </p>
        </section>
      </main>
      <footer className="account-gate-footer">
        <span>Glimb Mail / Conexões que movem a sua operação.</span>
        <span>Receba. Conecte. Avance.</span>
      </footer>
    </div>
  );
}
