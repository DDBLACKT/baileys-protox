# Pacer: fila por chat

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um espaçador de envios **opt-in** que serializa o `sendMessage` **por chat**:
mensagens pro mesmo chat saem uma de cada vez, com um intervalo mínimo entre
elas, em fila. Chats diferentes não se travam — um grupo movimentado não
segura a resposta num privado.

Sem opt-in, nada muda: `sendMessage` é o do oficial, direto.

## Por que existe (dor)

Bot que responde rápido demais no mesmo chat cria dois problemas práticos:

1. **Ordem bagunçada:** dois comandos quase simultâneos disparam dois envios
   concorrentes; a segunda resposta pode chegar antes da primeira, e a
   conversa vira uma bagunça ("parte 2" antes da "parte 1").
2. **Rajada:** um loop ou um comando que manda várias mensagens de uma vez
   despeja tudo no mesmo segundo — experiência ruim pra quem recebe e ritmo
   que nenhum humano teria.

O pacer resolve os dois com fila por chat: ordem garantida dentro do chat e
intervalo mínimo entre envios nele, sem serializar o bot inteiro.

**Isto é higiene de ritmo, NÃO anti-ban.** Espaçar envio não promete nada
contra restrição, bloqueio ou banimento de conta — quem decide isso é o
servidor, por critérios que não controlamos. Se alguém te vender pacer como
proteção anti-ban, desconfie.

## Como usar

```js
import makeWASocket from 'baileys-protox';

// exemplo — exige conexão real
const sock = makeWASocket(
  { auth: meuAuthState },
  { pacer: { minIntervalMs: 1000, maxQueuePerChat: 50 } }
);

// Daí em diante, sendMessage já sai pela fila do chat:
await sock.sendMessage(jid, { text: 'primeira' });
await sock.sendMessage(jid, { text: 'segunda' }); // espera o intervalo
```

`{ pacer: true }` também liga, com os padrões. A promessa retornada pelo
`sendMessage` só resolve quando a mensagem **realmente** é enviada (depois
de esperar a vez na fila) — ou seja, `await` continua significando "saiu",
só pode demorar mais se a fila estiver cheia de coisa na frente.

Pra usar a fila pra outra operação qualquer (não só `sendMessage`), ou pra
desligar o pacer sem recriar o socket:

```js
// exemplo — exige conexão real
await sock.fork.pacer.run(jid, async () => {
  // roda na vez desse chat, respeitando o intervalo
  return minhaOperacaoDeEnvio(jid);
});

sock.fork.unpace(); // desfaz o envolvimento: sendMessage volta a ser direto
```

**Não aninhe:** dentro de `pacer.run(jid, ...)` não chame `sock.sendMessage`
pro mesmo `jid` aguardando o resultado. O `sendMessage` envolvido tenta
entrar na mesma fila, atrás da tarefa que já está rodando e esperando por
ele — os dois esperam um pelo outro e a fila daquele chat trava. Use
`pacer.run` pra operações que **não** são o `sendMessage` envolvido, ou
chame o `sendMessage` direto, sem `run` por fora.

Os utilitários também são exportados pra uso avulso, fora do socket:

```js
import { ChatPacer, pacedSendMessage } from 'baileys-protox';

const pacer = new ChatPacer({ minIntervalMs: 800, maxQueuePerChat: 20 });
await pacer.run('algum-jid', async () => { /* sua tarefa */ });

const desfazer = pacedSendMessage(sock, pacer); // envolve sock.sendMessage
desfazer(); // restaura o sendMessage original
```

## Opções

| Opção | Onde | Padrão | O que faz |
| --- | --- | --- | --- |
| `pacer` | opções do fork (2º argumento) | desligado | `true` liga com padrões; objeto liga com suas opções; ausente/`false` não envolve nada. |
| `pacer.minIntervalMs` | opções do fork / `new ChatPacer(...)` | `1000` | Intervalo mínimo entre o fim de um envio e o começo do próximo **no mesmo chat**. |
| `pacer.maxQueuePerChat` | opções do fork / `new ChatPacer(...)` | `50` | Teto de tarefas por chat (contando a que está executando). Acima disso, `run`/`sendMessage` rejeita com erro de fila cheia. |

