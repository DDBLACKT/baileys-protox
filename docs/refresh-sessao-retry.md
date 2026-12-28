# Refresh de sessão (retry que não entrega)

Na base 7.3.x há um relato com reprodução
([WhiskeySockets/Baileys#3556](https://github.com/WhiskeySockets/Baileys/issues/3556),
28/12/2026): a mensagem é confirmada pelo servidor, o destinatário
pede retry, a base reenvia com a sessão existente e nada chega — sem
recibo e sem resposta, até timeout. Na 7.2.4 o mesmo destinatário
funcionava. Nos testes do relator, forçar a atualização da sessão
antes do envio recuperou a entrega.

Isto é um **workaround opt-in**, não a correção do núcleo (essa é do
upstream e deve vir na 7.4.0). Nada roda sozinho: se o seu bot bateu
nesse sintoma (mensagem "some" pra um destinatário específico, em
especial endereçado por `@lid`), chame antes de reenviar:

```js
await sock.fork.refreshSession(destinatarioJid);
await sock.sendMessage(destinatarioJid, { text: 'oi' });
```

## Freios

- **Cooldown de 60 s por destinatário**: chamar de novo dentro da
  janela retorna `{ refreshed: false, reason: 'cooldown', retryInMs }`
  sem buscar prekey outra vez. `{ force: true }` ignora o freio.
- **Single-flight**: chamadas simultâneas pro mesmo JID dividem a
  mesma busca.
- Retorna `{ refreshed: true, ok }` quando forçou de verdade.
- JID precisa ser completo (com `@`); socket sem `assertSessions`
  lança erro claro em vez de fingir que fez.

## Limites honestos

- Não usar em toda mensagem: refresh forçado é busca de prekey no
  servidor; em massa vira custo e ruído. Use no caminho de
  recuperação (retry/timeout de entrega), não no envio normal.
- Não prova nada sobre a causa do retry inicial; se o upstream
  corrigir na 7.4.0, este helper vira desnecessário e sai.
- Testado aqui com socket simulado; a recuperação real foi provada
  pelo relator da issue, não por este fork.
