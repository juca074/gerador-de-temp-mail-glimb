# Trabalho atual
- [x] Guardar domínios validados e recuperar a última lista em falhas temporárias.
- [x] Limitar espera e remover dependências entre requisições concorrentes.
- [x] Testar demora, indisponibilidade, recuperação e páginas existentes, sem publicar.

# Domínio próprio glimbmail.app
- [x] Guardar no Glimb Mail as mensagens recebidas em @glimbmail.app (7 dias, 50 por caixa).
- [x] Endereço de entrada que só aceita e-mails assinados pelo nosso Worker do Cloudflare.
- [x] Site e API atual leem @glimbmail.app do nosso banco e listam o domínio (caixas abertas, por decisão do usuário).
- [x] API Glimb Mail no mesmo formato da API do MailHiHi (`/api/domain_list`, `/messages`).
- [x] Cloudflare: recebimento ativo só na zona glimbmail.app, Worker novo `glimbmail-receiver`, regra pega-tudo, DMARC.
- [ ] Publicar o site: sem isso os e-mails reais não chegam e a API nova não existe no endereço publicado. Aguarda autorização do usuário.
- [ ] Depois de publicar: enviar um e-mail real para um endereço @glimbmail.app e conferir a chegada.

# Atualização rápida @glimbmail.app
- [x] Caixa @glimbmail.app verificada a cada 1 s por 15 min após ativar/reativar; depois 10 s. Outros domínios seguem em 10 s.
- [x] Trecho do ritmo entregue para o prompt do outro painel.
- [x] Parar consultas automáticas de @glimbmail.app após 30 minutos; permitir reativação manual e verificar o limite.
