import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Copy, KeyRound, Globe, LogOut, Trash2, Loader2 } from "lucide-react";
import { SiteLayout } from "@/components/site-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { createApiKey } from "@/lib/keys.functions";
import "@lovable.dev/cloud-auth-js/styles.css";

export const Route = createFileRoute("/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta — Glimb Mail" },
      { name: "description", content: "Gerencie chaves de API, uso mensal e domínios da sua conta Glimb Mail." },
      { property: "og:title", content: "Minha conta — Glimb Mail" },
      { property: "og:description", content: "Chaves de API, uso e domínios do Glimb Mail." },
    ],
  }),
  component: ContaPage,
});

function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

function ContaPage() {
  const user = useUser();
  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-4 py-12">
        {user === undefined ? (
          <div className="flex justify-center p-20"><Loader2 className="animate-spin text-muted-foreground" /></div>
        ) : user ? <Dashboard user={user} /> : <SignIn />}
      </section>
    </SiteLayout>
  );
}

function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = mode === "in"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/conta` } });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (mode === "up" && !data.session) toast.success("Verifique seu e-mail para confirmar a conta.");
  };

  const oauth = async (p: "google" | "lovable") => {
    const r = await lovable.auth.signInWithOAuth(p, { redirect_uri: window.location.origin + "/conta" });
    if (r.error) toast.error("Não foi possível entrar agora.");
  };

  return (
    <div className="mx-auto max-w-md rounded-3xl border bg-card p-8 shadow-card">
      <h1 className="text-2xl font-bold">{mode === "in" ? "Entrar" : "Criar conta"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Acesse suas chaves de API e o uso do plano.</p>
      <div className="mt-6 grid gap-2">
        <Button variant="outline" size="lg" onClick={() => oauth("google")}>Continuar com Google</Button>
        <button type="button" className="lovable-auth-button" onClick={() => oauth("lovable")}>Continue with Lovable</button>
      </div>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
      <form onSubmit={submit} className="grid gap-3">
        <Input type="email" required placeholder="voce@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input type="password" required minLength={8} placeholder="Senha (mín. 8)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" variant="brand" size="lg" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{mode === "in" ? "Entrar" : "Criar conta"}</Button>
      </form>
      <button className="mt-4 w-full text-sm text-primary" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "Não tem conta? Criar agora" : "Já tem conta? Entrar"}
      </button>
    </div>
  );
}

function Dashboard({ user }: { user: User }) {
  const qc = useQueryClient();
  const create = useServerFn(createApiKey);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [domain, setDomain] = useState("");

  const keysQ = useQuery({
    queryKey: ["account", "keys", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("api_keys").select("id,name,prefix,created_at,last_used_at,revoked_at").is("revoked_at", null).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const usageQ = useQuery({
    queryKey: ["account", "usage", user.id],
    queryFn: async () => {
      const now = new Date();
      const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
      const { data } = await supabase.from("api_usage").select("calls").eq("month", month).maybeSingle();
      return data?.calls ?? 0;
    },
  });
  const domainsQ = useQuery({
    queryKey: ["account", "domains", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("custom_domains").select("id,domain,status,created_at");
      if (error) throw error;
      return data;
    },
  });

  const createM = useMutation({
    mutationFn: () => create({ data: { name } }),
    onSuccess: (r) => { setSecret(r.secret); setName(""); qc.invalidateQueries({ queryKey: ["account", "keys"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = async (id: string) => {
    const { error } = await supabase.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    if (error) { toast.error("Não foi possível revogar"); return; }
    toast.success("Chave revogada");
    qc.invalidateQueries({ queryKey: ["account", "keys"] });
  };
  const addDomain = async () => {
    const { error } = await supabase.rpc("add_custom_domain", { _domain: domain });
    if (error) {
      toast.error(error.message.includes("domain_limit") ? "O plano Free permite 1 domínio." : error.message.includes("invalid_domain") ? "Domínio inválido." : "Não foi possível adicionar.");
      return;
    }
    setDomain("");
    qc.invalidateQueries({ queryKey: ["account", "domains"] });
  };
  const removeDomain = async (id: string) => {
    await supabase.from("custom_domains").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["account", "domains"] });
  };

  const used = usageQ.data ?? 0;
  const keys = keysQ.data ?? [];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Minha conta</h1>
          <p className="text-sm text-muted-foreground">{user.email} · Plano <b>Free</b></p>
        </div>
        <Button variant="outline" onClick={() => supabase.auth.signOut()}><LogOut /> Sair</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Chamadas este mês" value={`${used} / 1000`}><Progress value={Math.min(100, used / 10)} className="mt-3" /></Stat>
        <Stat label="Limite por minuto" value="60 chamadas" />
        <Stat label="Chaves ativas" value={`${keys.length} / 3`} />
      </div>

      <Card icon={KeyRound} title="Chaves de API">
        {secret && (
          <div className="mb-4 rounded-2xl border border-primary/40 bg-accent p-4">
            <p className="text-sm font-semibold">Copie sua chave agora — ela não será exibida novamente.</p>
            <div className="mt-2 flex gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-card px-3 py-2 font-mono text-xs">{secret}</code>
              <Button size="sm" onClick={() => { navigator.clipboard.writeText(secret); toast.success("Copiada"); }}><Copy /> Copiar</Button>
            </div>
            <button className="mt-2 text-xs text-muted-foreground underline" onClick={() => setSecret(null)}>Já guardei</button>
          </div>
        )}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); createM.mutate(); }}>
          <Input placeholder="Nome da chave (ex.: produção)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <Button type="submit" variant="brand" disabled={!name.trim() || createM.isPending || keys.length >= 3}>Criar chave</Button>
        </form>
        {keysQ.isLoading ? null : keys.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Você ainda não criou nenhuma chave.</p>
        ) : (
          <ul className="mt-4 divide-y rounded-2xl border">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">{k.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{k.prefix}… · criada {new Date(k.created_at).toLocaleDateString("pt-BR")}{k.last_used_at ? ` · usada ${new Date(k.last_used_at).toLocaleString("pt-BR")}` : " · nunca usada"}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => revoke(k.id)}><Trash2 /> Revogar</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card icon={Globe} title="Domínio próprio">
        <p className="mb-3 text-sm text-muted-foreground">
          Reserve 1 domínio no plano Free. O recebimento de e-mails em domínios próprios ainda não está disponível — o domínio fica como <b>pendente</b> até a infraestrutura ser liberada.
        </p>
        {(domainsQ.data?.length ?? 0) === 0 ? (
          <div className="flex gap-2">
            <Input placeholder="exemplo.com.br" value={domain} onChange={(e) => setDomain(e.target.value)} />
            <Button variant="outline" onClick={addDomain} disabled={!domain.trim()}>Adicionar</Button>
          </div>
        ) : (
          <ul className="divide-y rounded-2xl border">
            {domainsQ.data!.map((d) => (
              <li key={d.id} className="flex items-center justify-between p-3">
                <span className="font-mono text-sm">{d.domain} <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs">{d.status}</span></span>
                <Button size="sm" variant="ghost" onClick={() => removeDomain(d.id)}><Trash2 /> Remover</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { n: "Pro", d: "Mais chamadas e domínios." },
          { n: "Business", d: "Volume alto e suporte dedicado." },
        ].map((p) => (
          <div key={p.n} className="rounded-2xl border bg-card p-5 opacity-80">
            <h3 className="font-semibold">{p.n}</h3>
            <p className="text-sm text-muted-foreground">{p.d}</p>
            <Button className="mt-3" variant="outline" disabled>Em breve</Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
      {children}
    </div>
  );
}

function Card({ icon: Icon, title, children }: { icon: typeof KeyRound; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border bg-card p-6 shadow-card">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 text-primary" />{title}</h2>
      {children}
    </div>
  );
}
