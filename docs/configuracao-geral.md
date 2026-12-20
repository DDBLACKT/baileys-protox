# Configuração geral

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

O fork é drop-in: `makeWASocket(configOficial, forkOpts)`. O **primeiro
argumento é a config do Baileys oficial**, igualzinha à que você já
usa (`auth`, `version`, `browser`, callbacks…). O **segundo argumento
são as opções do fork** — tudo opcional, porque o padrão certo já vem
ligado. O retorno é o socket oficial, acrescido de `sock.fork.*` e
`sock.getAlbumMessages(key)`.

```js
import makeWASocket from 'baileys-protox';

const sock = makeWASocket(
  { auth: state },              // config oficial
  { preset: 'panel-bot' }       // opções do fork
);
```

## Por que existe (dor)

O oficial já tem quase todos os mecanismos — o problema é o padrão vir
desligado, sem teto ou exigindo fiação manual, e cada bot copiar a
mesma receita (metade errada). A configuração geral existe pra você
ligar/desligar/ajustar cada peça em um lugar só, sem entrar no código
da biblioteca — e pra desligar qualquer peça e voltar ao comportamento
oficial quando quiser.

**Regra de ouro: o que o usuário definiu explicitamente sempre
vence.** O fork só preenche o que vinha desligado, sem teto ou
exigindo fiação. Se você definiu `logger`, cache, `reconnect`,
`cachedGroupMetadata`, `getMessage`, `autoConnect`… na config oficial,
é o seu que vale (nos dois callbacks, o seu entra na cadeia: ver
[cache de grupo](cache-de-grupo.md) e
[store/getMessage](store-getmessage.md)).

## Como usar

Exemplo — exige conexão real (WhatsApp) pra conectar de verdade:

```js
import makeWASocket, { printQrToTerminal } from 'baileys-protox';
import { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({
  dbPath: './sessao.sqlite', driver: 'node:sqlite'
});

const sock = makeWASocket(
  { auth: state },
  {
    preset: 'panel-bot',
    pairing: { method: 'qr', onQr: (qr) => printQrToTerminal(qr) },
    pacer: { minIntervalMs: 800 },
    onViewOnceUnavailable: ({ key }) =>
      console.log('view-once indisponível em', key.remoteJid)
  }
);

sock.ev.on('creds.update', saveCreds);
console.log(sock.fork.health());
```

### Merge profundo onde o oficial apaga o resto

Em duas opções o oficial faz merge raso: passar parcial apaga os
outros campos. Aqui o merge é profundo sobre estes padrões:

| Opção (config oficial) | Padrão do fork | Exemplo |
|---|---|---|
| `transactionOpts` | `{ maxCommitRetries: 10, delayBetweenTriesMs: 3000 }` | passar `{ maxCommitRetries: 3 }` resulta em `{ maxCommitRetries: 3, delayBetweenTriesMs: 3000 }` |
| `appStateMacVerification` | `{ patch: false, snapshot: false }` | passar `{ patch: true }` resulta em `{ patch: true, snapshot: false }` |

### `sock.fork.*`

