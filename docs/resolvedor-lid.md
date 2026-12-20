# Resolvedor LID honesto

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um resolvedor que traduz entre os dois identificadores de uma pessoa no
WhatsApp — o **número (PN)**, JID `@s.whatsapp.net`, e o **LID**, JID
`@lid` — usando o mapa oficial do Baileys
(`sock.signalRepository.lidMapping`), e que **diz "não sei" quando não
sabe**, em vez de chutar.

No socket: `sock.fork.lid.resolve(jid)` e
`sock.fork.lid.isSamePerson(a, b)`, ambos assíncronos.

Exportações soltas do pacote: `createLidResolver(lidMappingOrFn)` (cria um
resolvedor fora do socket), `jidType(jid)`, `normalizeJid(jid)` e
`phoneFromPnJid(jid)`.

## Por que existe (dor)

Com a privacidade de número, muita mensagem chega identificada só pelo
LID — um id opaco que **não é o telefone** e do qual o telefone não pode
ser derivado por conta nenhuma. Bot que precisa saber "quem é essa
pessoa" (é o dono? é admin? já está na lista?) tem três saídas ruins
comuns:

1. tratar os dígitos do LID como se fossem o número — **chute que já
   liberou comando de dono pra pessoa errada** em bot real;
2. comparar JID por igualdade de string e concluir que LID e número da
   mesma pessoa são pessoas diferentes — dono reconhecido num chat e
   desconhecido no outro;
3. reimplementar a conversão na mão, cada bot de um jeito.

O resolvedor usa o mapa que o próprio Baileys mantém
(`getPNForLID` / `getLIDForPN`) e devolve um resultado explícito, com
`known: false` quando o mapa não conhece a relação. Nunca inventa número
a partir de LID.

## Como usar

> Exemplo — exige conexão real com o WhatsApp para o mapa oficial ter
> dados; a lógica de "não sei" funciona sem conexão.

```js
// Quem mandou a mensagem? (em grupo, o autor é msg.key.participant)
const autor = msg.key.participant || msg.key.remoteJid;
const quem = await sock.fork.lid.resolve(autor);

if (quem.known && quem.phone === '5511999998888') {
  // é o dono — número confirmado pelo próprio JID ou pelo mapa oficial
} else if (!quem.known) {
  // LID sem mapeamento conhecido: NÃO trate como dono nem como número.
  // Negue o comando restrito ou peça pra pessoa falar pelo número.
}
```

Comparando duas identidades que podem vir em formatos diferentes:

```js
const mesmo = await sock.fork.lid.isSamePerson(
  '123456789@lid',
  '5511999998888@s.whatsapp.net'
);
// true só se o mapa confirmar (ou se os JIDs normalizados forem iguais);
// na dúvida, false.
```

Uso seguro para dono/admin, em resumo:

- Comando restrito só libera com identidade **confirmada**: `known: true`
  e `phone`/`pn` batendo com a lista, ou `isSamePerson` retornando `true`.
- `known: false` = **negar** (ou tratar como pessoa comum). Nunca
  "provavelmente é o dono".
- Guarde a lista de donos/admins em número (PN) e compare via resolvedor,
  em vez de guardar LID solto que pode não mapear depois.

Fora do socket (teste, script, outro mapa):

```js
import { createLidResolver, jidType, normalizeJid, phoneFromPnJid } from 'baileys-protox';

const lid = createLidResolver(sock.signalRepository?.lidMapping);
// também aceita função que retorna o mapa: createLidResolver(() => mapa)

jidType('123456789@lid');                    // 'lid'
normalizeJid('5511999998888:12@s.whatsapp.net'); // '5511999998888@s.whatsapp.net'
phoneFromPnJid('5511999998888@s.whatsapp.net');  // '5511999998888'
phoneFromPnJid('123456789@lid');             // null — LID não vira número
```

## Opções ou retorno

### `resolve(jid)` → objeto

| Campo | Tipo | Significado |
|---|---|---|
| `jid` | string | O JID de entrada, normalizado (sem sufixo de aparelho `:12`) |
| `type` | string | `'pn'`, `'lid'`, `'group'`, `'newsletter'`, `'broadcast'` ou `'other'` |
| `pn` | string \| null | JID de número (`@s.whatsapp.net`), quando conhecido |
| `lid` | string \| null | JID `@lid`, quando conhecido |
| `phone` | string \| null | Só os dígitos do número, quando conhecido |
| `known` | boolean | A identidade de número está confirmada? |
| `source` | string \| null | `'proprio-jid'`, `'mapa-oficial'` ou `null` |

