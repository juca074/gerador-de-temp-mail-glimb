import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site-layout";

export const Route = createFileRoute("/docs")({
  head: () => ({
    meta: [
      { title: "Documentação da API — Glimb Mail" },
      {
        name: "description",
        content: "Integre e-mails temporários ao seu app com a API do Glimb Mail.",
      },
      { property: "og:title", content: "Documentação da API — Glimb Mail" },
      {
        property: "og:description",
        content: "Endpoints, autenticação e limites da API Glimb Mail.",
      },
    ],
  }),
  component: Docs,
});

const Code = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto rounded-2xl border bg-surface p-4 font-mono text-xs leading-relaxed">
    {children}
  </pre>
);

function Docs() {
  return (
    <SiteLayout>
      <article className="mx-auto grid max-w-3xl gap-8 px-4 py-12">
        <header>
          <h1 className="text-4xl font-bold">
            API <span className="text-gradient-brand">Glimb Mail</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            Crie uma chave em{" "}
            <Link to="/conta" className="text-primary underline">
              Minha conta
            </Link>{" "}
            e envie-a no cabeçalho <code>Authorization</code>.
          </p>
        </header>
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">Autenticação</h2>
          <Code>{`Authorization: Bearer glm_SUA_CHAVE`}</Code>
          <p className="text-sm text-muted-foreground">
            Plano Free: 1000 chamadas por mês, 60 por minuto, até 3 chaves ativas. Respostas 429
            indicam limite excedido.
          </p>
        </section>
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">GET /api/public/v1/domains</h2>
          <p className="text-sm text-muted-foreground">Lista os domínios disponíveis.</p>
          <Code>{`curl -H "Authorization: Bearer glm_..." \\
  https://SEU-HOST/api/public/v1/domains

{ "domains": ["mailhihi.com", "..."] }`}</Code>
        </section>
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">GET /api/public/v1/messages?address=…</h2>
          <p className="text-sm text-muted-foreground">
            Lista mensagens de um endereço. Adicione <code>&id=…</code> para obter o HTML
            higienizado de uma mensagem.
          </p>
          <Code>{`curl -H "Authorization: Bearer glm_..." \\
  "https://SEU-HOST/api/public/v1/messages?address=nome@mailhihi.com"

{ "address": "nome@mailhihi.com", "messages": [ { "id", "subject", "from", "date" } ] }`}</Code>
        </section>
      </article>
    </SiteLayout>
  );
}
