# FAQ de erros

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Os erros que todo bot de WhatsApp encontra, um a um: sintoma, causa,
o que fazer — e, com honestidade, o que este fork faz ou **não** faz
em cada um. Código de desconexão aparece em
`connection.update` → `lastDisconnect.error.output.statusCode`; com o
helper de pareamento, a causa já vem traduzida no estado `closed`
(ver [pareamento](pareamento.md)).

## Por que existe (dor)

O oficial entrega um número (401, 428, 515…) e deixa você adivinhar se
é pra reconectar, reparear, esperar ou desistir. Adivinhar errado
custa caro: reconectar em logout martela o servidor, apagar sessão em
515 destrói um pareamento bom, reparear em restrição piora a conta.
Esta página é o mapa pra não adivinhar.

## Como usar

Ache o código/sintoma na tabela, leia a causa, faça o que está na
coluna "o que fazer" — e só isso. Exemplo de leitura do código —
exige conexão real (WhatsApp) pra acontecer de verdade:

```js
sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
  if (connection === 'close') {
    const code = lastDisconnect?.error?.output?.statusCode;
    console.log('fechou com', code); // procure o código abaixo
  }
});
```

Com a reconexão embutida ligada (padrão), você não precisa reconectar
na mão em nenhum destes casos: ela reconecta com backoff nos
recuperáveis e para nos fatais (401/403/411/440). Seu trabalho é
tratar a **causa** (sessão, versão, outra instância, restrição).

## Opções

Não há opção nova nesta página; as alavancas citadas são as de sempre:

| Opção | Padrão | Relevância aqui |
|---|---|---|
| `reconnect.maxAttempts` | `Infinity` | desistir e alertar em vez de tentar pra sempre — [reconexão](reconexao.md) |
| `reconnect.onFatal` | — | avisar quando parar de vez (401/403/411/440) |
| `groupCache` | ligado | `rate-overlimit` de grupo — [cache de grupo](cache-de-grupo.md) |
| `store.maxMessages` | `1000` | "aguardando esta mensagem" — [store/getMessage](store-getmessage.md) |

## Se não configurar

Com os padrões, o comportamento por código é o da coluna "o que o
fork faz" abaixo. Desligar a reconexão (`reconnect: false` ou
`autoConnect: true`) devolve tudo pra você: cada fechamento vira
decisão do seu código, inclusive os fatais.

## Erros comuns

### Códigos de desconexão

| Código | Sintoma | Causa | O que fazer | O que o fork faz |
|---|---|---|---|---|
| **401** loggedOut | fecha e não volta; celular não mostra mais o aparelho | sessão removida no celular ou credencial invalidada | apague a sessão e pareie de novo ([pareamento](pareamento.md)) | fatal: não reconecta; chama `onFatal` |
| **403** forbidden | fecha e não volta, às vezes logo após parear/enviar | conta proibida/restrita pelo WhatsApp | resolva a restrição no app oficial primeiro; não repareie em loop | fatal: não reconecta; chama `onFatal` |
| **405** | fecha na conexão, antes de parear/abrir | versão do WhatsApp Web recusada (velha demais) | atualize a versão ([versão do WhatsApp Web](versao-whatsapp-web.md)) | `retry` com backoff — mas backoff não conserta versão; sem atualizar, cai sempre |
| **408** timedOut | QR expirou sem escanear, ou conexão caiu por timeout | refs de QR finitas esgotadas; ou rede/timeout | QR: `sock.connect()` quando for escanear. Queda já pareado: nada, reconecta | QR esgotado/não pareado: **não** reconecta (sem loop). Já pareado: backoff |
| **411** multideviceMismatch | fecha e não volta | incompatibilidade multi-dispositivo da sessão | apague a sessão e pareie de novo | fatal: não reconecta; chama `onFatal` |
| **428** connectionClosed | fecha "do nada", muitas vezes em loop | servidor fechou; causa comum é versão velha do WhatsApp Web | atualize a versão; confira rede/painel | `retry` com backoff (espera crescente, sem martelar) |
| **440** connectionReplaced | fecha quando outra instância sobe; as duas se derrubam | outra sessão/processo com o mesmo número assumiu | feche a outra instância; uma sessão, um processo | fatal: não reconecta; chama `onFatal` |
| **463** | envios/conexão recusados por um tempo, mesmo com sessão "boa" | restrição temporária (timelock) imposta pelo servidor à conta | **espere**; use o app oficial normalmente, reduza ritmo/volume, não repareie nem troque de sessão pra "fugir" | espera longa crescente (5→30 min) + `onRestricted` — ver abaixo |
| **515** restartRequired | fecha logo após escanear QR/digitar código | fluxo normal pós-pareamento | nada: não apague sessão, não desligue o processo | reconecta já (espera 0) nas 2 primeiras; repetindo, backoff |

#### Sobre o 463, sem rodeio

