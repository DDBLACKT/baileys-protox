# Caches e tetos de memória

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Todos os caches internos que o Baileys oficial deixa **sem teto de itens**
ganham, neste fork, um cache LRU (least recently used) com teto de itens e
TTL, ligados por padrão. Quando o teto é atingido, o item menos usado
recentemente sai pra dar lugar ao novo — a memória para de crescer sem
limite.

A peça por baixo é um `LruCache` próprio, sem dependência externa, adaptado
pro formato `CacheStore` que o oficial espera (`get`/`set`/`del`/`flushAll`).
Os dois são exportados pra você usar nos seus próprios caches também.

## Por que existe (dor)

Bot movimentado roda dias sem reiniciar. No oficial, vários caches internos
têm só TTL (tempo de vida) ou nem isso — sem teto de quantidade. Num bot em
muitos grupos, cada mensagem, retry, device e mídia deixa uma entrada; o
processo vai inchando até o painel matar por memória (OOM) ou o Termux
fechar o processo. O sintoma clássico é "o bot fica lento e cai depois de
alguns dias, reiniciar resolve" — e ninguém liga isso a cache sem teto.

TTL sozinho não resolve: se entram 10 mil itens dentro da janela do TTL,
ficam os 10 mil. Teto de itens é o que garante o limite superior de memória.

### Os caches e seus padrões

Conferido em `src/config.js` — estes são os valores reais que o fork injeta
quando você não passa o cache:

| Cache (config do socket) | Teto (`max`) | TTL | Pra que serve no oficial |
| --- | --- | --- | --- |
| `msgRetryCounterCache` | 1000 | 1 hora | Contadores de retry de mensagem |
| `userDevicesCache` | 1000 | 5 minutos | Devices de cada usuário |
| `callOfferCache` | 200 | 5 minutos | Ofertas de chamada recebidas |
| `placeholderResendCache` | 1000 | 1 hora | Reenvio de placeholder de mensagem |
| `mediaCache` | 200 | 1 hora | Metadado de mídia |
| `scheduledMessageCache` | 1000 | 30 dias | Mensagens agendadas |