Exportados do pacote: `ChatPacer`, `pacedSendMessage`. No socket:
`sock.fork.pacer` (a instância, ou `null` se desligado) e
`sock.fork.unpace()` (desfaz o envolvimento; sem pacer, não faz nada).

### Como a fila se comporta

- **Por chat, independente:** cada JID tem sua fila e seu relógio. Chat A
  esperando intervalo não atrasa o chat B.
- **Ordem de chegada:** dentro do chat, as tarefas rodam na ordem em que
  foram enfileiradas.
- **Intervalo conta do fim do envio anterior:** se um envio demorou 3s
  (mídia grande, por exemplo) e o intervalo é 1s, o próximo não espera nada
  a mais — o relógio marca quando a tarefa terminou.
- **Falha não trava a fila:** se um envio lança erro, quem chamou recebe o
  erro, e a fila segue pras próximas tarefas normalmente.
- **Fila cheia rejeita na hora:** ao passar de `maxQueuePerChat`, a chamada
  rejeita com `Error: pacer: fila do chat cheia (50)` em vez de enfileirar
  sem limite. Trate esse erro (avisar "calma aí", descartar, tentar depois)
  em vez de deixar virar exceção não tratada.

## Se não configurar

`sendMessage` é o original do oficial: concorrente, sem fila e sem
intervalo. `sock.fork.pacer` é `null` e `sock.fork.unpace()` não faz nada.
Ordem e ritmo dos envios são responsabilidade do seu código.

## Erros comuns

- **"Liguei o pacer e a resposta ficou lenta."** Se o comando manda 5
  mensagens pro mesmo chat com intervalo de 1s, a última sai ~4s depois da
  primeira. É o comportamento pedido — baixe `minIntervalMs` (ex.: 300–500)
  se o seu caso é mais ordem do que espaçamento.
- **Erro `pacer: fila do chat cheia` não tratado.** Algum loop está
  enfileirando mais rápido do que o intervalo drena. Trate a rejeição e
  reveja o loop; subir `maxQueuePerChat` só adia o problema e segura mais
  promessas em memória.
- **Achar que tudo que envia passa pelo pacer.** Só o `sendMessage` é
  envolvido. `relayMessage`, `sendReceipt`, presença, e os helpers do fork
  como `sock.fork.sendInteractive`/`sendCtaUrl` (que usam `relayMessage` por
  baixo) **não** passam pela fila. Se precisar espaçar esses também, envolva
  manualmente com `sock.fork.pacer.run(jid, ...)`.
- **Aninhar `pacer.run(jid, ...)` com `sendMessage` pro mesmo `jid` dentro,
  aguardando o resultado:** trava a fila daquele chat (a tarefa de fora
  espera a de dentro, que espera a de fora terminar). Ver nota no
  "Como usar".

## Limites honestos

- **Não é anti-ban.** Repito porque é o mal-entendido mais comum: ritmo
  espaçado é higiene e ordem, não proteção contra restrição de conta.
- **Só `sendMessage` é envolvido** (conferido em `src/attach.js`/`src/pacer.js`).
  Qualquer outro método de envio ignora a fila.
- **Fila é em memória:** restart perde o que estava enfileirado e ainda não
  saiu. Quem chamou com `await` nem fica sabendo — o processo morreu junto.
  Pra envio que não pode perder, persista a intenção por fora.
- **Intervalo é por chat, não global:** 100 chats recebendo ao mesmo tempo
  continuam sendo 100 envios simultâneos. Se o seu problema é vazão total,
  isso é outro desenho (e outra fila).
- O estado de cada chat é limpo pouco depois de a fila esvaziar (respeitando
  o intervalo do próximo envio) — não cresce com o número de chats já
  atendidos.

Veja também: [botões interativos](botoes-interativos.md),
[configuração geral](configuracao-geral.md), [segurança e manifesto](seguranca-e-manifesto.md).