| Membro | O que é |
|---|---|
| `sock.fork.groupCache` | cache de grupo ou `null` se desligado — [cache de grupo](cache-de-grupo.md) |
| `sock.fork.store` | store de mensagens ou `null` se desligado — [store/getMessage](store-getmessage.md) |
| `sock.fork.album` | cache de álbum ou `null` se desligado — [álbum citado](album-citado.md) |
| `sock.fork.lid` | resolvedor LID (`resolve`, `isSamePerson`…) — [resolvedor LID](resolvedor-lid.md) |
| `sock.fork.pacer` | pacer por chat ou `null` se não ligado — [pacer](pacer-fila-por-chat.md) |
| `sock.fork.pairing` | helper de pareamento ou `null` se não ligado — [pareamento](pareamento.md) |
| `sock.fork.sendInteractive(jid, content, options)` | envia interativo com o nó correto — [botões interativos](botoes-interativos.md) |
| `sock.fork.sendCtaUrl(jid, card, options)` | botão de link (`{ body, buttonText, url }`) — [botões interativos](botoes-interativos.md) |
| `sock.fork.updateProfilePicture(targetJid, buffer, opts)` | foto de perfil sem sharp/jimp — [foto de perfil](foto-de-perfil.md) |
| `sock.fork.makeProfileJpeg` / `makeThumbnailJpeg` | conversão de imagem pra JPEG no padrão aceito — [foto de perfil](foto-de-perfil.md) |
| `sock.fork.health()` | `{ connected, groupCacheSize, storeSize, albumCount }` |
| `sock.fork.unpace()` | desfaz o pacer (volta o `sendMessage` original); sem pacer, não faz nada |
| `sock.getAlbumMessages(key)` | álbum citado: `{ status, messages, expected, received }` — [álbum citado](album-citado.md) |

## Opções

Tabela completa de `forkOpts` (segundo argumento):

| Opção | Padrão | O que faz |
|---|---|---|
| `preset` | — | `'panel-bot'` liga o preset de bot de painel (opt-in); outro valor é ignorado. Ver [preset](preset-bot-de-painel.md) |
| `reconnect` | ligado | `false` desliga; objeto ajusta a política (`baseDelayMs`, `maxDelayMs`, `factor`, `jitterRatio`, `maxAttempts`, `immediateRestartAttempts`, `onFatal`). Ver [reconexão](reconexao.md) |
| `manualConnect` | `false` | `true`: você chama o primeiro `sock.connect()` |
| `groupCache` | ligado (`max: 500`, `ttlMs: 300000`) | `false` desliga; objeto ajusta. Ver [cache de grupo](cache-de-grupo.md) |
| `store` | ligado (`maxMessages: 1000`, `ttlMs: 0`) | `false` desliga; objeto ajusta. Ver [store/getMessage](store-getmessage.md) |
| `album` | ligado (`maxAlbums: 200`, `maxChildrenPerAlbum: 60`, `ttlMs: 86400000`) | `false` desliga; objeto ajusta. Ver [álbum citado](album-citado.md) |
| `pacer` | desligado | `true` liga com padrão (`minIntervalMs: 1000`, `maxQueuePerChat: 50`); objeto ajusta. Ver [pacer](pacer-fila-por-chat.md) |
| `pairing` | desligado | `true` liga com padrão (`method: 'qr'`); objeto configura método/número/código/callbacks. Ver [pareamento](pareamento.md) |
| `loggerLevel` | `'warn'` | Nível do logger seguro (`trace`…`silent`); ignorado se você passar `logger` na config oficial. Ver [logger seguro](logger-seguro.md) |
| `caches.max` | `1000` | Teto padrão dos caches internos do oficial que vêm sem teto de itens. Ver [caches e tetos](caches-e-tetos.md) |
| `onViewOnceUnavailable` | — | `(stub) => void` quando um view-once chega indisponível. Ver [view-once](view-once.md) |

Detalhes que a tabela não mostra:

- `caches.max` alimenta todos os seis caches internos
  (`msgRetryCounterCache`, `userDevicesCache`, `placeholderResendCache`,
  `scheduledMessageCache`, `callOfferCache` e `mediaCache`); sem ele,
  `callOfferCache`/`mediaCache` ficam em 200 e os demais em 1000. Se você
  passar qualquer um desses caches na config oficial, o seu vence.
- `preset: 'panel-bot'` é aplicado **antes** dos padrões do fork e
  nunca sobrescreve o que você definiu (ver
  [preset](preset-bot-de-painel.md)).
- `autoConnect: true` na config oficial desliga a reconexão embutida
  mesmo sem `reconnect: false` (modo compatível).

### Exports nomeados do pacote

Além do default `makeWASocket`:

