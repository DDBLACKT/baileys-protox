# Baileys Protox

**Protox** é um protótipo em evolução contínua: acompanha as atualizações
do Baileys oficial, corrige o que precisa e segue mudando — sempre
inacabado, como o próprio Baileys. Pacote npm: `baileys-protox`.

Fork fino do [Baileys](https://github.com/WhiskeySockets/Baileys) oficial
(7.2.4 pinado): o padrão certo já vem ligado, a proteção é invisível e as
funções que todo bot reimplementa já vêm prontas. Pra você instalar, usar
e não quebrar a cabeça ligando o que já deveria vir ligado.

> Biblioteca não oficial, sem afiliação com WhatsApp/Meta. Usar cliente
> não oficial tem risco de restrição da conta — isso vale pra qualquer
> fork, inclusive este. Nada aqui promete anti-ban.
> Leia [Segurança e manifesto](docs/seguranca-e-manifesto.md).

## Instalação

Quando publicado no npm:

```bash
npm install baileys-protox
```

Requer Node 20+. A única dependência é o Baileys oficial pinado.
Foto de perfil/thumbnail sem sharp/jimp usa o FFmpeg do sistema
(painel de bot normalmente já tem); sem ele, só essa função falha
com erro claro.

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

Exemplos completos: [`examples/bot-painel.js`](examples/bot-painel.js) e
[`examples/pareamento.js`](examples/pareamento.js).

## Documentação

Cada função tem sua própria página, explicada inteira. Clique e vá
direto ao que você precisa — índice completo em
[docs/README.md](docs/README.md).

**Começando**

- [Migração do Baileys oficial](docs/migracao-do-oficial.md) — troca de
  uma linha, sem reparear
- [Configuração geral](docs/configuracao-geral.md) — todas as opções
- [Pareamento](docs/pareamento.md) — QR, código aleatório ou
  personalizado, só por configuração
- [Preset "bot de painel"](docs/preset-bot-de-painel.md)

**Padrão certo já ligado**

- [Cache de grupo](docs/cache-de-grupo.md) ·
  [Reconexão embutida](docs/reconexao.md) ·
  [Store / getMessage](docs/store-getmessage.md)
- [Logger seguro](docs/logger-seguro.md) ·
  [Caches e tetos](docs/caches-e-tetos.md) ·
  [Versão do WhatsApp Web](docs/versao-whatsapp-web.md)

**Funções que todo bot reimplementa**

- [Álbum citado](docs/album-citado.md) ·
  [Botões interativos](docs/botoes-interativos.md) ·
  [Foto de perfil e thumbnail](docs/foto-de-perfil.md)
- [Resolvedor LID](docs/resolvedor-lid.md) ·
  [View-once indisponível](docs/view-once.md) ·
  [Pacer / fila por chat](docs/pacer-fila-por-chat.md)

**Erros, segurança e publicação**

- [FAQ de erros](docs/faq-de-erros.md) ·
  [Segurança e manifesto](docs/seguranca-e-manifesto.md) ·
  [Publicação e versões](docs/publicacao-e-versoes.md)

## O que muda de padrão (e por quê)

O oficial já tem quase todos os mecanismos — o problema é o padrão vir
desligado, sem teto ou exigindo fiação manual. Aqui:

| Item | Oficial 7.2.4 | Aqui |
|---|---|---|
| Botão interativo | nó sem `v="9"`, botão não renderiza no celular | [`sendCtaUrl` / `sendInteractive`](docs/botoes-interativos.md) renderiza (provado em Android real) |
| Cache de grupo | callback vazio, 1 IQ ao vivo por mensagem de grupo até `rate-overlimit` | [cache interno ligado](docs/cache-de-grupo.md): single-flight, invalidação por evento, teto LRU. Seu callback, se fornecer, manda |
| Reconexão | socket morre a cada queda; política boa existe mas vem desligada | [embutida](docs/reconexao.md): backoff + jitter, para em 401/403/411/440 |
| `getMessage` | vazio → "aguardando esta mensagem" | [store enxuto com teto](docs/store-getmessage.md) já fiado |
| Álbum citado | quote vem vazio, sem acesso às fotos | [`getAlbumMessages`](docs/album-citado.md) com status honesto |
| View-once | stub vazio engolido em silêncio | [`onViewOnceUnavailable`](docs/view-once.md) avisa (revelar não é prometido: o servidor reteve) |
| Logger | verboso, vaza número/JID | [nível `warn` + redação](docs/logger-seguro.md) de número/JID/segredo |
| Caches internos | só TTL, sem teto de itens (memória vaza) | [teto LRU em todos](docs/caches-e-tetos.md) |
| Versão do WA Web | embutida envelhece → loop 405/428 | [`resolveWaVersion`](docs/versao-whatsapp-web.md) que nunca regride |
| Foto de perfil | exige sharp/jimp | [FFmpeg](docs/foto-de-perfil.md), JPEG no padrão aceito, escada contra 406 |
| LID | cada bot chuta a conversão | [resolvedor honesto](docs/resolvedor-lid.md): sem mapa, `known: false`, nunca inventa número |
| Pareamento | número cru no JID, sem estado nem erro traduzido | [helper por configuração](docs/pareamento.md): QR/código/personalizado, estados em português, 515 tratado, sem loop de QR |

O que você definir explicitamente sempre vence o padrão do fork.
Opt-outs e todas as opções em
[Configuração geral](docs/configuracao-geral.md).

## Manifesto anti-surpresa

Verificável no código, sem letra miúda — detalhe em
[Segurança e manifesto](docs/seguranca-e-manifesto.md):

- **Sem auto-follow**, sem entrar em grupo/canal sozinho, sem seguir ninguém.
- **Sem link inserido** nas suas mensagens, sem assinatura escondida.
- **Sem binário no install**, sem script de postinstall, sem dependência
  de GitHub sem pin. A única dependência é o Baileys oficial pinado.
- **Sem telemetria**: nada é enviado pra lugar nenhum além do WhatsApp.
- Changelog honesto: o que foi testado de verdade, o que foi simulado.

## Arquitetura (por que wrapper, não cópia do código)

Fork fino: camada própria em `src/` sobre o oficial pinado como
dependência, sem reescrever cripto, protocolo nem formato de sessão.
Rebase quando sair versão nova = trocar o pin, rodar `npm test`, conferir
o que o oficial já corrigiu. Vendorizar o código inteiro só criaria
divergência e atraso de segurança — o oficial lançou duas correções de
segurança só em dezembro/2026, e acompanhar rápido é parte do valor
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

## Licença

MIT, com atribuição ao Baileys/WhiskeySockets. Ver [LICENSE](LICENSE).
