# Glimb Mail

Crie um projeto independente chamado Glimb Mail neste espaço de trabalho SITE CLIMB, como segundo projeto junto do Glimb - site. É a migração do nosso app existente https://glimb-mail.contingenciaproads.chatgpt.site — preserve o visual premium azul/ciano, marca Glimb, língua pt-BR e tema CLARO padrão com alternância para escuro persistida. Construa a estrutura funcional de e-mail temporário: gerar endereço com domínio da API MailHiHi, copiar, regenerar, atualizar caixa, visualizar mensagem HTML sanitizada em iframe isolado. Rotas /, /conta, /docs, /privacidade, /termos. Área da conta com login real, chaves API seguras (mostrar segredo só ao criar, guardar SHA256), uso mensal 1000 chamadas, rate limit 60/min, até 3 chaves e 1 domínio no plano Free. Backend seguro suportado pela Lovable, isolamento entre contas. Não confie em headers de identidade enviados pelo cliente e não use autenticação ChatGPT/Sites. Pro/Business sem checkout ativo e domínios próprios sem afirmar recebimento de e-mail até existir infraestrutura. Não invente mensagens nem dados de usuários; estados vazios honestos. Primeiro crie a base; vamos sincronizar nosso código original pelo GitHub depois para preservar todos os detalhes. Não publique ainda.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ee7bbeec-76f2-481c-b9b3-0e46ef5bb8db).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
