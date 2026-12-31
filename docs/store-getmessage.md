# Store enxuto e `getMessage` ("aguardando esta mensagem")

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um store de mensagens **enxuto, ligado por padrão e já fiado no
`getMessage`** do socket. Ele indexa as mensagens que passam pelos
eventos `messages.upsert` e `messaging-history.set`, guardando só o
proto da mensagem (sem baixar mídia), com teto LRU. Quando o WhatsApp
pede reenvio de uma mensagem (retry de descriptografia), o oficial
chama `getMessage(key)` — e encontra a mensagem aqui.

Não é banco de conversa, não guarda histórico pra você consultar
depois, não baixa arquivo: é o mínimo pra retry funcionar.

## Por que existe (dor)

O oficial removeu o `makeInMemoryStore` na v7 e o `getMessage` padrão
é vazio. Resultado conhecido de todo bot: o contato vê **"aguardando
esta mensagem"** (ou a mensagem nunca descriptografa do outro lado)
porque, quando o aparelho pediu o reenvio, o bot não tinha a mensagem
pra reenviar. A correção manual é guardar mensagens e fiar o
`getMessage` — geralmente sem teto, vazando memória até o painel
matar o processo.

Aqui vem ligado, com teto, e sem você fiar nada.

## Como usar

Nada pra fazer: é o padrão. Exemplo — exige conexão real (WhatsApp)
pra mensagem de verdade circular:

```js
import makeWASocket from 'baileys-protox';

const sock = makeWASocket({ auth: state });
// messages.upsert / messaging-history.set já indexam sozinhos;
// o getMessage do socket já consulta o store.
```

Ajustando o teto:

```js
const sock = makeWASocket(
  { auth: state },
  { store: { maxMessages: 5000 } } // bot com muito movimento
);
```

### Seu próprio `getMessage` vira reserva

Se você já guarda mensagens (banco, arquivo) e passa `getMessage` na
config oficial, ele continua valendo como **reserva**: o fork consulta
o store primeiro e, se não achar, chama o seu.

```js
const sock = makeWASocket(
  {
    auth: state,
    getMessage: async (key) => meuBanco.buscar(key) // reserva
  },
  {}
);
```

### Regra do `fromMe`

O store só devolve a mensagem se o `fromMe` guardado bater com o
`fromMe` do pedido (regra da documentação oficial do `getMessage`):
pedido de mensagem enviada por você não recebe mensagem recebida com
o mesmo id, e vice-versa. Se o pedido não informa `fromMe`, devolve
o que tiver.

### Status pra pessoas selecionadas e o reenvio (desde a base 7.3.1)

Desde a base 7.3.1 o oficial confere se quem pediu o reenvio (retry) era
destinatário de verdade antes de reenviar grupo/status/reação
(GHSA-x2pr-g2wh-m7pq) — essa conferência é do oficial e vale também com o
store do fork, que só entrega o proto pro `getMessage`. Limite honesto
das notas oficiais: depois de reiniciar, o oficial não lembra quem
recebeu um status; o store do fork é em memória e também esvazia no
restart (nada pra reenviar). Se o **seu** `getMessage` reserva é
persistente e você manda status pra pessoas selecionadas, confira
`key.participant` (é o aparelho que está pedindo) antes de devolver a
mensagem.

### Acesso direto: `sock.fork.store`

| Método | O que faz |
|---|---|
| `sock.fork.store.indexMessage(msg)` | indexa uma mensagem manualmente; devolve `true`/`false` (sem `key.id`, `key.remoteJid` ou `message`, não indexa) |
| `sock.fork.store.indexMessages(msgs)` | indexa várias; devolve quantas entraram |
| `await sock.fork.store.getMessage(key)` | proto guardado ou `undefined` (respeita `fromMe`) |
| `sock.fork.store.size` | quantas mensagens estão guardadas agora |
| `sock.fork.store.clear()` | limpa tudo |

A classe solta também é exportada: `MessageStore`
(`new MessageStore({ maxMessages, ttlMs })`).

## Opções

Em `store: { ... }` no segundo argumento do `makeWASocket`:

| Opção | Padrão | O que faz |
|---|---|---|
| `maxMessages` | `1000` | Teto de mensagens guardadas (LRU: sai a menos usada recentemente) |
| `ttlMs` | `0` | Validade de cada entrada; `0` = sem expiração por tempo (só o teto remove) |

## Se não configurar

Store ligado com os padrões acima. Pra desligar e voltar ao oficial
(`getMessage` vazio, ou só o seu):

```js
const sock = makeWASocket({ auth: state }, { store: false });
```

Com `store: false`, o fork não instala `getMessage` nenhum — o seu,
se passou na config oficial, continua valendo sozinho;
`sock.fork.store` fica `null`. Sem store e sem `getMessage` seu, o
"aguardando esta mensagem" volta a ser questão de sorte.

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Contato vê "aguardando esta mensagem" | mensagem fora da janela guardada: teto pequeno pro seu volume, processo reiniciou, ou store desligado | suba `maxMessages`; confira se `store` não está `false`; pra sobreviver a restart, guarde você e passe seu `getMessage` como reserva |
| "Aguardando" só em mensagem antiga | ela saiu do LRU (passou de `maxMessages` mensagens depois dela) | teto maior ajuda, mas retry de mensagem muito antiga é limite do protocolo, não do store |
| Memória subindo sem parar | `maxMessages` alto demais, ou mensagem com proto grande (mídia embutida no proto, sem baixar o arquivo) | baixe o teto; o store guarda o proto como veio, não uma cópia enxuta |
| Retry não resolve mesmo com store | a mensagem nunca passou por `messages.upsert`/`messaging-history.set` neste processo (ex.: enviada por outro aparelho) | indexe manualmente com `indexMessage` se você a tiver; senão, não há o que reenviar |

Relacionado: [FAQ de erros](faq-de-erros.md) e
[caches e tetos](caches-e-tetos.md).

## Limites honestos

- **Some no restart.** É memória do processo: reiniciou o bot, o store
  começa vazio e só volta a ajudar nas mensagens novas (mais o que
  vier no `messaging-history.set`). Persistência é papel do seu
  `getMessage` reserva.
- **Não é banco de conversa:** sem busca por chat/texto/data, sem
  mídia baixada, sem garantia de retenção — o LRU descarta sem avisar.
  Se o seu bot precisa de histórico, guarde você, do seu jeito.
- Guarda só o proto (`message`) + `fromMe`/`participant` da chave; o
  resto do objeto da mensagem não fica.
- Teto é contagem de mensagens, não bytes: 1000 protos pequenos e
  1000 protos grandes pesam diferente na memória do painel.