Comportamento por tipo de entrada:

| Entrada | Resultado |
|---|---|
| PN (`@s.whatsapp.net`) | `known: true`, `source: 'proprio-jid'`, `pn`/`phone` preenchidos; `lid` preenchido se o mapa conhecer |
| LID com mapeamento | `known: true`, `source: 'mapa-oficial'`, `pn`/`phone`/`lid` preenchidos |
| LID sem mapeamento | `known: false`, `source: null`, `pn: null`, `phone: null`, `lid` preenchido. **Nunca chuta** |
| Grupo/canal/broadcast/outro | `known: false`, `pn`/`lid`/`phone`/`source` nulos; só `jid` e `type` |

Se o mapa oficial lançar erro ou não existir, o resolvedor segue com o
que sabe (para PN, o próprio JID; para LID, `known: false`) — não quebra
o fluxo da mensagem.

### `isSamePerson(a, b)` → boolean

- `true` se os JIDs normalizados forem iguais (sufixo de aparelho
  ignorado), ou se os dois resolverem para o mesmo `pn`, ou para o mesmo
  `lid`.
- `false` em qualquer dúvida, incluindo LID sem mapeamento comparado com
  número. Entrada vazia/nula também é `false`.
- Feito para JID de pessoa. Não use para decidir identidade de grupo/canal.

### Funções soltas

| Função | Retorno |
|---|---|
| `jidType(jid)` | `'lid'` \| `'pn'` \| `'group'` \| `'newsletter'` \| `'broadcast'` \| `'other'` (entrada inválida → `'other'`) |
| `normalizeJid(jid)` | JID sem o sufixo de aparelho (`:12`); entrada sem `@` ou inválida volta como veio |
| `phoneFromPnJid(jid)` | Dígitos do número se for PN; `null` para qualquer outro tipo |
| `createLidResolver(mapaOuFuncao)` | `{ resolve, isSamePerson }`; o mapa precisa de `getPNForLID(lid)` e/ou `getLIDForPN(pn)`, como o `LIDMappingStore` oficial |

## Se não configurar

Não há configuração: `sock.fork.lid` já vem ligado ao mapa oficial do
socket. Se você nunca chamar, nada muda no comportamento do bot — a
conversão só acontece quando você pede.

## Erros comuns

- **Usar os dígitos do LID como telefone** (ex.: montar
  `${lid}@s.whatsapp.net`). É o chute que este resolvedor existe para
  evitar: pode apontar para outra pessoa ou para ninguém.
- **Comparar `participant` com o número do dono por string.** Em grupo, o
  autor pode vir como `@lid`; a comparação direta falha e o dono vira
  "desconhecido". Use `resolve`/`isSamePerson`.
- **Tratar `known: false` como "não é o dono, mas deixa passar".** Para
  comando restrito, desconhecido é negado — senão qualquer LID não
  mapeado vira chave-mestra.
- **Esperar `phone` sempre preenchido.** LID sem mapeamento tem
  `phone: null` de propósito. Código que faz `quem.phone.startsWith(...)`
  sem checar `known`/`null` vai quebrar.
- **Esquecer o `await`.** `resolve` e `isSamePerson` são assíncronos;
  sem `await`, você compara uma Promise e a condição nunca é o que parece.

## Limites honestos

- **O mapa oficial pode não conhecer** a relação LID↔número — depende do
  que a sessão já viu/sincronizou. Nesse caso a resposta é `known: false`,
  e não há como forçar a descoberta por aqui.
- O resolvedor **não consulta o servidor** por conta própria nem mantém
  mapa paralelo: ele lê o `lidMapping` oficial. Se o mapa estiver vazio
  (sessão nova, history enxuto demais), mais LIDs voltam desconhecidos —
  ver [preset bot de painel](preset-bot-de-painel.md) para o equilíbrio
  de history.
- `known: true` com `source: 'proprio-jid'` significa "o JID já era o
  número", não uma verificação extra de identidade. Quem garante que a
  mensagem veio daquela conta é o protocolo/sessão, não este resolvedor.
- LID é identificador de privacidade: mesmo quando o mapa resolve, expor
  o número da pessoa em log/resposta pública é decisão sua — e geralmente
  má ideia. Ver [logger seguro](logger-seguro.md).
