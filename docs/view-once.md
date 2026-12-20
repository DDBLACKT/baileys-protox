# View-once indisponível

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um aviso quando chega uma mensagem de **visualização única (view-once)**
que o servidor **não entregou** ao bot: em vez de silêncio, o fork chama o
seu callback `onViewOnceUnavailable({ key, reason })`, passado nas opções
do fork (segundo argumento do `makeWASocket`).

A detecção também é exportada como função pura,
`detectViewOnceUnavailable(msg)`, pra quem quer rodar a mesma checagem por
conta própria sobre uma mensagem qualquer.

**Isto não revela view-once.** Não há mídia pra revelar: ela nunca chegou.
O que a função faz é transformar um sumiço silencioso num evento que o seu
bot pode tratar com honestidade.

## Por que existe (dor)

Desde novembro de 2026, o WhatsApp **reteve o fanout de view-once para
aparelhos conectados web-class** (a classe de aparelho que uma sessão
Baileys é). Na prática: alguém manda uma foto/vídeo/áudio de visualização
única no grupo ou no privado, e o que chega ao bot é um **stub vazio** —
sem mídia, sem `mediaKey`, sem nada pra baixar ou revelar.

Sem detecção, o bot simplesmente ignora (não há mensagem pra processar) e
o usuário fica sem entender por que o comando de "revelar" não responde,
ou por que o bot "não viu" a foto. Com a detecção, o bot pode responder a
verdade: chegou, mas o servidor não entrega esse tipo de mídia pra sessão
web — peça pra reenviar sem visualização única.

## Como usar

> Exemplo — exige conexão real com o WhatsApp para receber mensagens.

```js
import makeWASocket from 'baileys-protox';

const sock = makeWASocket(
  { auth: state },
  {
    onViewOnceUnavailable: ({ key, reason }) => {
      // Aviso honesto, sem prometer revelar nada:
      sock.sendMessage(key.remoteJid, {
        text: 'Chegou uma mídia de visualização única, mas o WhatsApp não ' +
          'entrega esse tipo de mídia pra aparelho conectado web — não tenho ' +
          'como ver nem revelar. Se puder, reenvie sem visualização única.'
      }).catch((err) => console.error('falha ao avisar view-once:', err));
    }
  }
);
```

Cuidados nesse exemplo:

- O callback é chamado a partir dos eventos `messages.upsert` e
  `messaging-history.set`, um stub por vez. Se o seu aviso for uma
  mensagem no chat, considere não avisar em massa quando um history
  grande trouxer vários stubs antigos de uma vez — por exemplo, só avisar
  para stubs recentes, ou só registrar em log e responder quando alguém
  pedir pra revelar. Quem decide é o seu bot; o fork só avisa.
- Se o seu callback lançar exceção síncrona, ela é engolida de propósito
  (callback do usuário não derruba o fluxo de mensagens). Erro dentro do
  callback — inclusive rejeição de Promise, como no exemplo acima — é
  problema seu pra logar.
- `key` é a chave da mensagem como chegou (`remoteJid`, `id`, `fromMe`,
  `participant` em grupo etc.). Use-a pra saber onde e de quem veio; não
  há conteúdo além disso.

Uso da função pura, sem socket (não exige conexão):

```js
import { detectViewOnceUnavailable } from 'baileys-protox';

const stub = detectViewOnceUnavailable(msg); // { key, reason } ou null
if (stub) console.log('view-once indisponível:', stub.reason);
```

Ela devolve `null` para mensagem comum **e** para view-once que chegou
inteira (com `mediaKey`) — ou seja, só dispara quando não há o que baixar.

## Opções ou retorno

`onViewOnceUnavailable` recebe um objeto `{ key, reason }`:

| Campo | Tipo | Significado |
|---|---|---|
| `key` | objeto | A `key` da mensagem stub, como chegou |
| `reason` | string | Qual forma de stub foi detectada (tabela abaixo) |

| `reason` | Forma detectada |
|---|---|
| `'stub-sem-mensagem'` | `key.isViewOnce` marcado e nenhuma mensagem junto |
| `'envelope-sem-midia'` | Envelope `viewOnceMessage` / `viewOnceMessageV2` / `viewOnceMessageV2Extension` presente, mas sem `imageMessage`/`videoMessage`/`audioMessage` com `mediaKey` dentro |
| `'midia-sem-chave'` | Mídia inline (`imageMessage`, `videoMessage` ou `audioMessage`) com `viewOnce: true` e sem `mediaKey` — não dá pra baixar |

A detecção desembrulha `ephemeralMessage`, `deviceSentMessage` e
`associatedChildMessage` antes de checar, então stub dentro de conversa
com mensagens temporárias também é pego.

Não há outras opções: é ligar o callback ou não ligar.

## Se não configurar

Sem `onViewOnceUnavailable`, nada acontece: o stub é ignorado em silêncio,
como no Baileys oficial. Nenhum listener extra é registrado para isso e
nenhuma mensagem é enviada por conta própria. É opt-in porque avisar (ou
não) no chat é decisão visível do seu bot.

## Erros comuns

- **Prometer "revelar" no menu/comando.** Se o seu bot anuncia um comando
  de revelar view-once, ele vai falhar exatamente nesses casos — e a culpa
  não é do usuário. Tire a promessa ou responda com o aviso honesto acima.
- **Tratar o stub como mensagem normal.** Não há `msg.message` utilizável
  (ou há envelope vazio); código que tenta baixar mídia dele só vai gerar
  erro confuso. Cheque com `detectViewOnceUnavailable` antes, se você
  processa mensagens por fora do callback.
- **Avisar no chat a cada stub de history.** Ao parear/reconectar, o
  history pode trazer stubs antigos; flood de avisos em grupo é o
  resultado. Filtre por recência ou só logue.
- **Esperar o callback para view-once que chegou inteira.** Se veio com
  `mediaKey`, não é stub: o callback não dispara e o tratamento é o
  normal da sua mensagem.

## Limites honestos

- **Não revela, não baixa, não recupera.** A mídia não foi entregue à
  sessão; não existe truque local que a traga de volta. Qualquer fork ou
  bot prometendo revelar view-once em sessão web está prometendo o que o
  servidor reteve.
- **Identidade Android está fora de escopo.** Fingir ser o app Android
  para tentar receber o fanout é outro problema (o servidor recusa
  pareamento com essa identidade e a conta assume o risco); este fork não
  faz isso nem documenta como fazer. Ver
  [segurança e manifesto](seguranca-e-manifesto.md).
- A detecção cobre as três formas de stub conhecidas no código atual. Se o
  WhatsApp mudar o formato do stub, a detecção pode deixar de pegar até
  ser atualizada — silêncio de novo, nunca um falso "revelei".
- O aviso não muda a decisão do servidor: limite de aparelhos, tipo de
  conta e retenção de fanout são da Meta.