O 463 é uma restrição temporária que o **servidor** impõe à conta
(timelock, issue WhiskeySockets/Baileys#2688): por um período, ele
recusa parte do tráfego do aparelho conectado. Desde a 0.2.0 o fork
classifica 463 como `restricted`: a reconexão espera **5 minutos
crescendo até 30** (configurável em `restrictedBaseDelayMs` /
`restrictedMaxDelayMs`), chama `onRestricted` se você passar, e a
explicação em português vem em `explainPairingError(463)`.

O que isso **não** faz: levantar o timelock. Reconectar rápido,
reparear, trocar de sessão ou de biblioteca não resolve restrição de
servidor; insistir em loop pode prolongar. O caminho é esperar o
período passar, manter o uso normal no app oficial e reduzir o ritmo
do bot quando voltar (o [pacer](pacer-fila-por-chat.md) ajuda na
higiene de ritmo, sem ser anti-ban). Desconfie de qualquer fork que
prometa "resolver" 463.

### Sintomas sem código (ou com código enganoso)

| Sintoma | Causa provável | O que fazer | Página |
|---|---|---|---|
| `rate-overlimit` ao enviar pra grupo | consulta de metadado ao vivo por mensagem (cache desligado/estourado), ou limite de pedidos ao servidor | confira o cache de grupo ligado e o teto; espere alguns minutos se já limitou | [cache de grupo](cache-de-grupo.md) |
| Contato vê "aguardando esta mensagem" | retry pediu mensagem que o bot não tinha guardada | store ligado (padrão); suba `maxMessages` se o volume é alto; persistência é `getMessage` seu | [store/getMessage](store-getmessage.md) |
| Botão não aparece no celular | desde a base 7.3.0 o oficial já emite o nó `v="9"`; sobra formato de botão que o cliente não renderiza ou conta/cliente sem suporte | use `sock.fork.sendCtaUrl`/`sendInteractive` ou o `sendMessage` oficial com `interactive`; confira o formato em [botões interativos](botoes-interativos.md) |
| Foto de perfil recusada (406) | JPEG fora do padrão aceito (tamanho/formato) | use `sock.fork.updateProfilePicture`, que converte e tenta a escada de tamanhos | [foto de perfil](foto-de-perfil.md) |
| QR expira rápido e fecha | normal: 1º QR ~60s, seguintes ~20s, refs finitas | escaneie na hora ou `sock.connect()` pra gerar outro; não deixe gerando sozinho | [pareamento](pareamento.md) |
| Código de pareamento recusado (400) | número sem DDI/errado, identidade Android, conta que não aceita o método | confira DDI+DDD+número; tente por QR | [pareamento](pareamento.md) |
| `connectionReplaced` (440) repetindo | duas instâncias (painel + local, deploy duplicado) com a mesma sessão | deixe uma só; confira processo zumbi no painel | [reconexão](reconexao.md) |
| Loop 405/428, "versão velha" | versão do WhatsApp Web embutida envelheceu | `resolveWaVersion` (cache que nunca regride) na config `version` | [versão do WhatsApp Web](versao-whatsapp-web.md) |
| Mensagem vira stub, `BadMac`/`Bad MAC` no log | sessão de um remetente não decifrou (dois processos com a mesma sessão é a causa nº 1) | **não apague a sessão** por um contato; um processo por número; detecte com `onDecryptStub`/`detectDecryptStub` |
| Menção ao bot não detectada em grupo | `mentionedJid` vem `@lid`, comparação só com o número falha | `sock.fork.lid.isMe(jid)` compara número **e** LID do bot |
| View-once chega vazio/stub | servidor reteve a mídia em sessão web | detecte com `onViewOnceUnavailable`; revelar não é prometido | [view-once](view-once.md) |

## Limites honestos

- Código novo da Meta cai em `retry` com backoff até ser conhecido e
  classificado; esta tabela cobre o que o código trata hoje.
- Nenhum erro acima tem contorno mágico: 401/411 pedem sessão nova,
  403/463 pedem resolver/esperar no servidor, 440 pede fechar a outra
  instância, 405/428 pedem versão atual. O fork evita o estrago
  adicional (loop, martelada, sessão apagada à toa) e diz a causa em
  português; a causa em si é do WhatsApp.
- Se o sintoma não está aqui, guarde o código, a mensagem do erro e o
  que o bot estava fazendo — sem isso, qualquer diagnóstico é chute.


## `ERESOLVE` com better-sqlite3 13

O Baileys 7.4.0 declara peer opcional `better-sqlite3 ^11 || ^12.11.1 || ^13`
([#3217](https://github.com/WhiskeySockets/Baileys/issues/3217)); app que
já usa better-sqlite3 13 não instala sem override no **seu** package.json:

```json
"overrides": { "@whiskeysockets/baileys": { "better-sqlite3": "$better-sqlite3" } }
```

Override só vale na raiz do seu projeto — nenhum fork consegue declarar
isso por você. O relato da issue testou a suíte de auth SQLite do oficial
com a 13 (22/22); mesmo assim, confira sua sessão depois de atualizar.
