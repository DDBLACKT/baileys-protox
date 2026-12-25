# Logger seguro

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

É o logger que o fork liga **por padrão**, no nível `warn`, com redação
(mascaramento) de número de telefone, JID, token e segredo antes de qualquer
linha chegar ao terminal ou ao destino que você configurar.

Ele é compatível com o formato de logger que o Baileys espera
(`trace`/`debug`/`info`/`warn`/`error`/`fatal`/`child`), então entra no lugar
do logger oficial sem você precisar montar nada. Se você passar o seu próprio
`logger` na configuração do socket, o seu vence e o do fork nem é usado — ver
[configuração geral](configuracao-geral.md).

## Por que existe (dor)

O logger padrão do Baileys oficial é verboso e imprime número, JID e metadado
de conexão em texto puro — o próprio `SECURITY.md` do projeto oficial avisa
disso. Na prática, isso significa que um print de log colado num grupo, num
issue do GitHub ou num painel de hospedagem pode vazar o número do dono do
bot, números de quem conversou com ele e, em alguns caminhos, tokens.

A dor é dupla: log demais (ruído que esconde o erro de verdade) e log
perigoso (dado pessoal e segredo em texto puro). O padrão do fork ataca as
duas: só `warn` pra cima, e tudo que sai passa pela redação.

### O que é mascarado

A redação roda sobre strings e sobre objetos (recursivamente), antes de
emitir. O que ela cobre hoje, conferido em `src/logger.js`:

| Padrão | Exemplo antes (número fictício) | Depois |
| --- | --- | --- |
| JID de pessoa | `5500000001234@s.whatsapp.net` | `***1234@s.whatsapp.net` |
| JID com device | `5500000001234:12@s.whatsapp.net` | `***1234@s.whatsapp.net` |
| LID | `123456789012345@lid` | `***2345@lid` |
| JID de grupo | `120363000000000000@g.us` | `***0000@g.us` |
| Newsletter / broadcast / bot | `123456789012345@newsletter` | `***2345@newsletter` |
| Número solto longo (10 a 15 dígitos, com ou sem `+`) | `+5500000001234` | `***1234` |
| Segredo nomeado | `token=abc123`, `"apiKey": "abc123"`, `senha: abc123` | `token=***`, `"apiKey": "***"`, `senha: ***` |
| Bearer | `Authorization: Bearer abc.def-123` | `Authorization: Bearer ***` |

Regras da máscara: sobram só os **últimos 4 dígitos** (o suficiente pra você
reconhecer "é aquele número" sem expor o número); com 4 dígitos ou menos,
vira `****`.

Em objetos, além de redigir as strings, qualquer chave cujo nome case com
`token`, `apiKey`/`api-key`/`api_key`, `secret`, `password`, `senha`,
`authorization`, `cookie`, `creds`, `private`, `mediaKey` ou `directPath`
tem o valor trocado por `***` (media key/directPath entraram na lista com a
base 7.3.1, GHSA-pp2h-42hr-fw78: log antigo, de base ≤7.3.0, trate como
privado)
inteiro, sem olhar o conteúdo. `Buffer`/`Uint8Array` viram `[bytes N]` (não
despejam conteúdo binário no log), `Error` vira `{ name, message }` com a
mensagem redigida, e objeto fundo demais (profundidade acima de 6) é cortado
como `[profundo]`.

## Como usar

Nada a fazer: sem configurar nada, o socket já nasce com o logger seguro em
`warn`.

Pra mudar só o nível, use `loggerLevel` nas opções do fork (segundo
argumento do `makeWASocket`):

```js
import makeWASocket from 'baileys-protox';

// exemplo — exige conexão real pra ver log de verdade
const sock = makeWASocket(
  { auth: meuAuthState },
  { loggerLevel: 'error' } // só erro e fatal
);
```

Níveis aceitos, do mais verboso pro mais calado: `trace`, `debug`, `info`,
`warn` (padrão), `error`, `fatal` e `silent` (nada sai). Nível inválido cai
pra `warn` em vez de quebrar.

Se você tem logger próprio (pino, winston, o que for), passe ele na config do
socket — ele vence e o `loggerLevel` passa a não ter efeito, porque a redação
é do logger do fork, não uma camada sobre o seu:

```js
// exemplo — exige conexão real
const sock = makeWASocket(
  { auth: meuAuthState, logger: meuLogger },
  { loggerLevel: 'debug' } // ignorado: quem manda é o meuLogger
);
```

Nesse caso, a responsabilidade de não vazar número/segredo volta a ser do seu
logger. Se quiser reaproveitar só a redação, os utilitários são exportados:

