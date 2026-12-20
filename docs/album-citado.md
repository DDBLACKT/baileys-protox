# Álbum citado

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um cache interno que indexa as mensagens de álbum que chegam ao bot e
permite recuperar as fotos/vídeos filhos quando alguém **cita (responde)**
o álbum. A consulta é `sock.getAlbumMessages({ remoteJid, id })` e o cache
em si fica exposto em `sock.fork.album` (uma instância de `AlbumCache`,
também exportada do pacote).

O cache vem **ligado por padrão** e é alimentado sozinho a partir dos
eventos `messages.upsert` e `messaging-history.set` do socket. Você não
precisa chamar nenhuma função de indexação no uso normal.

## Por que existe (dor)

Um álbum no WhatsApp **não carrega os filhos dentro dele**. O que chega é:

1. uma mensagem-cabeçalho (`albumMessage`) só com as contagens esperadas
   (`expectedImageCount` / `expectedVideoCount`); e
2. mensagens separadas (cada foto/vídeo), ligadas ao cabeçalho por
   `messageContextInfo.messageAssociation` do tipo `MEDIA_ALBUM` (valor `1`),
   com `parentMessageKey.id` apontando para o cabeçalho e `messageIndex`
   indicando a posição no álbum.

Quando o usuário responde citando o álbum, o quote (`quotedMessage`) vem
**vazio** — sem as fotos, sem os filhos. Sem um cache próprio, o bot não
tem como saber quais mídias faziam parte daquele álbum. É essa lacuna que
o cache preenche: ele guarda os filhos por `(chat, id do cabeçalho)` à
medida que chegam, e a consulta posterior devolve o que foi visto, com um
status honesto em vez de fingir que está tudo lá.

## Como usar

> Exemplo — exige conexão real com o WhatsApp para receber mensagens.
> Pressupõe um `sock` já criado com `makeWASocket` (ver
> [configuração geral](configuracao-geral.md)).

O id do cabeçalho citado vem do `stanzaId` do `contextInfo` da mensagem
que cita. Atenção: nem toda mensagem traz o `contextInfo` no mesmo lugar —
em texto ele fica em `extendedTextMessage.contextInfo`; em legenda de
mídia, dentro da própria mensagem de mídia (ex.:
`imageMessage.contextInfo`). Pegue de onde a sua mensagem tiver:

```js
sock.ev.on('messages.upsert', async ({ messages }) => {
  for (const msg of messages) {
    if (msg.key.fromMe) continue;
    const texto = msg.message?.conversation
      || msg.message?.extendedTextMessage?.text || '';
    if (texto !== '!album') continue;

    // stanzaId = id da mensagem citada (o cabeçalho do álbum)
    const quotedId = msg.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (!quotedId) {
      await sock.sendMessage(msg.key.remoteJid, {
        text: 'Cite um álbum pra eu listar as mídias dele.'
      });
      continue;
    }

    const album = sock.getAlbumMessages({
      remoteJid: msg.key.remoteJid, // mesmo chat do álbum
      id: quotedId
    });

    if (album.status === 'complete' || album.status === 'partial') {
      await sock.sendMessage(msg.key.remoteJid, {
        text: `Álbum: ${album.received} de ${album.expected ?? '?'} mídia(s) (${album.status}).`
      });
      // album.messages: mensagens filhas, já na ordem do álbum.
      // Baixar a mídia de cada uma é com você (downloadMediaMessage do oficial);
      // o cache guarda só a mensagem como chegou, não baixa nada sozinho.
    } else {
      await sock.sendMessage(msg.key.remoteJid, {
        text: 'Não vi esse álbum desde que liguei, ou ele já expirou do cache.'
      });
    }
  }
});
```

Detalhes do comportamento:

- **Ordem**: os filhos voltam ordenados pelo `messageIndex` da associação;
  quando algum filho não traz `messageIndex`, o desempate é a ordem de
  chegada.
- **Dedup**: filho repetido (mesmo `key.id`, ex.: reentrega ou history
  repetindo o que já veio ao vivo) conta uma vez só — a primeira cópia
  indexada é a que fica.
- **Filho antes do pai**: se um filho chega antes do cabeçalho (ou o
  cabeçalho nunca chega), o registro é criado mesmo assim a partir do
  `parentMessageKey`; nesse caso `expected` volta `null` (contagens
  desconhecidas) e o status é `complete` se houver ao menos um filho.
- O cache guarda a mensagem **como chegou** (metadado, incluindo
  `mediaKey` quando presente). Ele **não baixa mídia** — baixar continua
  sendo decisão e código seus.

## Opções ou retorno