| Export | Pra quê |
|---|---|
| `buildSocketConfig(userConfig, forkOpts)` | monta `{ config, groupCache, store, album }` sem criar socket |
| `attachForkFeatures(sock, peças)` | liga as peças num socket já criado |
| `LruCache`, `makeCacheStore` | cache LRU com teto/TTL e adaptador no formato dos caches do oficial |
| `createSafeLogger`, `redactString`, `redactValue` | logger com redação de número/JID/segredo — [logger seguro](logger-seguro.md) |
| `createReconnectPolicy`, `classifyDisconnect`, `FATAL_DISCONNECT_CODES` | política de reconexão solta — [reconexão](reconexao.md) |
| `GroupMetadataCache` | classe do cache de grupo |
| `MessageStore` | classe do store |
| `AlbumCache` | classe do cache de álbum |
| `detectViewOnceUnavailable` | detecta stub de view-once indisponível |
| `createLidResolver`, `jidType`, `normalizeJid`, `phoneFromPnJid` | LID honesto — [resolvedor LID](resolvedor-lid.md) |
| `resolveWaVersion`, `pickNewestVersion`, `compareVersion` | versão do WhatsApp Web que nunca regride — [versão](versao-whatsapp-web.md) |
| `panelBotPreset`, `isIgnoredBotJid` | preset solto — [preset](preset-bot-de-painel.md) |
| `ChatPacer`, `pacedSendMessage` | pacer solto — [pacer](pacer-fila-por-chat.md) |
| `updateProfilePicture`, `makeProfileJpeg`, `makeThumbnailJpeg` | foto sem sharp/jimp — [foto de perfil](foto-de-perfil.md) |
| `sendInteractive`, `ctaUrlContent`, `BIZ_NODE_V9` | interativo/botão — [botões interativos](botoes-interativos.md) |
| `createPairingHelper`, `normalizePairingConfig`, `normalizePairingPhoneNumber`, `formatPairingCode`, `validateCustomPairingCode`, `explainPairingError`, `printQrToTerminal`, `PairingError` | pareamento solto — [pareamento](pareamento.md) |

## Se não configurar

`makeWASocket({ auth: state })` já vem com: reconexão embutida, cache
de grupo, store fiado no `getMessage`, cache de álbum, logger seguro
em `warn` e tetos nos caches internos. Ficam desligados até você
pedir: `preset`, `pacer`, `pairing` e `onViewOnceUnavailable` — são os
que mudam comportamento visível ou imprimem no terminal.

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "Configurei e não mudou nada" | opção do fork posta no primeiro argumento (ou do oficial no segundo) | oficial no 1º, fork no 2º: `makeWASocket(configOficial, forkOpts)` |
| Meu `logger`/cache/`reconnect` foi ignorado | não foi: o seu vence por regra — confira se passou no 1º argumento | se quer o do fork, remova o seu da config oficial |
| Socket não conecta sozinho | `manualConnect: true`, ou `reconnect: false`/`autoConnect: true` mudando o fluxo | chame `sock.connect()`, ou tire o opt-out |
| `sock.fork.pairing`/`pacer` é `null` | são opt-in e você não ligou | passe `pairing: {...}` / `pacer: {...}` |
| TypeScript reclama de opção/export | tipos da fase atual são soltos de propósito (`index.d.ts` cobre `ForkOptions`, `PairingOptions` e parte dos exports) | use os nomes desta página; o runtime é a fonte da verdade |

## Limites honestos

- Não há validação de `forkOpts` além do pareamento: opção com nome
  errado é simplesmente ignorada (como no oficial). Confira o nome
  nesta tabela antes de caçar bug.
- Os tipos TypeScript são parciais nesta fase: `makeWASocket` retorna
  `any` e nem todo export tem declaração. JavaScript (ESM, Node 20+)
  é o caminho testado.
- "O usuário vence" tem duas cadeias, não substituição cega:
  `cachedGroupMetadata` seu tem prioridade sobre o cache, e
  `getMessage` seu é reserva depois do store.