```js
import { createSafeLogger, redactString, redactValue } from 'baileys-protox';

redactString('falha com 5500000001234@s.whatsapp.net token=abc123');
// 'falha com ***1234@s.whatsapp.net token=***'

redactValue({ jid: '5500000001234@lid', apiKey: 'abc123' });
// { jid: '***1234@lid', apiKey: '***' }

// Logger avulso, mandando pra onde você quiser:
const log = createSafeLogger({
  level: 'info',
  sink: (nivel, payload) => meuDestino.write(JSON.stringify({ nivel, payload })),
  bindings: { servico: 'meu-bot' }
});
log.warn('algo estranho');
const filho = log.child({ modulo: 'comandos' }); // herda nível e sink
filho.error({ err: new Error('caiu') });
```

O `sink` recebe `(nivel, payload)` já redigido. Sem `sink`, a saída padrão é
`console.warn` (e `console.error` pra `error`/`fatal`), com prefixo
`[nivel]`. Com `bindings`, o payload vira `{ ...bindings, msg: payload }`.
Os `bindings` passam pela mesma redação do resto — tanto os iniciais do
`createSafeLogger` quanto os de `child(...)`. Mesmo assim, não coloque
número/segredo neles por hábito: log bom não precisa disso.

## Opções

| Opção | Onde | Padrão | O que faz |
| --- | --- | --- | --- |
| `loggerLevel` | opções do fork (2º argumento) | `'warn'` | Nível mínimo do logger seguro: `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `silent`. Inválido cai pra `warn`. Ignorado se você passar `logger` próprio. |
| `logger` | config do socket (1º argumento) | logger seguro do fork | Seu logger vence inteiro, sem redação do fork por cima. |
| `level` | `createSafeLogger({ level })` | `'warn'` | Mesmo conjunto de níveis, pro logger avulso. |
| `sink` | `createSafeLogger({ sink })` | `console.warn`/`console.error` | Função `(nivel, payloadRedigido) => void` que recebe cada linha. |
| `bindings` | `createSafeLogger({ bindings })` | `{}` | Campos fixos somados a cada linha, redigidos como o resto (iniciais e de `child(bindings)`). `child` herda nível e sink. |

Exportados do pacote: `createSafeLogger`, `redactString`, `redactValue`.

## Se não configurar

Você ganha o comportamento seguro sem pedir: nível `warn`, redação ligada,
saída no console. Erro e aviso aparecem; o ruído de `info`/`debug` do oficial
some. É o padrão pensado pra bot em painel: log curto e colável sem medo.

## Erros comuns

- **"Sumiu log que eu via antes."** É o nível `warn`. Pra investigar, suba
  temporariamente com `{ loggerLevel: 'debug' }` — e volte depois (ver
  limites abaixo).
- **"Passei `loggerLevel: 'debug'` e nada mudou."** Você provavelmente também
  passou um `logger` próprio na config; ele vence e o `loggerLevel` é
  ignorado. Ajuste o nível no seu logger.
- **"O número aparece mascarado e eu precisava dele."** É de propósito: log
  não é lugar de número inteiro. Se o seu código precisa do número, pegue do
  evento/config, não do log.
- **"Colei o log e ainda tinha dado sensível."** A redação cobre os padrões
  listados acima; texto livre que você mesmo loga (nome, conteúdo de
  mensagem) não é detectado. Ver limites.

## Limites honestos

- **Redação é rede de segurança, não garantia absoluta.** Ela casa padrões
  conhecidos (JID, número longo, segredo nomeado, Bearer). Número escrito com
  espaços/parênteses (`(00) 00000-1234`), nome de pessoa, conteúdo de
  mensagem e segredo com nome fora da lista **passam**. Não trate log
  redigido como automaticamente publicável — dê uma olhada antes de colar.
- **`debug`/`trace` expõem mais.** Nesses níveis o oficial loga muito mais
  metadado de protocolo; a redação continua rodando, mas a superfície do que
  pode escapar cresce. Use pra investigar e volte pra `warn`.
- **Últimos 4 dígitos continuam visíveis.** É um compromisso pra depuração;
  em contexto muito sensível, nem isso talvez devesse sair.
- **Logger próprio = sua responsabilidade.** Com `logger` seu, o fork não
  redige nada. Se quiser os dois, use `createSafeLogger` com um `sink` que
  entrega pro seu sistema, ou passe suas linhas por `redactValue` antes.
- A redação não mexe no que o seu código imprime com `console.log` direto.

Veja também: [segurança e manifesto](seguranca-e-manifesto.md),
[configuração geral](configuracao-geral.md), [FAQ de erros](faq-de-erros.md).
