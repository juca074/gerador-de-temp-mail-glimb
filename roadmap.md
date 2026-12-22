# Trabalho atual
- [x] Guardar domínios validados e recuperar a última lista em falhas temporárias.
- [x] Limitar espera e remover dependências entre requisições concorrentes.
- [x] Testar demora, indisponibilidade, recuperação e páginas existentes, sem publicar.

# Domínio próprio glimbmail.app
- [ ] Guardar no Glimb Mail as mensagens recebidas em @glimbmail.app (tabela, limpeza, acesso restrito).
- [ ] Endereço de entrada protegido por segredo para receber os e-mails do Cloudflare.
- [ ] API atual passa a ler @glimbmail.app do nosso banco e a listar o domínio.
- [ ] API Glimb Mail no mesmo formato da API do MailHiHi, para uso em outro painel.
- [ ] Cloudflare: ativar recebimento só na zona glimbmail.app e criar o Worker novo, sem tocar nos existentes.
- [ ] Testar ponta a ponta. Publicação depende de autorização do usuário.
