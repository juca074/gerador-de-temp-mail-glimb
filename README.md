# Glimb Mail

E-mail temporário da Glimb, com caixa pública, endereços salvos no navegador e área da conta para chaves de API, consumo e domínios.

- [Projeto Lovable](https://lovable.dev/projects/ee7bbeec-76f2-481c-b9b3-0e46ef5bb8db)
- [Repositório GitHub](https://github.com/juca074/glimb-mail)
- Workspace Lovable: **SITE CLIMB**, junto do projeto **Glimb - site**.

Commits na branch `main` são sincronizados com a Lovable. Após conferir a prévia, publique a atualização pelo editor. Preserve o histórico: não use force push na branch conectada.

## Desenvolvimento

Node.js 22 ou superior:

```sh
npm ci
npm run dev
npm run build
npm test
npm run lint
```

O app usa React e TanStack Start com hospedagem Lovable Cloud. A Lovable gerencia a autenticação Supabase e as variáveis de ambiente do backend. Os clientes públicos usam `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`; as Server Functions usam `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e, somente no servidor, `SUPABASE_SERVICE_ROLE_KEY`. Nunca exponha a service role no frontend.

## Tema e identidade visual

O tema **claro é o padrão**, inclusive no HTML renderizado no servidor e antes da hidratação. O usuário pode ativar o modo escuro; a preferência válida é guardada neste navegador em `glimb:theme`. Logo e favicon acompanham a escolha em todas as páginas.

## Caixa pública e API

O backend consulta o MailHiHi e valida os domínios contra a lista real do provedor. As caixas públicas podem ser consultadas por quem souber o endereço. Mensagens não são armazenadas no banco da Glimb. O HTML passa por sanitização no servidor, DOMPurify no navegador e um iframe sem scripts, com CSP restrita.

- `GET /api/domains` e `POST /api/mail`: caixa pública.
- `GET /api/v1/domains` e `POST /api/v1/mail`: integração com `Authorization: Bearer SUA_CHAVE_GLIMB`.
- Aliases compatíveis: `GET /api/public/v1/domains` e `GET /api/public/v1/messages?address=...`.
- Detalhes, exemplos e tratamento de erros em `/conta?tab=documentacao` e `/docs`.

Plano Free: 1.000 chamadas por mês, 60 por minuto compartilhadas entre as chaves da conta, até três chaves ativas e um domínio. A chave completa aparece apenas ao criar; o banco guarda SHA-256. RLS isola os dados e RPCs transacionais aplicam os limites.

## Banco e limites atuais

O esquema está em `drizzle/schema.ts`; as migrações estão em `drizzle/migrations/`. A migração `0001_account_parity_and_security.sql` acrescenta a verificação TXT, a visibilidade dos domínios e as proteções das chaves/cotas. Aplique-a no banco Lovable antes de usar a área da conta desta versão.

Verificar um domínio confirma sua propriedade. O recebimento de e-mails em domínio próprio ainda depende de provedor e registros MX. Os planos Pro e Business estão em preparação, sem checkout ativo.

Esta versão migra o código e o visual do projeto original no Sites. Não inclui exportação de usuários ou registros daquele banco; a autenticação desta hospedagem usa a conta da nova aplicação.
