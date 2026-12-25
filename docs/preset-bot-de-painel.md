# Preset bot de painel

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Um preset **opt-in** — `{ preset: 'panel-bot' }` nas opções do fork — que
aplica de uma vez o perfil de configuração certo pra bot rodando em painel,
VPS pequena ou Termux: sem sincronizar o histórico inteiro, sem ficar
"online" o tempo todo, ignorando status/newsletter/broadcast e com timeouts
adequados a esse ambiente.

É opt-in porque muda comportamento visível (histórico, presença). Nada disso
entra escondido no padrão: sem pedir o preset, o socket se comporta como o
oficial nesses pontos.

## Por que existe (dor)

Quem monta bot de painel no oficial precisa descobrir, um por um, os ajustes
que todo bot acaba fazendo — geralmente depois de sofrer o sintoma:

- `syncFullHistory` ligado por padrão: na primeira conexão o bot baixa e
  processa o histórico inteiro da conta. Em painel fraco, é memória e tempo
  jogados fora — bot de comando não precisa do passado, precisa do que chega
  agora.
- `markOnlineOnConnect` ligado: o número fica "online" permanentemente,
  comportamento que ninguém pediu e que muda como os outros veem a conta.
- Status, newsletter e broadcast chegando como se fossem conversa: o bot
  gasta processamento (e às vezes responde) onde não devia.
- Timeouts padrão pensados pra outro perfil: query pendurada segurando o
  fluxo por tempo demais, retry apertado demais.

O preset junta esses ajustes numa linha só, com os valores conferidos — e
com uma armadilha evitada: desligar a sincronização de histórico **por
completo** quebra o mapeamento LID inicial (aviso no próprio código
oficial). Por isso o preset mantém os tipos essenciais de sincronização e
corta só o resto.

## Como usar

```js
import makeWASocket from 'baileys-protox';

// exemplo — exige conexão real
const sock = makeWASocket(
  { auth: meuAuthState },
  { preset: 'panel-bot' }
);
```

O que você definir explicitamente na config **sempre vence** o preset, item
a item. Dá pra ligar o preset e desfazer um ponto só:

```js
// exemplo — exige conexão real
const sock = makeWASocket(
  { auth: meuAuthState, markOnlineOnConnect: true }, // seu valor vence
  { preset: 'panel-bot' }
);
```

O `shouldIgnoreJid` é o único ponto que **combina** em vez de substituir: se
você passar o seu, o resultado ignora um JID quando o preset ignora **ou**
quando o seu ignora. Assim você soma suas regras sem perder as do preset.

Se quiser aplicar o preset numa config sem criar socket (pra inspecionar ou
compor com outra coisa), a função é exportada:

```js
import { panelBotPreset, isIgnoredBotJid } from 'baileys-protox';

const config = panelBotPreset({ auth: meuAuthState });
// config.syncFullHistory === false, config.markOnlineOnConnect === false, ...

isIgnoredBotJid('status@broadcast');     // true
isIgnoredBotJid('123456@newsletter');    // true
isIgnoredBotJid('123456@broadcast');     // true
isIgnoredBotJid('5500000001234@s.whatsapp.net'); // false
isIgnoredBotJid('120363000000000000@g.us');      // false
```

### O que o preset muda, exatamente

Conferido em `src/preset.js`:

| Config | Valor do preset | Padrão do oficial (base 7.3.1) | Por quê |
| --- | --- | --- | --- |
| `syncFullHistory` | `false` | `true` | Não baixar o histórico inteiro da conta na conexão. |
| `shouldSyncHistoryMessage` | só tipos `0`, `4` e `5` | tudo menos `FULL` | Ver abaixo. Só entra se você não passar o seu. |
| `markOnlineOnConnect` | `false` | `true` | Não ficar "online" permanente só porque o bot conectou. |
| `shouldIgnoreJid` | ignora `status@broadcast`, `*@newsletter`, `*@broadcast` (combinado com o seu) | não ignora nada | Bot de comando não processa status/newsletter/broadcast. |
| `defaultQueryTimeoutMs` | `30000` (30s) | `60000` (60s) | Query pendurada falha mais cedo em vez de segurar o fluxo por 1 minuto. |
| `retryRequestDelayMs` | `500` | `250` | Respiro um pouco maior entre tentativas de novo. |

