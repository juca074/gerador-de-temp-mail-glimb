import { createFileRoute } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site-layout";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de Uso — Glimb Mail" },
      { name: "description", content: "Condições de uso do Glimb Mail e da sua API." },
      { property: "og:title", content: "Termos de Uso — Glimb Mail" },
      { property: "og:description", content: "Condições de uso do Glimb Mail e da sua API." },
    ],
  }),
  component: () => (
    <SiteLayout>
      <article className="prose-legal mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-4xl font-bold">Termos de Uso</h1>
        <h2>Uso permitido</h2>
        <p>
          Caixas temporárias são públicas para quem souber o endereço. Não use para dados sensíveis,
          fraude, spam ou atividades ilegais.
        </p>
        <h2>Plano Free</h2>
        <ul>
          <li>1000 chamadas de API por mês e 60 por minuto.</li>
          <li>Até 3 chaves ativas e 1 domínio reservado.</li>
        </ul>
        <p>Os planos Pro e Business ainda não estão disponíveis para contratação.</p>
        <h2>Disponibilidade</h2>
        <p>O serviço é oferecido como está e depende de provedores externos de e-mail.</p>
      </article>
    </SiteLayout>
  ),
});
