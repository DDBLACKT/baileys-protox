# Migração do Baileys oficial

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Troca drop-in: você muda o import, mantém a mesma config, a **mesma
sessão (sem reparear)** e o mesmo código de bot. As opções do fork
entram no segundo argumento, quando você quiser. Por baixo, o fork é
uma camada fina sobre o oficial pinado (7.3.1) — não reescreve cripto,
protocolo nem formato de sessão, e a autenticação continua sendo a do
oficial.

Requisitos: **Node 20+** e **ESM** (`import`, `"type": "module"` ou
arquivo `.mjs`). Não há build CommonJS.

## Por que existe (dor)

Migrar de biblioteca de WhatsApp costuma significar reparear número,
reescrever fiação e descobrir comportamento novo em produção. Aqui a
ideia é o contrário: a sessão que você já tem continua valendo, o
código que você já tem continua rodando, e o que muda são os padrões
que viviam desligados/sem teto — cada um desligável pra voltar ao
comportamento oficial.

## Como usar

Antes (oficial):

```js
import makeWASocket, { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({
  dbPath: './sessao.sqlite', driver: 'node:sqlite'
});
const sock = makeWASocket({ auth: state });
sock.ev.on('creds.update', saveCreds);
```

Depois (fork) — exemplo, exige conexão real (WhatsApp) pra conectar:

```js
import makeWASocket from 'baileys-protox';
import { useSqliteAuthState } from '@whiskeysockets/baileys'; // auth continua do oficial

const { state, saveCreds } = await useSqliteAuthState({
  dbPath: './sessao.sqlite', driver: 'node:sqlite' // mesma sessão, sem reparear
});
const sock = makeWASocket({ auth: state });
sock.ev.on('creds.update', saveCreds);
```

Só o `makeWASocket` muda de pacote. `useSqliteAuthState` (e qualquer
outro auth state do oficial que você já use) continua vindo do
`@whiskeysockets/baileys`, apontando pros mesmos arquivos/banco.

### O que muda de padrão ao migrar

Sem você configurar nada no segundo argumento:

| Item | Oficial 7.3.1 | Ao migrar |
|---|---|---|
| Reconexão | socket morre a cada queda; seu código reconecta | embutida: backoff + jitter, para em 401/403/411/440, QR esgotado sem loop — [reconexão](reconexao.md) |
| Primeiro `connect()` | automático (`autoConnect`) | fork chama por você (`autoConnect: false` + política); `manualConnect: true` se quiser chamar |
| Cache de grupo | callback vazio, consulta ao vivo por mensagem de grupo | cache interno ligado (single-flight, invalidação, teto) — [cache de grupo](cache-de-grupo.md) |
| `getMessage` | vazio → "aguardando esta mensagem" | store enxuto com teto já fiado — [store/getMessage](store-getmessage.md) |
| Álbum citado | quote vazio, sem acesso às fotos | `sock.getAlbumMessages(key)` — [álbum citado](album-citado.md) |
| Logger | o que você passar (ou o padrão verboso) | logger seguro nível `warn`, com redação de número/JID/segredo — [logger seguro](logger-seguro.md) |
| Caches internos | só TTL, sem teto de itens | teto LRU em todos (`caches.max`, padrão 1000) — [caches e tetos](caches-e-tetos.md) |
| Merge de `transactionOpts`/`appStateMacVerification` | raso (parcial apaga o resto) | profundo sobre padrões — [configuração geral](configuracao-geral.md) |
| Botão, foto, LID, versão, pareamento | botão renderiza desde a 7.3.0; foto exige sharp/jimp | disponíveis em `sock.fork.*` e exports, mas só agem se você chamar/ligar |

O que **não** muda sozinho: preset de painel, pacer e helper de
pareamento são opt-in; nada entra em grupo, segue ninguém, insere link
ou imprime QR no terminal sem você pedir (ver
[segurança e manifesto](seguranca-e-manifesto.md)).

