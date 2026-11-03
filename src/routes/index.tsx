import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, Zap, KeyRound } from "lucide-react";
import { SiteLayout } from "@/components/site-layout";
import { Mailbox } from "@/components/mailbox";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Glimb Mail — E-mail temporário em poucos cliques" },
      { name: "description", content: "Crie um e-mail temporário em segundos, copie, atualize e leia mensagens com segurança." },
      { property: "og:title", content: "Glimb Mail — E-mail temporário em poucos cliques" },
      { property: "og:description", content: "Crie um e-mail temporário em segundos e reative quando quiser." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <SiteLayout>
      <section className="mx-auto max-w-4xl px-4 pb-16 pt-14 sm:pt-20">
        <div className="mb-10 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-success" /> Sem cadastro para usar
          </span>
          <h1 className="mt-5 text-4xl font-bold sm:text-6xl">
            E-mail temporário <span className="text-gradient-brand">em poucos cliques.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Crie um e-mail em segundos, e reative quando quiser.
          </p>
        </div>
        <Mailbox />
        <div id="como-funciona" className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Zap, t: "Instantâneo", d: "Escolha um nome ou gere um aleatório. A caixa atualiza sozinha." },
            { icon: ShieldCheck, t: "Leitura isolada", d: "Mensagens HTML são higienizadas e abertas em quadro isolado, sem scripts." },
            { icon: KeyRound, t: "API para devs", d: <>Crie chaves na <Link to="/conta" className="text-primary underline">sua conta</Link> e integre.</> },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border bg-card p-5 shadow-card">
              <Icon className="h-5 w-5 text-primary" />
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </SiteLayout>
  );
}
