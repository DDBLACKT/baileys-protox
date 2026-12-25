# Pareamento (QR e código de 8 caracteres)

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Helper **opt-in** de pareamento: você declara a forma de parear na
configuração (`pairing: { method: 'qr' | 'code', ... }`, no segundo
argumento do `makeWASocket`) e o fork cuida do resto — validar o número,
esperar a conexão ficar pronta, pedir o código uma vez só
(single-flight), acompanhar os estados em português e traduzir o erro
quando o servidor recusa. Sem `pairing`, nenhum listener extra é ligado
e nada é impresso no terminal: o pareamento continua sendo o do Baileys
oficial, pelo evento `connection.update`.

São três formas, todas pela mesma configuração:

1. **QR** (`method: 'qr'`, padrão do helper): o QR chega em `onQr` /
   `renderQr`; escaneie em WhatsApp > Aparelhos conectados > Conectar um
   aparelho. Nenhum código é pedido.
2. **Código aleatório** (`method: 'code'` + `phoneNumber`): o código de
   8 caracteres é pedido sozinho quando a conexão fica pronta e chega
   em `onCode` no formato `ABCD-1234`. Digite em Aparelhos conectados >
   Conectar com número de telefone.
3. **Código personalizado** (`method: 'code'` + `phoneNumber` +
   `customCode`): você escolhe o código — exatamente 8 letras/números
   (hífen e espaço são ignorados, caixa é normalizada: `'ab12-cd34'`
   vira `AB12CD34`). Sem `customCode`, o oficial gera um código
   aleatório.

> ⚠️ **Código personalizado é conveniência, não segurança.** Quem tiver
> o código + o número consegue parear um aparelho na conta. Não use
> código óbvio (`12345678`, nome do bot), repetido entre bots ou
> compartilhado em grupo. Na dúvida, deixe sem `customCode`.

> **Teste sempre com número secundário primeiro.** Cliente não oficial
> tem risco de restrição da conta; não estreie pareamento novo no seu
> número principal.

## Por que existe (dor)

O oficial (base 7.3.1) já faz o grosso certo: o QR chega no
`connection.update` (`printQRInTerminal` virou só aviso de deprecação),
o QR é re-renderizado quando o servidor rotaciona o segredo, e o
`requestPairingCode` só devolve código se o servidor aceitar. O que
faltava é o que cada bot reimplementa mal:

- o oficial joga o número cru no JID — `"+55 11 99999-9999"` vira JID
  inválido e a recusa do servidor não explica nada;
- chamar `requestPairingCode` antes de a conexão estar pronta rende
  "Connection Closed";
- duas chamadas concorrentes disputam a credencial provisória;
- erro sem causa traduzida, estado sem nome, pedido de código em loop
  até o servidor limitar a conta.

O helper resolve exatamente isso, sem tocar em cripto nem protocolo.

## Como usar

Exemplo — exige conexão real (WhatsApp) para parear de verdade:

```js
import makeWASocket, { printQrToTerminal } from 'baileys-protox';
import { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({
  dbPath: './sessao.sqlite', driver: 'node:sqlite'
});

const sock = makeWASocket(
  { auth: state },
  {
    pairing: {
      method: 'qr', // 'qr' (padrão) ou 'code'
      // phoneNumber: '5511999999999', // obrigatório com method 'code'
      // customCode: 'AB12CD34',       // opcional: 8 letras/números
      onQr: (qr) => printQrToTerminal(qr),
      onCode: (code) => console.log('Digite no WhatsApp:', code),
      onState: (s) => console.log(s.message)
    }
  }
);

sock.ev.on('creds.update', saveCreds);
```

Trocar QR ↔ código é mudar `method` (e preencher `phoneNumber`) — sem
entrar no código da biblioteca. `customCode` pode ficar guardado mesmo
com `method: 'qr'`: ele só é usado se um código for pedido.

### Por variável de ambiente (exemplo pronto)

O exemplo `examples/pareamento.js` lê três variáveis e monta a mesma
configuração — no painel, trocar o pareamento vira mudar variável e
reiniciar:

```bash
PAIRING_METHOD=qr node examples/pareamento.js
PAIRING_METHOD=code PAIRING_PHONE=5511999999999 node examples/pareamento.js
PAIRING_METHOD=code PAIRING_PHONE=5511999999999 PAIRING_CUSTOM_CODE=AB12CD34 node examples/pareamento.js
```