Desde a base 7.3.0 as entradas do `userDevicesCache` passaram a ser chaveadas
pelo JID completo da conta (ex.: `5511999999999@s.whatsapp.net`) em vez do
número puro (#3203); entradas antigas são ignoradas e buscadas de novo.
Quem lê/apaga esse cache na mão deve usar a chave nova — o teto LRU do
fork não muda, porque a chave é opaca pra ele.

Detalhe importante: `forkOpts.caches.max` muda o teto de **todos** os seis
caches. Sem ele, os quatro principais ficam em 1000 e `callOfferCache`/
`mediaCache` em 200; definindo `caches.max`, os seis usam esse valor. Pra
um valor diferente num cache só, passe o cache pronto na config (abaixo).

## Como usar

Nada a fazer: os tetos já vêm ligados. Pra ajustar o teto geral:

```js
import makeWASocket from 'baileys-protox';

// exemplo — exige conexão real
const sock = makeWASocket(
  { auth: meuAuthState },
  { caches: { max: 3000 } } // bot grande: teto maior nos 6 caches
);
```

Cache seu sempre vence, cache a cache: se você passar qualquer um deles na
config do socket, o fork usa o seu naquele e mantém os padrões nos outros.

```js
import makeWASocket, { makeCacheStore } from 'baileys-protox';

// exemplo — exige conexão real
const sock = makeWASocket({
  auth: meuAuthState,
  // seu teto/TTL só neste cache; os demais seguem o padrão do fork
  mediaCache: makeCacheStore({ max: 500, ttlMs: 30 * 60_000 })
});
```

E os utilitários avulsos, pro seu próprio código:

```js
import { LruCache, makeCacheStore } from 'baileys-protox';

const cache = new LruCache({ max: 500, ttlMs: 5 * 60_000 });
cache.set('chave', { qualquer: 'valor' });
cache.get('chave');    // valor, ou undefined se expirou/foi expulso
cache.has('chave');    // true/false (conta como uso: renova a posição LRU)
cache.delete('chave'); // remove uma chave
cache.keys();          // chaves atuais, da menos pra mais recente
cache.size;            // quantos itens tem agora
cache.clear();         // esvazia tudo

// Formato CacheStore (o que o Baileys espera nos caches dele):
const store = makeCacheStore({ max: 500, ttlMs: 5 * 60_000 });
store.set('chave', 123); // retorna true
store.get('chave');      // 123
store.del('chave');
store.flushAll();        // esvazia
store.close();           // também esvazia (não há recurso externo pra fechar)
```

Comportamento do `LruCache`: `get` move o item pro fim da fila (mais
recente), então quem é usado com frequência não é expulso. TTL é preguiçoso:
o item expirado só sai quando alguém tenta ler a chave — não há timer
varrendo o cache. `ttlMs: 0` (padrão do `LruCache` avulso) significa sem
expiração, só teto. `max` precisa ser inteiro ≥ 1, senão o construtor lança
erro.

## Opções

| Opção | Onde | Padrão | O que faz |
| --- | --- | --- | --- |
| `caches.max` | opções do fork (2º argumento) | `1000` (200 em `callOfferCache`/`mediaCache`) | Teto de todos os seis caches internos. Definindo, os seis usam esse valor. |
| `msgRetryCounterCache` etc. | config do socket (1º argumento) | cache LRU do fork (tabela acima) | Cache seu vence naquele item; os outros seguem o padrão. |
| `max` | `new LruCache({ max })` / `makeCacheStore({ max })` | `500` | Teto de itens. Inteiro ≥ 1. |
| `ttlMs` | `new LruCache({ ttlMs })` / `makeCacheStore({ ttlMs })` | `0` (sem expiração) | Tempo de vida de cada item, em ms. |

Exportados do pacote: `LruCache`, `makeCacheStore`. O `makeCacheStore`
também expõe `_lru` (o `LruCache` interno) pra inspeção, mas isso é detalhe
interno — não monte lógica em cima dele.

### Como dimensionar

- **Bot pequeno/Termux, poucos grupos:** o padrão (1000) já é folgado; se a
  memória é muito apertada, `{ caches: { max: 300 } }` corta o pior caso sem
  mudar comportamento visível na maioria dos casos.
- **Bot em muitos grupos movimentados:** subir pra 3000–5000 reduz expulsão
  de item ainda útil (retry/device), ao custo de mais RAM no pior caso.
- Regra prática: teto é **limite superior**, não consumo fixo. Cache com teto
  5000 e 200 itens usa memória de 200 itens. Dimensione pelo pior caso que
  você aceita, não pelo uso médio.
- Se um cache específico é o problema, ajuste só ele passando o seu
  `makeCacheStore` na config, em vez de subir o teto geral.

## Se não configurar

Os seis caches nascem com teto e TTL da tabela. Você não precisa saber que
eles existem — é proteção invisível. O comportamento visível é só este: a
memória tem um teto previsível em vez de crescer até o painel matar o
processo.

## Erros comuns

- **"`mediaCache`/`callOfferCache` estão em 200, não em 1000."** É o padrão
  dos dois sem `caches.max`. Definindo `caches.max`, os seis caches usam
  esse valor; pra um valor só num deles, passe o cache pronto na config.
- **"Passei meu cache e perdi os outros padrões."** Não perde: a substituição
  é cache a cache. Só o que você passou é seu.
- **"Item sumiu do meu `LruCache` antes do TTL."** Foi expulso pelo teto
  (era o menos recente). Suba o `max` ou aceite: LRU é exatamente esse
  compromisso.
- **"`get` retornou `undefined` mas eu gravei."** Expirou pelo TTL ou foi
  expulso. Os dois casos são indistinguíveis pelo retorno — trate
  `undefined` como "não tem" e recalcule/busque de novo.
- **Confundir com os outros caches do fork:** cache de metadado de grupo e o
  store de mensagens têm páginas próprias —
  [cache de grupo](cache-de-grupo.md) e [store e getMessage](store-getmessage.md).

## Limites honestos

- **Teto de itens não é teto de bytes.** Um item pode ser grande (metadado de
  mídia, por exemplo); 1000 itens grandes pesam mais que 1000 pequenos. O
  teto limita a quantidade, que é o que crescia sem limite — não promete um
  número exato de MB.
- **`scheduledMessageCache` é em memória:** mensagem agendada some no
  restart do processo. O TTL de 30 dias não muda isso — se agendamento
  precisa sobreviver a restart, persista por fora.
- **Expulsão pode custar uma busca nova.** Item expulso e pedido de novo
  significa refazer o trabalho (buscar devices, por exemplo). É o preço do
  teto; teto muito baixo em bot movimentado vira tráfego extra.
- **TTL preguiçoso:** item expirado continua ocupando lugar até ser lido ou
  expulso pelo teto. Não há limpeza periódica em segundo plano.
- Os caches continuam sendo os do oficial em função — o fork só troca o
  armazenamento por um com teto. Nada aqui muda protocolo nem promete
  qualquer coisa sobre restrição de conta.

Veja também: [configuração geral](configuracao-geral.md),
[cache de grupo](cache-de-grupo.md), [migração do oficial](migracao-do-oficial.md).
