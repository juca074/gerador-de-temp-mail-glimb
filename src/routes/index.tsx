import { createFileRoute } from "@tanstack/react-router";
import Home from "@/pages/Index";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Glimb Mail — Sua próxima conexão começa aqui" },
      {
        name: "description",
        content:
          "Crie um e-mail temporário em segundos e receba o que importa. Um novo endereço para cada possibilidade da sua operação Glimb.",
      },
      { property: "og:title", content: "Glimb Mail — Sua próxima conexão começa aqui" },
      {
        property: "og:description",
        content:
          "Crie um e-mail temporário em segundos, copie, atualize e leia mensagens com segurança.",
      },
    ],
  }),
  component: Home,
});