`PAIRING_METHOD`, `PAIRING_PHONE` e `PAIRING_CUSTOM_CODE` são do
exemplo, não da biblioteca: quem lê `process.env` é o seu código.

### Pedir o código na mão: `requestCode()`

Com o helper ligado, ele fica em `sock.fork.pairing`. Exemplo — exige
conexão real:

```js
// Sem argumentos: usa phoneNumber/customCode da configuração.
const codigo = await sock.fork.pairing.requestCode();

// Argumento explícito vence a configuração:
const outro = await sock.fork.pairing.requestCode('5511999999999', {
  customCode: 'AB12CD34' // opcional
});
```

`requestCode()` espera a conexão ficar pronta (primeiro QR/evento),
valida número e código **antes** de falar com o servidor, é
single-flight (chamadas concorrentes devolvem o mesmo pedido) e limita
os pedidos a `maxCodeAttempts` (padrão 3) por sessão do helper. Se o
socket já está pareado, recusa com erro claro em vez de pedir código à
toa. O retorno é o código formatado (`ABCD-1234`).

Também dá pra usar o helper solto, sem passar pelo `makeWASocket`:
`createPairingHelper(sock, { ... })` devolve
`{ state, qrCount, config, requestCode, dispose }`. `config` expõe só
`{ method, phoneMasked, hasCustomCode }` — nunca o número inteiro nem o
código personalizado. Chame `dispose()` ao descartar o socket: remove o
listener e cancela os timers.

### QR no terminal: `printQrToTerminal(qr)`

`printQrToTerminal` usa o pacote `qrcode-terminal` **se ele já estiver
instalado no seu projeto** (dependência opcional, não vem com o fork).
Se não estiver, devolve `false` e não instala nada sozinho — aí você
mostra o QR do seu jeito (o `onQr` recebe a string crua). Retorna
`Promise<boolean>`.

### Estados (`onState`)

Cada mudança chama `onState(state)` com `{ status, message, at, ... }`,
mensagem em português:

| `status` | Significado |
|---|---|
| `waiting-qr` | aguardando o WhatsApp gerar QR/código (também após código expirar sem uso) |
| `qr` | QR gerado; traz `qr`, `qrCount` e `expiresInMs` (1º QR ~60s, seguintes ~20s) |
| `code-requested` | pedindo o código; traz `phoneMasked` (`****9999`) e `warnings` |
| `code` | código pronto; traz `code`, `phoneMasked`, `warnings`, `expiresInMs` |
| `paired` | pareado; o WhatsApp vai fechar e reabrir (515) |
| `restarting` | fechou com 515, reabrindo já pareado — fluxo normal |
| `open` | conectado e pareado |
| `closed` | fechou; `message` traz a causa traduzida e `statusCode` quando há |

## Opções

Tudo dentro de `pairing: { ... }` no segundo argumento do
`makeWASocket` (ou no objeto do `createPairingHelper`):

| Opção | Padrão | O que faz |
|---|---|---|
| `method` | `'qr'` | `'qr'` ou `'code'` (aceita também `'codigo'`/`'código'`). Inválido → erro na criação |
| `phoneNumber` | — | DDI + DDD + número. Obrigatório com `method: 'code'`; erro na criação se faltar |
| `customCode` | — (aleatório) | Exatamente 8 letras/números; hífen/espaço ignorados. Fora do formato → erro na criação |
| `defaultCountryCode` | `'55'` | DDI assumido quando o número vem com zero de tronco nacional plausível |
| `onQr` | — | `(qr, state) => void`, a cada QR novo |
| `onCode` | — | `(code, state) => void`, código formatado `XXXX-XXXX` |
| `onState` | — | `(state) => void`, toda mudança de estado |
| `renderQr` | — | `(qr, state) => void`, chamado junto do `onQr` (pra quem separa render de lógica) |
| `qrTimeoutMs` | `60000` no 1º QR, `20000` nos seguintes | Só informa `expiresInMs` no estado; quem expira o QR é o oficial |
| `codeTtlMs` | `180000` (3 min) | Tempo até o estado voltar a `waiting-qr` se o código não for usado |
| `maxCodeAttempts` | `3` | Teto de pedidos de código por helper |
| `readyTimeoutMs` | `30000` | Espera máxima pela conexão pronta antes de `requestCode()` desistir |

