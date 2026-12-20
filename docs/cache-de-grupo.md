# Cache de metadados de grupo

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Cache interno de `groupMetadata`, **ligado por padrão** e já fiado no
`cachedGroupMetadata` que o Baileys oficial consulta antes de enviar
mensagem pra grupo (ele precisa da lista de participantes pra cifrar
pra cada um). Com o cache, a primeira mensagem de um grupo busca os
metadados no servidor e as seguintes reusam — até o grupo mudar ou o
TTL vencer.

Três cuidados embutidos:

- **Single-flight:** pedidos simultâneos pro mesmo grupo viram uma
  busca só; os outros esperam o mesmo resultado.
- **Invalidação por evento:** `groups.update` e
  `group-participants.update` derrubam a entrada daquele grupo na hora.
- **Teto + TTL:** LRU com no máximo `max` grupos (padrão 500) e
  validade de `ttlMs` (padrão 5 minutos).

## Por que existe (dor)

No oficial, o `cachedGroupMetadata` padrão retorna `undefined` e não
há cache interno: **toda mensagem de grupo faz uma consulta (IQ) ao
vivo** antes de enviar. Em bot com vários grupos ativos isso bate no
limite do servidor — o famoso `rate-overlimit` — e o envio começa a
falhar justamente na hora do pico. É a dor nº 1 de quem roda bot de
grupo, e a correção que todo mundo reimplementa (geralmente sem
single-flight e sem invalidação, o que troca um problema por outro:
metadado velho, participante que saiu continuando a receber chave).

Aqui vem ligado, com invalidação pelos eventos oficiais.

## Como usar

Nada pra fazer: é o padrão. Exemplo — exige conexão real (WhatsApp)
pra buscar metadado de verdade:

```js
import makeWASocket from 'baileys-protox';

const sock = makeWASocket({ auth: state });
// Enviar pra grupo já usa o cache; você não chama nada.
await sock.sendMessage('123456789@g.us', { text: 'oi' });
```

Ajustando teto e TTL:

```js
const sock = makeWASocket(
  { auth: state },
  { groupCache: { max: 1000, ttlMs: 10 * 60_000 } }
);
```

### Seu próprio `cachedGroupMetadata` manda

Se você já tem um cache seu (Redis, banco, outro processo) e passa
`cachedGroupMetadata` na config oficial, ele tem **prioridade**: o
fork consulta o seu callback primeiro e só busca/cacheia se ele
retornar vazio (`undefined`/`null`).

```js
const sock = makeWASocket(
  {
    auth: state,
    cachedGroupMetadata: async (jid) => meuCache.get(jid) // vence
  },
  {} // groupCache continua ligado como reserva
);
```

### Acesso direto: `sock.fork.groupCache`

Pra inspecionar ou forçar invalidação (ex.: seu bot sabe que o grupo
mudou por outro caminho):

| Método | O que faz |
|---|---|
| `await sock.fork.groupCache.get(jid)` | metadado do cache ou busca (single-flight); `undefined` se não houver como buscar |
| `sock.fork.groupCache.set(jid, meta)` | guarda um metadado que você já tem |
| `sock.fork.groupCache.invalidate(jid)` | derruba a entrada de um grupo |
| `sock.fork.groupCache.clear()` | limpa tudo |
| `sock.fork.groupCache.size` | quantos grupos estão cacheados agora |

A classe solta também é exportada: `GroupMetadataCache`
(`new GroupMetadataCache({ max, ttlMs, userCallback })`, com
`bindFetch(fn)` pra ligar a busca), pra quem monta o socket na mão.

## Opções

Em `groupCache: { ... }` no segundo argumento do `makeWASocket`:

| Opção | Padrão | O que faz |
|---|---|---|
| `max` | `500` | Teto de grupos no cache (LRU: sai o menos usado recentemente) |
| `ttlMs` | `300000` (5 min) | Validade de cada entrada; depois disso, busca de novo |

## Se não configurar

Cache ligado com os padrões acima. Pra desligar e voltar ao
comportamento oficial (consulta ao vivo por mensagem, ou só o seu
callback):

```js
const sock = makeWASocket({ auth: state }, { groupCache: false });
```

Com `groupCache: false`, o fork não instala `cachedGroupMetadata`
nenhum — se você passou o seu na config oficial, ele continua valendo
sozinho; `sock.fork.groupCache` fica `null`.

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `rate-overlimit` ao enviar pra grupo | cache desligado, ou muitos grupos distintos estourando o teto/TTL e buscando toda hora | confira se `groupCache` não está `false`; suba `max` se você tem mais de 500 grupos ativos |
| Participante novo não recebe / quem saiu continua recebendo | metadado velho: mudança não gerou evento que chegou até você, e o TTL ainda não venceu | `sock.fork.groupCache.invalidate(jid)` no seu fluxo, ou TTL menor |
| Assunto/descrição do grupo desatualizados no bot | mesmo motivo: cache servindo até invalidar/TTL | idem; não trate o cache como fonte da verdade pra exibição |
| Memória crescendo | teto alto demais pro seu painel | baixe `max`; cada entrada é o metadado completo do grupo |

Relacionado: [FAQ de erros](faq-de-erros.md) (rate-overlimit) e
[caches e tetos](caches-e-tetos.md) (os outros caches internos).

## Limites honestos

- **Dado pode ficar velho** entre a mudança no servidor e a
  invalidação/TTL: a invalidação depende dos eventos
  `groups.update`/`group-participants.update` chegarem; se a conexão
  estava caída na hora da mudança, quem corrige é o TTL (até 5 min no
  padrão). É o preço de não consultar ao vivo toda vez.
- O cache é **em memória, por processo**: reiniciou, esvaziou; duas
  instâncias não compartilham (e duas instâncias com a mesma sessão
  nem deveriam existir — ver 440 em [reconexão](reconexao.md)).
- Cache não elimina `rate-overlimit` de outras causas (envio em massa,
  consulta de perfil em loop): ele tira a consulta repetida de grupo,
  que é a causa mais comum.
- `get(jid)` sem socket ligado (antes do `bindFetch`, que o fork faz
  sozinho ao criar o socket) devolve `undefined` em vez de inventar
  metadado.
