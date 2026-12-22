# Atualização rápida das caixas @glimbmail.app

## O que muda para você

- Ao criar ou reabrir um endereço `@glimbmail.app`, a caixa passa a verificar novas mensagens **a cada 1 segundo durante 15 minutos**.
- Passados os 15 minutos, volta ao ritmo de **10 segundos**.
- Os 15 minutos recomeçam quando o endereço é reativado: abrir de novo um endereço salvo, clicar em "Atualizar" ou religar a atualização automática.
- Os outros domínios (`mailhihi.com` e demais do MailHiHi) continuam em 10 segundos, porque dependem de um serviço externo que não aguenta consulta a cada segundo.
- O mesmo ritmo entra no prompt do outro painel.

## Como está hoje (conferido no código)

- A tela inicial verifica a caixa em um intervalo fixo de 10 segundos para qualquer domínio, e só enquanto a aba está visível.
- As caixas `@glimbmail.app` são lidas direto do nosso próprio banco, então consultar a cada segundo não depende do MailHiHi.
- O endereço `/messages` (formato MailHiHi, usado pelo outro painel) não exige chave e não conta no limite de chamadas. Os endereços com chave contam 60 chamadas por minuto e 1000 por mês, então não servem para consulta a cada segundo.

## Passos

1. Criar a regra de ritmo: 1 segundo para `@glimbmail.app` nos primeiros 15 minutos desde a última ativação, 10 segundos depois; sempre 10 segundos para os outros domínios.
2. Aplicar a regra na tela inicial:
   - guardar o momento da ativação ao criar, reabrir, atualizar manualmente ou religar a atualização automática;
   - durante a fase rápida, mostrar "Atualização ao vivo" no lugar da contagem "Atualizando em Ns", sem piscar o ícone de carregamento a cada segundo;
   - ao voltar para a aba depois de ela ficar escondida, verificar na hora;
   - manter a espera crescente quando houver falha, para não insistir a cada segundo em um erro.
3. Na fase rápida, pedir ao servidor só as mensagens mais novas que a última já mostrada, para cada verificação ser leve.
4. Atualizar o texto de ajuda "A caixa é atualizada a cada 10 segundos" para descrever os dois ritmos.
5. Adicionar um teste da regra (1 s dentro de 15 min, 10 s depois, 10 s para outros domínios) e conferir na prévia com uma caixa `@glimbmail.app` e uma `@mailhihi.com`.
6. Entregar o trecho novo do prompt do outro painel (abaixo).

## Trecho para acrescentar ao prompt do outro painel

```text
Ritmo de atualização da caixa, somente para endereços @glimbmail.app:

- Durante os primeiros 15 minutos depois que o endereço é criado ou reativado (reaberto, ou atualizado manualmente), consulte novas mensagens a cada 1 segundo.
- Depois de 15 minutos sem reativação, consulte a cada 10 segundos.
- Use para isso o endpoint sem chave POST https://glimb-mail.lovable.app/messages (campos username e domain). Envie também o campo update com a data/hora da mensagem mais recente já recebida (formato YYYY-MM-DD HH:MM:SS, UTC), para receber só o que for novo.
- Não use os endpoints com chave de API para essa consulta rápida: eles têm limite de 60 chamadas por minuto e 1000 por mês.
- Nunca dispare uma nova consulta enquanto a anterior ainda não respondeu. Em caso de erro, aguarde de forma crescente (no mínimo 15 segundos) antes de tentar de novo.
- Pause a consulta quando a tela não estiver visível e consulte imediatamente ao voltar.
- Mantenha o ritmo atual dos provedores HiHa e HiHi; não aplique a consulta de 1 segundo a eles.
```

## Detalhes técnicos

- `src/pages/Index.tsx`: trocar o uso fixo de `REFRESH_INTERVAL_SECONDS` por uma função pura `refreshIntervalSeconds(domain, activatedAt, now)`; novo `activatedAtRef`; o temporizador passa a rodar em passo menor que 1 s na fase rápida; ouvir `visibilitychange` para verificar ao voltar.
- A lista de domínios próprios hoje está em `src/lib/inbound-mail.server.ts` (`INBOUND_DOMAINS`), que o navegador não pode importar. Mover a constante para um arquivo compartilhado sem código de servidor e reimportá-la no arquivo de servidor.
- `/api/mail` aceita um campo opcional `since`, usado apenas para domínios próprios, repassado ao `readInboundMail(request, since)` que já existe; a tela junta as mensagens novas às já mostradas, sem duplicar por `id`.
- Sem mudança no banco, no Cloudflare nem no recebimento de e-mails.

## Limites honestos

- A velocidade vale a partir do momento em que o e-mail chega ao nosso banco; o tempo que o Facebook e o Cloudflare levam para entregar não é controlado por nós.
- Só aparece no endereço publicado depois de publicar, o que continua pendente e só será feito quando você pedir.

## Ideias opcionais

- Entrega realmente instantânea (sem consulta periódica), com o servidor avisando a tela quando o e-mail chega. Exige abrir um canal ao vivo para visitantes sem login, então fica como passo separado se 1 segundo não bastar.