`pairing: true` liga o helper com os padrões (`method: 'qr'`, sem
callbacks). Configuração inválida (`method` errado, `code` sem
`phoneNumber`, `customCode` fora do formato, número que não dá pra
confiar) lança `PairingError` em português **na criação**, antes de
qualquer pedido ao servidor.

### Validação do número

O número é normalizado antes de qualquer pedido. Aceita
`+55 (11) 99999-9999`, `005511999999999` e `011999999999` (zero de
tronco + `defaultCountryCode`, com aviso). Rejeita, com explicação:
vazio, menos de 8 ou mais de 15 dígitos, brasileiro fora de 12/13
dígitos, DDD inexistente, zero inicial sem país identificável. Avisos
(não bloqueiam) vão em `state.warnings`: celular brasileiro de 12
dígitos (provavelmente falta o 9), 13 dígitos sem 9 depois do DDD,
número sem DDI reconhecido, código personalizado com `0/O` ou `1/I`
(confunde na hora de digitar). A função solta é
`normalizePairingPhoneNumber(input, { defaultCountryCode })`, que
devolve `{ phone, warnings }`.

## Se não configurar

Sem `pairing` (ou com `pairing: false`), o helper não liga: nenhum
listener extra, nada no terminal, `sock.fork.pairing` é `null`. O
pareamento é o do oficial — QR em `connection.update`, código chamando
`sock.requestPairingCode(numero)` na mão, com o número cru e sem
validação. Sessão já pareada não precisa de helper nenhum: ele nem
pede código se a credencial já está registrada.

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| QR expira e a conexão fecha (408) | ninguém escaneou a tempo; as refs de QR são finitas | chame `sock.connect()` pra gerar QR novo — não entra em loop sozinho (ver [reconexão](reconexao.md)) |
| Código recusado (400, bad-request) | número sem DDI ou errado, identidade Android no código, conta que não aceita o método | confira DDI+DDD+número; tente por QR; não use identidade Android pra código |
| Limite atingido (429, rate-overlimit) | pedidos demais em pouco tempo | espere alguns minutos; o helper já limita a 3 pedidos por sessão |
| Fecha com 515 logo após escanear/digitar | **normal**: `restartRequired` pós-pareamento | não faça nada: reabre sozinho já pareado. Não apague a sessão nem desligue o processo |
| 401 (loggedOut) | sessão removida no celular | apague a sessão e pareie de novo |
| 440 (connectionReplaced) | outra instância com a mesma sessão | feche a outra antes de ligar esta |
| 403 (forbidden) | conta restrita pelo WhatsApp | resolva no app; reparear em loop só piora |
| 405/428 | versão do WhatsApp Web velha | atualize a versão (ver [versão do WhatsApp Web](versao-whatsapp-web.md)) |
| "Não foi possível conectar o aparelho" no celular | limite de aparelhos, relógio do servidor errado, sessão velha misturada | remova aparelho antigo em Aparelhos conectados, confira a hora do painel, comece com sessão limpa |
| `PairingError` na criação | configuração inválida (method/número/customCode) | corrija a configuração; a mensagem diz o quê. Nada foi pedido ao servidor |

Mais códigos em [FAQ de erros](faq-de-erros.md).

## Limites honestos

- **Quem decide é o servidor.** Limite de aparelhos conectados,
  exigências de conta Business, recusa de método e qualquer regra nova
  da Meta não mudam por causa deste helper.
- **Identidade Android / view-once:** o servidor recusa código de
  pareamento com identidade Android e reteve view-once em sessão web;
  o fork não contorna isso (ver [view-once](view-once.md)).
- O código vale por poucos minutos e o QR expira rápido — isso é do
  WhatsApp, não configurável aqui (`codeTtlMs`/`qrTimeoutMs` só mudam
  o que o estado informa).
- Parear não garante permanência: conta pode ser restrita depois, e
  nada aqui promete anti-ban (ver
  [segurança e manifesto](seguranca-e-manifesto.md)).
- A promessa é só: número validado, estado claro, erro traduzido, sem
  loop de QR e sem código morto.