### Retorno de `sock.getAlbumMessages({ remoteJid, id })`

| Campo | Tipo | Significado |
|---|---|---|
| `status` | `'complete' \| 'partial' \| 'not-found' \| 'expired'` | Ver tabela abaixo |
| `messages` | `Array` | Mensagens filhas indexadas, ordenadas (vazio se nada) |
| `expected` | `number \| null` | `expectedImageCount + expectedVideoCount` do cabeçalho; `null` se o cabeçalho (ou as contagens) nunca foi visto, e também em `not-found`/`expired` |
| `received` | `number` | Quantos filhos estão no cache (`messages.length`) |

| `status` | Quando |
|---|---|
| `complete` | Filhos recebidos ≥ esperado; ou, sem contagem conhecida, há ao menos 1 filho |
| `partial` | Álbum conhecido, mas filhos recebidos < esperado (inclui 0 filho com cabeçalho visto) |
| `not-found` | Nenhum registro para esse `(remoteJid, id)` — ou `remoteJid`/`id` faltando na consulta |
| `expired` | O registro existia, mas passou do TTL; ele é removido nessa consulta |

### Opções (segundo argumento do `makeWASocket`)

```js
const sock = makeWASocket({ auth: state }, {
  album: { maxAlbums: 200, maxChildrenPerAlbum: 60, ttlMs: 24 * 60 * 60_000 }
});
```

| Opção | Padrão | Significado |
|---|---|---|
| `album.maxAlbums` | `200` | Teto de álbuns guardados; ao passar, sai o menos recentemente tocado (LRU) |
| `album.maxChildrenPerAlbum` | `60` | Teto de filhos por álbum; filho além do teto é descartado em silêncio |
| `album.ttlMs` | `86400000` (24 h) | Vida do registro; **renova** a cada mensagem do álbum indexada (cabeçalho ou filho) |
| `album: false` | — | Desliga o cache (ver abaixo) |

`sock.fork.album` expõe a instância (`AlbumCache`) — útil pra inspecionar
`sock.fork.album.size` (quantos álbuns), chamar `clear()` ou indexar
manualmente com `indexMessage(msg)` / `indexMessages(messages)` se você
recebe mensagens por outro caminho. No uso normal, nada disso é necessário.

## Se não configurar

Nada muda: o cache já vem ligado com os padrões da tabela acima. É o
comportamento pensado pra quem não quer pensar nisso.

Se você desligar com `{ album: false }`, `sock.fork.album` vira `null` e
`sock.getAlbumMessages(...)` continua existindo, mas responde sempre
`{ status: 'not-found', messages: [], expected: null, received: 0 }` —
não quebra código que já chama a função, só nunca encontra nada.

## Erros comuns

- **Consultar com o `remoteJid` errado.** A chave é `(chat, id)`: álbum de
  um grupo consultado com o JID de outro chat (ou do privado) volta
  `not-found`, mesmo com o id certo. Álbum citado em outro chat
  (encaminhado/citado cross-chat) **não** é resolvido.
- **Usar o id da mensagem que cita em vez do `stanzaId`.** O `id` da
  consulta é o do cabeçalho citado (`contextInfo.stanzaId`), não o
  `msg.key.id` de quem citou.
- **Esperar `complete` sempre.** Se o bot estava desligado quando parte
  dos filhos chegou e o history não trouxe todos, o status é `partial` —
  trate `partial` como "tenho isto aqui", não como erro.
- **Achar que `messages` já vem com a mídia baixada.** Vem a mensagem
  original; o download é seu, e pode falhar se a mídia já expirou no
  servidor.
- **Subir `maxChildrenPerAlbum` achando que resolve álbum gigante sem
  custo.** Cada filho guardado é memória; os tetos existem por isso (ver
  [caches e tetos](caches-e-tetos.md)).

## Limites honestos

- **Só álbum visto desde que o bot ligou** (ao vivo ou via
  `messaging-history.set`). Álbum antigo, de antes da sessão, que o
  history não trouxe: `not-found`. Não há busca retroativa no servidor.
- **Cross-chat não resolve**: a indexação é por chat de origem.
- **TTL e tetos são reais**: passou de 24 h sem nova mensagem do álbum
  (ou do teto LRU), o registro some e a resposta vira `expired` (na
  primeira consulta após vencer) ou `not-found` (depois de removido, ou
  se saiu pelo LRU).
- **Mídia não baixa sozinha** e o cache não garante que ela ainda exista
  no servidor quando você for baixar.
- `complete` sem contagem conhecida significa apenas "há filhos", não
  "estão todos" — sem o cabeçalho, o fork não sabe o total e não inventa.
