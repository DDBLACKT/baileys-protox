# Reconexão embutida

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Reconexão automática **ligada por padrão**, usando o gerenciador de
conexão do próprio Baileys oficial (`autoConnect: false` + política de
reconexão), sem duplicar esse mecanismo. Quando a conexão cai por rede,
servidor ou timeout, o socket reconecta sozinho com espera crescente
(backoff exponencial com jitter). Quando cair significa "não adianta
tentar com esta credencial", ele para de vez.

Você não precisa escrever o clássico `connection.update` que chama
`makeWASocket` de novo a cada queda — e, principalmente, não precisa
lembrar de **não** reconectar nos casos fatais.

## Por que existe (dor)

No oficial, o socket morre a cada queda e quem reconecta é o seu
código. O padrão que todo mundo copia reconecta em qualquer fechamento
— inclusive em logout (401), conta restrita (403) e sessão substituída
(440) — martelando o servidor com uma credencial que nunca vai voltar,
o que arrisca a conta e enche o log. E quem reconecta sem espera vira
loop apertado contra o servidor.

A política boa já existe no oficial desde a 7.1.0; ela só vem
desligada. Aqui ela vem ligada, com classificação de código de
desconexão e espera com jitter.

## Como usar

Nada pra fazer: é o padrão. Exemplo — exige conexão real (WhatsApp):

```js
import makeWASocket from 'baileys-protox';

const sock = makeWASocket({ auth: state });
// Queda comum: reconecta sozinho com backoff.
// 401/403/411/440: para. 515: reconecta já.
```

Ajustando a política (tudo opcional):

```js
const sock = makeWASocket(
  { auth: state },
  {
    reconnect: {
      baseDelayMs: 1000,   // primeira espera
      maxDelayMs: 60_000,  // teto da espera
      maxAttempts: 10,     // desiste depois de 10 tentativas
      onFatal: (ctx) => console.log('parou de vez:', ctx.statusCode)
    }
  }
);
```

### Como a espera é calculada

`espera = min(maxDelayMs, baseDelayMs × factor^(tentativa-1))`, com
jitter de até ±`jitterRatio` sobre esse valor. Com os padrões:
~1s, ~2s, ~4s, ~8s… até o teto de 60s, sempre com variação aleatória
pra várias instâncias não reconectarem todas no mesmo instante.

### Classificação da queda

| Classe | Códigos | Comportamento |
|---|---|---|
| `fatal` | 401 (loggedOut), 403 (forbidden), 411 (multideviceMismatch), 440 (connectionReplaced) | não reconecta; chama `onFatal(contexto)` se definido |
| `restart` | 515 (restartRequired) | reconecta **já** (espera 0) nas primeiras `immediateRestartAttempts` tentativas; 515 repetido depois disso cai no backoff normal |
| `retry` | todo o resto (408, 428, 500, 503, queda de rede…) | backoff com jitter |

O 515 é o fechamento normal logo após parear: a conexão fecha e reabre
já pareada. Tratar como erro (apagar sessão, reiniciar processo) é o
engano clássico — aqui ele é só "reconecta já".

### QR esgotado não entra em loop

Antes de parear, as refs de QR são finitas: se ninguém escanear, a
conexão fecha com 408 iniciado localmente. A política **não**
reconecta nesse caso — nem em qualquer fechamento iniciado localmente
(`initiatedBy: 'local'`, ex.: seu `sock.end()`/`logout()`), nem com
socket ainda não pareado (`isLoggedIn: false`). Sem isso, o bot
geraria QR pra sempre, gastando tentativa e poluindo log. Pra tentar
parear de novo, chame `sock.connect()` quando houver alguém pra
escanear (ver [pareamento](pareamento.md)).

Exceção: o 515 pós-pareamento reconecta mesmo assim, porque ali o
pareamento já aconteceu.

### Quem chama `connect()` na primeira vez

Com a reconexão ligada, o fork põe `autoConnect: false` na config e
chama `sock.connect()` por você logo após criar o socket. Se você quer
controlar esse primeiro `connect()` (ex.: só conectar depois de subir
outra parte do bot), use `manualConnect: true` — a política continua
valendo pras quedas seguintes:

```js
const sock = makeWASocket({ auth: state }, { manualConnect: true });
// ... quando estiver pronto:
await sock.connect();
```

### Usar a política solta

Pra quem monta o socket do oficial na mão, as peças são exportadas:

