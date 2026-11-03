import { createFileRoute } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site-layout";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — Glimb Mail" },
      { name: "description", content: "Como o Glimb Mail trata seus dados." },
      { property: "og:title", content: "Política de Privacidade — Glimb Mail" },
      { property: "og:description", content: "Como o Glimb Mail trata seus dados." },
    ],
  }),
  component: () => (
    <SiteLayout>
      <article className="prose-legal mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-4xl font-bold">Política de Privacidade</h1>
        <h2>Caixa temporária</h2>
        <p>
          O endereço escolhido fica salvo apenas no seu navegador. As mensagens são consultadas no
          provedor de e-mail temporário e não são armazenadas por nós.
        </p>
        <h2>Conta</h2>
        <p>
          Para contas, guardamos seu e-mail de acesso, o nome e o resumo criptográfico (SHA-256) das
          chaves de API — nunca a chave em texto puro — e a contagem mensal de chamadas.
        </p>
        <h2>Preferências</h2>
        <p>A escolha de tema claro/escuro é guardada localmente no seu navegador.</p>
      </article>
    </SiteLayout>
  ),
});