Sobre o `shouldSyncHistoryMessage`: os tipos são do `HistorySyncType` do
oficial — `0` = `INITIAL_BOOTSTRAP`, `4` = `PUSH_NAME`, `5` =
`NON_BLOCKING_DATA`. Esses três são o essencial: o bootstrap inicial (que
inclui o mapeamento LID — sem ele, resolver LID pra número fica cego, ver
[resolvedor LID](resolvedor-lid.md)), nomes de contato e dados não
bloqueantes. O que fica de fora é o pesado: histórico recente/completo
(`RECENT`/`FULL`), sob demanda e status inicial. É o meio-termo entre
"sincroniza tudo" (lento, pesado) e "não sincroniza nada" (quebra LID).

## Opções

| Opção | Onde | Padrão | O que faz |
| --- | --- | --- | --- |
| `preset: 'panel-bot'` | opções do fork (2º argumento) | desligado | Aplica a tabela acima sobre a sua config. Qualquer outro valor (ou ausência) = sem preset. |
| qualquer item da tabela | config do socket (1º argumento) | valor do preset | Seu valor explícito vence, item a item. Exceção: `shouldIgnoreJid` combina (preset OU seu). |
| `shouldSyncHistoryMessage` | config do socket | só tipos 0/4/5 | Se você passar o seu, o do preset nem entra — a responsabilidade de não quebrar o LID vira sua. |

Exportados do pacote: `panelBotPreset`, `isIgnoredBotJid`.

## Se não configurar

Sem o preset, valem os padrões do oficial nesses seis pontos: histórico
completo sincroniza, número fica online ao conectar, status/newsletter/
broadcast chegam normalmente, timeout de query de 60s e retry a 250ms. O
resto do fork (logger seguro, tetos de cache, reconexão) continua ligado —
o preset é só esse perfil de comportamento.

## Erros comuns

- **"Liguei o preset e o bot não vê mensagens antigas."** É o esperado:
  `syncFullHistory: false` + filtro de tipos cortam o histórico. Se o seu
  bot precisa de histórico (arquivar conversa, por exemplo), não use o
  preset — ou sobrescreva `syncFullHistory`/`shouldSyncHistoryMessage`
  sabendo o custo.
- **"Meu `shouldIgnoreJid` parou de ser o único critério."** Com o preset,
  ele soma: status/newsletter/broadcast são ignorados mesmo que a sua função
  retorne `false` pra eles. Pra ter controle total, não use o preset e monte
  seu `shouldIgnoreJid` (dá pra reusar o `isIgnoredBotJid` exportado).
- **"O número não fica mais online e eu queria."** Sobrescreva
  `markOnlineOnConnect: true` na config — seu valor vence.
- **Esperar que o preset resolva pareamento/reconexão:** não é a função
  dele. Ver [pareamento](pareamento.md) e [reconexão](reconexao.md).

## Quando NÃO usar

- Bot que precisa do histórico da conta (backup, arquivo, busca em conversa
  antiga).
- Conta em que ficar "online" é desejado (atendimento humano assistido, por
  exemplo).
- Bot que processa status ou newsletter de propósito.
- Ambiente com rede muito lenta em que 30s de timeout de query é pouco —
  sobrescreva `defaultQueryTimeoutMs` ou não use o preset.

## Limites honestos

- O preset é **configuração**, não mágica: são os mesmos campos que você
  poderia passar na mão, com valores escolhidos pra painel. Nada aqui muda
  protocolo.
- Ignorar JID significa que aquelas mensagens não chegam ao seu código —
  inclusive pra log/estatística. Se um dia precisar delas, é desligar o
  preset ou montar o `shouldIgnoreJid` seu.
- Os valores (30s, 500ms) são um perfil razoável, não uma medição do seu
  painel. Se o seu ambiente pede outros números, sobrescreva item a item —
  o preset não briga com você.
- Não é promessa anti-ban nem de qualquer comportamento do servidor: é só
  não pedir trabalho que bot de painel não precisa.

Veja também: [configuração geral](configuracao-geral.md),
[resolvedor LID](resolvedor-lid.md), [migração do oficial](migracao-do-oficial.md).
