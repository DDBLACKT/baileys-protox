<div align="center">

# Baileys Protox

**Um protótipo em evolução contínua do Baileys: o padrão certo já vem ligado.**

Fork fino do [Baileys](https://github.com/WhiskeySockets/Baileys) oficial —
a proteção é invisível e as funções que todo bot reimplementa já vêm prontas.
Instale, use e não quebre a cabeça ligando o que já deveria vir ligado.

![versão](https://img.shields.io/badge/vers%C3%A3o-0.3.0-blue)
![base](https://img.shields.io/badge/base-Baileys%207.4.0-25D366)
![node](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=node.js&logoColor=white)
![licença](https://img.shields.io/badge/licen%C3%A7a-MIT-lightgrey)
[![npm](https://img.shields.io/npm/v/baileys-protox?logo=npm&label=npm)](https://www.npmjs.com/package/baileys-protox)

[Instalação](#instalação) ·
[Exemplo mínimo](#exemplo-mínimo) ·
[O que vem ligado](#o-que-vem-ligado) ·
[Documentação](#documentação) ·
[Manifesto](#manifesto-anti-surpresa)

</div>

> **Protox** é um protótipo em evolução contínua: acompanha as
> atualizações do Baileys oficial, corrige o que precisa e segue
> mudando — sempre inacabado, como o próprio Baileys.
> Pacote npm: [`baileys-protox`](https://www.npmjs.com/package/baileys-protox).

> Biblioteca **não oficial**, sem afiliação com WhatsApp/Meta. Usar
> cliente não oficial tem risco de restrição da conta — isso vale pra
> qualquer fork, inclusive este. Nada aqui promete anti-ban.
> Leia [Segurança e manifesto](docs/seguranca-e-manifesto.md).

---

## Instalação

```bash
npm install baileys-protox
```

| Requisito | Detalhe |
|---|---|
| Node | 20 ou mais novo |
| Dependências | só o Baileys oficial, pinado em 7.4.0 |
| FFmpeg | opcional — só pra foto de perfil/thumbnail sem sharp/jimp (painel de bot normalmente já tem; sem ele, só essa função falha com erro claro) |

## Exemplo mínimo

Drop-in: mesmo config do oficial, opções do fork no segundo argumento.
Quem já usa o oficial **não repareia** — a sessão é a mesma.

```js
import makeWASocket from 'baileys-protox';
import { useSqliteAuthState } from '@whiskeysockets/baileys';

const { state, saveCreds } = await useSqliteAuthState({
  dbPath: './sessao.sqlite', driver: 'node:sqlite'
});

const sock = makeWASocket({ auth: state }, { preset: 'panel-bot' });
sock.ev.on('creds.update', saveCreds);
sock.ev.on('messages.upsert', ({ messages }) => { /* seu bot */ });
```

Pareamento (QR, código ou código personalizado) é só configuração,
sem editar a base — veja [Pareamento](docs/pareamento.md) e o exemplo
[`examples/pareamento.js`](examples/pareamento.js). Exemplo completo de
bot de painel: [`examples/bot-painel.js`](examples/bot-painel.js).

---

## O que vem ligado

O oficial já tem quase todos os mecanismos — o problema é o padrão vir
desligado, sem teto ou exigindo fiação manual. Aqui o padrão certo já
vem ligado:

| Item | Baileys oficial 7.4.0 | Baileys Protox |
|---|---|---|
| **Botão interativo** | na 7.3.0 o oficial corrigiu o nó `v="9"` e manda botão/lista/offer sozinho | [`sendCtaUrl` / `sendInteractive`](docs/botoes-interativos.md) delega pro `sendMessage` oficial e aceita o formato antigo do fork |
| **Cache de grupo** | callback vazio, 1 IQ ao vivo por mensagem de grupo até `rate-overlimit` | [cache interno ligado](docs/cache-de-grupo.md): single-flight, invalidação por evento, teto LRU. Seu callback, se fornecer, manda |
| **Reconexão** | socket morre a cada queda; política boa existe mas vem desligada | [embutida](docs/reconexao.md): backoff + jitter, para em 401/403/411/440 |
| **`getMessage`** | vazio → "aguardando esta mensagem" | [store enxuto com teto](docs/store-getmessage.md) já fiado |
| **Álbum citado** | quote vem vazio, sem acesso às fotos | [`getAlbumMessages`](docs/album-citado.md) com status honesto |
| **View-once** | stub vazio engolido em silêncio | [`onViewOnceUnavailable`](docs/view-once.md) avisa (revelar não é prometido: o servidor reteve) |
| **Logger** | verboso, vaza número/JID | [nível `warn` + redação](docs/logger-seguro.md) de número/JID/segredo |
| **Caches internos** | só TTL, sem teto de itens (memória vaza) | [teto LRU em todos](docs/caches-e-tetos.md) |
| **Versão do WA Web** | embutida envelhece → loop 405/428 | [`resolveWaVersion`](docs/versao-whatsapp-web.md) que nunca regride |
| **Foto de perfil** | exige sharp/jimp | [FFmpeg](docs/foto-de-perfil.md), JPEG no padrão aceito, escada contra 406 |
| **LID** | cada bot chuta a conversão | [resolvedor honesto](docs/resolvedor-lid.md): sem mapa, `known: false`, nunca inventa número |
| **Pareamento** | número cru no JID, sem estado nem erro traduzido | [helper por configuração](docs/pareamento.md): QR/código/personalizado, estados em português, 515 tratado, sem loop de QR |

O que você definir explicitamente sempre vence o padrão do fork.
Opt-outs e todas as opções em
[Configuração geral](docs/configuracao-geral.md).

---

## Documentação

Cada função tem sua própria página, explicada inteira. Índice completo
em [docs/README.md](docs/README.md).

### Começando

| Página | O que você encontra |
|---|---|
| [Migração do Baileys oficial](docs/migracao-do-oficial.md) | troca de uma linha, sem reparear |
| [Configuração geral](docs/configuracao-geral.md) | todas as opções do fork |
| [Pareamento](docs/pareamento.md) | QR, código aleatório ou personalizado, só por configuração |
| [Preset "bot de painel"](docs/preset-bot-de-painel.md) | o conjunto pronto pra bot rodando em painel |

### Padrão certo já ligado

| Página | O que você encontra |
|---|---|
| [Cache de grupo](docs/cache-de-grupo.md) | metadata de grupo sem IQ por mensagem |
| [Reconexão embutida](docs/reconexao.md) | backoff, classificação de queda, quando parar |
| [Store / getMessage](docs/store-getmessage.md) | fim do "aguardando esta mensagem" |
| [Logger seguro](docs/logger-seguro.md) | log sem vazar número, JID ou segredo |
| [Caches e tetos](docs/caches-e-tetos.md) | teto LRU em todos os caches internos |
| [Versão do WhatsApp Web](docs/versao-whatsapp-web.md) | versão que nunca regride, sem loop 405/428 |

### Funções que todo bot reimplementa

| Página | O que você encontra |
|---|---|
| [Álbum citado](docs/album-citado.md) | fotos do álbum respondido, com status honesto |
| [Botões interativos](docs/botoes-interativos.md) | botão que renderiza no celular |
| [Foto de perfil e thumbnail](docs/foto-de-perfil.md) | sem sharp/jimp, escada contra o erro 406 |
| [Resolvedor LID](docs/resolvedor-lid.md) | conversão LID ↔ número sem inventar nada |
| [Refresh de sessão](docs/refresh-sessao-retry.md) | legado opt-in: o retry foi corrigido no núcleo na 7.4.0; helper fica pra recuperação manual |
| [View-once indisponível](docs/view-once.md) | aviso honesto quando o servidor reteve |
| [Pacer / fila por chat](docs/pacer-fila-por-chat.md) | ritmo de envio por conversa, opt-in |

### Erros, segurança e publicação

| Página | O que você encontra |
|---|---|
| [FAQ de erros](docs/faq-de-erros.md) | os erros comuns e o que fazer |
| [Segurança e manifesto](docs/seguranca-e-manifesto.md) | o que este fork nunca faz |
| [Publicação e versões](docs/publicacao-e-versoes.md) | como acompanhamos o Baileys oficial |

---

## Manifesto anti-surpresa

Verificável no código, sem letra miúda — detalhe em
[Segurança e manifesto](docs/seguranca-e-manifesto.md):

- **Sem auto-follow**, sem entrar em grupo/canal sozinho, sem seguir ninguém.
- **Sem link inserido** nas suas mensagens, sem assinatura escondida.
- **Sem binário no install**, sem script de postinstall, sem dependência
  de GitHub sem pin. A única dependência é o Baileys oficial pinado.
- **Sem telemetria**: nada é enviado pra lugar nenhum além do WhatsApp.
- Changelog honesto: o que foi testado de verdade, o que foi simulado.

## Como acompanhar o Baileys oficial

A ideia do Protox é evoluir junto: saiu versão nova do Baileys oficial,
a gente confere o que mudou, corrige o que precisar e atualiza o pin.
Por ser um fork fino — camada própria em `src/` sobre o oficial pinado
como dependência, sem reescrever cripto, protocolo nem formato de
sessão — acompanhar é rápido: trocar o pin, rodar `npm test` e conferir
o que o oficial já corrigiu. Vendorizar o código inteiro só criaria
divergência e atraso de segurança — o oficial lançou correções de
segurança seguidas em dezembro/2026, e acompanhar rápido é parte do valor
deste fork. Ver [Publicação e versões](docs/publicacao-e-versoes.md).

## O que NÃO entra

Miniapp/richResponse, promessa anti-ban, simulação humana, revelar
view-once (o servidor reteve em sessão web), cooldown/modo manutenção
(papel do bot, não da biblioteca), chamadas por enquanto (módulo nativo).

## Testes

```bash
npm test       # testes locais com mocks, sem rede WhatsApp
npm run check  # sintaxe de index, src, test e examples
```

---

<div align="center">

**Licença MIT**, com atribuição ao Baileys/WhiskeySockets — ver [LICENSE](LICENSE).

Biblioteca não oficial, sem afiliação com WhatsApp/Meta.

</div>