```js
import {
  createReconnectPolicy,    // (opções) => (contexto) => esperaMs | false
  classifyDisconnect,       // (statusCode) => 'fatal' | 'restart' | 'retry'
  FATAL_DISCONNECT_CODES    // Set { 401, 403, 411, 440 }
} from 'baileys-protox';
```

`createReconnectPolicy(opções)` devolve uma função no formato que o
oficial espera em `config.reconnect`: recebe
`{ error, statusCode, initiatedBy, attempt, isLoggedIn }` e devolve a
espera em ms, ou `false` pra não reconectar.

## Opções

Em `reconnect: { ... }` no segundo argumento do `makeWASocket` (ou no
`createReconnectPolicy`):

| Opção | Padrão | O que faz |
|---|---|---|
| `baseDelayMs` | `1000` | Espera da primeira tentativa |
| `maxDelayMs` | `60000` | Teto da espera |
| `factor` | `2` | Multiplicador do backoff a cada tentativa |
| `jitterRatio` | `0.3` | Variação aleatória de até ±30% sobre a espera |
| `maxAttempts` | `Infinity` | Tentativas até desistir (`false`) |
| `immediateRestartAttempts` | `2` | Quantos 515 seguidos reconectam com espera 0 antes de cair no backoff |
| `onFatal` | — | `(contexto) => void` quando a queda é fatal (401/403/411/440) |

Fora do objeto `reconnect`:

| Opção | Padrão | O que faz |
|---|---|---|
| `manualConnect` | `false` | `true`: o fork não chama o primeiro `sock.connect()`; você chama |
| `reconnect: false` | — | Desliga a reconexão embutida (volta ao comportamento oficial) |

## Se não configurar

É o comportamento padrão: reconexão ligada com os valores da tabela,
primeiro `connect()` automático. Dois opt-outs, pra voltar ao oficial:

- `{ reconnect: false }` — o fork não mexe em `autoConnect` nem instala
  política; o socket conecta e morre como no oficial, e reconectar
  volta a ser problema do seu código.
- `autoConnect: true` na config oficial (primeiro argumento) — modo
  compatível: mesmo sem `reconnect: false`, se você pediu
  `autoConnect: true` explicitamente, o fork respeita e não instala a
  política.

E a regra geral vale aqui também: se você definir `reconnect` na
config oficial (primeiro argumento), a sua função vence — o fork não
sobrescreve (só mantém o `autoConnect: false` + primeiro `connect()`,
salvo `manualConnect`).

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Parou de reconectar depois de 401 | sessão removida no celular (loggedOut) — fatal de propósito | apague a sessão e pareie de novo; use `onFatal` pra avisar/logar |
| Parou com 440 | outra instância assumiu o número (connectionReplaced) | feche a outra instância; duas com a mesma sessão se derrubam |
| Parou com 403 | conta restrita (forbidden) | resolva a restrição no app; reconectar em loop só piora |
| QR expirou e não gerou outro | comportamento correto: QR esgotado não entra em loop | `sock.connect()` quando for escanear |
| Fecha com 515 logo após parear | fluxo normal de reinício | nada: reabre sozinho. Se repetir sem parar, o backoff entra |
| Reconecta mas cai sempre com 405/428 | versão do WhatsApp Web velha | atualize a versão (ver [versão do WhatsApp Web](versao-whatsapp-web.md)); backoff não conserta versão |
| Quero desistir depois de N quedas | padrão é tentar pra sempre | `reconnect: { maxAttempts: N }` |

Códigos um a um em [FAQ de erros](faq-de-erros.md).

## Limites honestos

- Reconectar não conserta causa: versão velha, conta restrita e sessão
  substituída continuam caindo — a política só evita loop apertado e
  tentativa inútil nos códigos fatais conhecidos.
- Código novo que a Meta invente cai em `retry` (backoff) até ser
  classificado; em especial, restrição temporária do servidor (463)
  **não** é tratada como fatal hoje — ver [FAQ de erros](faq-de-erros.md).
- `maxAttempts: Infinity` é o padrão porque bot de painel costuma
  preferir voltar sozinho quando a rede volta; se o seu caso pede
  desistir e alertar, configure `maxAttempts` + `onFatal`.
- Nada aqui promete anti-ban: espaçar reconexão é higiene, não
  proteção contra restrição (ver
  [segurança e manifesto](seguranca-e-manifesto.md)).
