# Canal por link e mensagens duplicadas

[← Índice da documentação](README.md) · [README principal](../README.md)

## Canal (newsletter) por link

A comunidade relatou no Baileys oficial
([WhiskeySockets/Baileys#3174](https://github.com/WhiskeySockets/Baileys/issues/3174),
7.2.3) que `newsletterMetadata('invite', codigo)` retorna `null` pro
código longo de `whatsapp.com/channel/<codigo>`, mesmo o dado existindo.
O workaround mostrado na issue é a query MEX manual, lendo o JID do
resultado em JSON ou binário.

No Protox:

```js
const jid = await sock.fork.resolveChannelJid('https://whatsapp.com/channel/0029...');
// '120363...@newsletter' ou null
```

Ele tenta o método oficial primeiro e só cai pro MEX manual se voltar
`null`. Sem o `query_id` conhecido (export `QueryIds` do oficial), ele
não chuta: retorna `null`. Limite honesto: testado localmente com socket
simulado; a resposta real do servidor só o uso real prova. Sob identidade
Android a resposta MEX pode vir em binário Argo (PR #3161 do oficial,
ainda aberto) — o resolvedor procura o JID também no binário, mas não
decodifica Argo inteiro.

## Mensagens duplicadas (reentrega)

Reentregas podem duplicar `messages.upsert`
([#2123](https://github.com/WhiskeySockets/Baileys/issues/2123); PR
#3116 tenta derrubar antes do upsert, ainda aberto). Na camada do fork
não dá pra interceptar o evento dos seus listeners com segurança, então
o filtro é explícito:

```js
sock.ev.on('messages.upsert', ({ messages }) => {
  for (const msg of sock.fork.seenMessages.filter(messages)) {
    // processa só as novas
  }
});
```

Chave = chat + participante + id, com teto (2000) e TTL (10 min).