### Voltar ao comportamento oficial (opt-outs)

Peça por peça, no segundo argumento:

```js
const sock = makeWASocket(
  { auth: state, autoConnect: true }, // ou reconnect: false abaixo
  {
    reconnect: false,   // sem reconexão embutida
    groupCache: false,  // sem cache de grupo
    store: false,       // sem store no getMessage
    album: false        // sem cache de álbum
  }
);
```

E a regra geral continua: o que você definir na config oficial
(`logger`, caches, `cachedGroupMetadata`, `getMessage`, `reconnect`…)
vence o padrão do fork — migrar não sobrescreve sua fiação existente,
ela só preenche o que faltava. Se o seu código já reconecta na mão no
`connection.update`, desligue a embutida (`reconnect: false` ou
`autoConnect: true`) **ou** apague a sua reconexão manual — as duas
juntas disputam o socket.

## Opções

As que importam na migração (tabela completa em
[configuração geral](configuracao-geral.md)):

| Opção | Padrão | O que faz |
|---|---|---|
| `reconnect` | ligado | `false` = comportamento oficial (socket morre na queda) |
| `manualConnect` | `false` | `true` = você chama o primeiro `sock.connect()` |
| `groupCache` | ligado | `false` desliga; seu `cachedGroupMetadata` tem prioridade |
| `store` | ligado | `false` desliga; seu `getMessage` vira reserva |
| `album` | ligado | `false` desliga o cache de álbum |
| `preset` | — | `'panel-bot'` só se você quiser o perfil de painel — [preset](preset-bot-de-painel.md) |
| `loggerLevel` | `'warn'` | nível do logger seguro; seu `logger` oficial vence |
| `caches.max` | `1000` | teto dos caches internos |

## Se não configurar

`makeWASocket({ auth: state })` com a sessão existente: conecta sem
reparear, com os padrões novos da tabela acima. É a migração mínima —
um import trocado.

## Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Pediu QR de novo após migrar | auth state apontando pra outro caminho/banco, ou sessão apagada na troca | confira `dbPath`/pasta da sessão: tem que ser **a mesma** de antes |
| Reconectando em dobro / 440 | sua reconexão manual antiga + a embutida disputando | apague a manual ou use `reconnect: false` |
| Log ficou quieto demais | logger seguro em `warn` por padrão | `loggerLevel: 'info'`/`'debug'`, ou passe seu `logger` |
| Erro de import / `require` | pacote é ESM puro, Node 20+ | use `import` e confira `node --version` |
| Opção do oficial "parou de funcionar" | opção posta no segundo argumento (é do fork) | config oficial no 1º argumento, fork no 2º |
| TypeScript reclama | tipos parciais nesta fase | ver [configuração geral](configuracao-geral.md) |

Mais em [FAQ de erros](faq-de-erros.md).

## Limites honestos

- A base é o oficial **pinado** (7.3.1): correção nova do upstream só
  entra quando o pin subir e os testes passarem — ver
  [publicação e versões](publicacao-e-versoes.md). Se você depende de
  algo de uma versão mais nova do oficial, confira antes de migrar.
- Sessão compatível não é promessa eterna: se o oficial mudar o
  formato um dia, a migração acompanha o oficial, não o contrário.
- Migrar não muda o risco de cliente não oficial: restrição de conta
  continua possível e nada aqui promete anti-ban.

### Checklist de migração

1. Node 20+ e projeto em ESM.
2. **Teste com número secundário primeiro**, com uma cópia da sessão —
   não estreie no número principal.
3. Troque só o import do `makeWASocket`; auth continua do oficial,
   mesmo caminho de sessão.
4. Se tinha reconexão manual, apague-a (ou `reconnect: false`).
5. Suba o bot e confira: conectou sem QR, mensagem de grupo envia,
   `sock.fork.health()` responde.
6. Só depois ligue opt-ins (`preset`, `pacer`, `pairing`) um de cada
   vez, sabendo o que cada um muda.
