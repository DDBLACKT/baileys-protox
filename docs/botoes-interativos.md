# Botões interativos

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Envio de mensagem interativa (cartão com botão) que **renderiza no
celular** de quem recebe, corrigindo um bug do Baileys oficial 7.2.4.

Duas funções no socket:

- `sock.fork.sendCtaUrl(jid, { title, subtitle, body, footer, buttonText, url }, options)` —
  atalho para o caso comum: cartão com um botão de link (`cta_url`).
- `sock.fork.sendInteractive(jid, content, options)` — o formato
  `interactive` oficial completo, para quem monta os botões na mão.

E três exportações do pacote para uso avançado/teste: `BIZ_NODE_V9` (o nó
corrigido), `ctaUrlContent(card)` (monta o `content` do `cta_url` sem
enviar) e `sendInteractive(sock, jid, content, options, deps)` (a função
solta; exige `deps.generateWAMessage` — no `sock.fork` isso já vem
injetado do oficial).

## Por que existe (dor)

No oficial 7.2.4, o nó `<native_flow>` da mensagem interativa sai **sem o
atributo `v="9"`**, e o WhatsApp simplesmente **não mostra o botão** no
celular — sem erro, sem aviso, a mensagem chega pelada ou nem o cartão
aparece direito. É o tipo de bug que consome horas porque o envio
"funciona" e o retorno é sucesso.

A correção é mandar o nó certo:

```xml
<biz>
  <interactive type="native_flow" v="1">
    <native_flow v="9" name="mixed" />
  </interactive>
</biz>
```

Como o `sendMessage` oficial não deixa injetar esse nó corrigido, o fork
gera a mensagem com o `generateWAMessage` oficial e relaya com
`relayMessage(..., { additionalNodes: [BIZ_NODE_V9] })`. O `relayMessage`
oficial não adiciona `<biz>` sozinho, então vai um nó só — sem duplicar.
O desenho foi provado em Android real (cartão `cta_url` aparecendo em
conta comum) e corresponde aos PRs upstream que corrigem o mesmo ponto;
quando a correção entrar no oficial e o pin subir, este contorno sai.

## Como usar

> Exemplo — exige conexão real com o WhatsApp para enviar.

Cartão com botão de link (o caminho recomendado):

```js
await sock.fork.sendCtaUrl(msg.key.remoteJid, {
  title: 'Menu do bot',          // opcional; sem title, sem cabeçalho
  subtitle: 'escolha uma opção', // opcional; só aparece junto do title
  body: 'Toque no botão pra abrir:',
  footer: 'baileys-protox',        // opcional
  buttonText: 'Abrir',
  url: 'https://example.com'
});
```

Citando uma mensagem (quote): passe `{ quoted: msg }` nas opções — é a
única opção que o envio lê:

```js
await sock.fork.sendCtaUrl(jid, card, { quoted: msg });
```

Formato completo, montando o `content` na mão (mesmo formato `interactive`
do oficial):

```js
await sock.fork.sendInteractive(jid, {
  interactive: {
    header: { title: 'Título', subtitle: 'Subtítulo', hasMediaAttachment: false },
    body: { text: 'Texto do cartão' },
    footer: { text: 'Rodapé' },
    nativeFlow: {
      buttons: [{
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: 'Abrir',
          url: 'https://example.com',
          merchant_url: 'https://example.com'
        })
      }],
      messageVersion: 1
    }
  }
}, { quoted: msg });
```

As duas funções devolvem a mensagem gerada (`full`, com `key` e `message`)
depois do relay. Não há validação de entrada: `body`, `buttonText` e `url`
faltando geram cartão quebrado ou erro do oficial/servidor, não um erro
bonito do fork — confira os campos antes de chamar.

**Fallback recomendado:** botão é enfeite que pode não renderizar (ver
limites). Para qualquer coisa importante, mande também o texto com o link
puro — ou mande só texto+link e trate o botão como bônus:

```js
try {
  await sock.fork.sendCtaUrl(jid, { body: 'Abrir:', buttonText: 'Abrir', url });
} catch {
  await sock.sendMessage(jid, { text: `Abrir: ${url}` });
}
```

## Opções ou retorno

### `sock.fork.sendCtaUrl(jid, card, options?)`

| Campo de `card` | Obrigatório | Significado |
|---|---|---|
| `body` | sim | Texto principal do cartão |
| `buttonText` | sim | Texto do botão |
| `url` | sim | Destino do botão (vai em `url` e `merchant_url`) |
| `title` | não | Título do cabeçalho; sem ele, não há cabeçalho |
| `subtitle` | não | Subtítulo; só entra se houver `title` |
| `footer` | não | Texto do rodapé |

### `sock.fork.sendInteractive(jid, content, options?)`

| Parâmetro | Significado |
|---|---|
| `content` | Objeto no formato `interactive` oficial: `{ interactive: { header?, body, footer?, nativeFlow: { buttons, messageVersion: 1 } } }` |
| `options.quoted` | Mensagem a citar (opcional). Outras opções são ignoradas |

Retorno das duas: a mensagem gerada (`{ key, message }`), após o relay.
Erros de geração/relay propagam como exceção — trate com `try/catch` se
quiser fallback.

### Exportações soltas

| Exportação | O que é |
|---|---|
| `BIZ_NODE_V9` | O nó `<biz>` corrigido, pra quem relaya na mão |
| `ctaUrlContent(card)` | Monta o `content` do cartão `cta_url` sem enviar |
| `sendInteractive(sock, jid, content, options, deps)` | Envio solto; `deps.generateWAMessage` é obrigatório — sem ele, lança `Error('sendInteractive: generateWAMessage não fornecido')`. No uso normal, prefira `sock.fork.sendInteractive` |

## Se não configurar

Não há configuração: as funções existem sempre em `sock.fork`, e nada é
enviado por conta própria. Se você não chamar, o comportamento é o do
oficial — incluindo o bug do botão que não renderiza, se você usar o
`sendMessage` oficial com `interactive`.

## Erros comuns

- **Usar `sock.sendMessage(jid, { interactive: ... })` do oficial e
  esperar o botão.** É exatamente o caminho com o bug do `v="9"` faltando:
  envia sem erro e o botão não aparece. Use `sock.fork.sendCtaUrl` /
  `sendInteractive`.
- **Passar `subtitle` sem `title`.** O cabeçalho inteiro só é montado se
  houver `title`; subtítulo sozinho some em silêncio.
- **Esperar que `options` aceite tudo que o `sendMessage` aceita.** Só
  `quoted` é lido; o resto é ignorado sem aviso.
- **Chamar o `sendInteractive` exportado sem `deps.generateWAMessage`.**
  Ele lança erro na hora — de propósito, pra não fingir que enviou. Quem
  não quer montar `deps` usa `sock.fork.sendInteractive`.
- **Confundir com botão clássico.** `buttonsMessage`/`templateMessage` do
  jeito antigo estão aposentados pelo WhatsApp para conta comum; não é
  caminho de fallback.

## Limites honestos

- **Provado em Android real, em conta comum, com `cta_url`.** iPhone e
  outros tipos de conta/botão são **incertos** até alguém provar no
  aparelho — o servidor decide o que renderiza, e pode mudar.
- **`open_webview` não é o caminho**: esse tipo de botão não renderizou de
  forma confiável nos testes que originaram esta correção; o formato que
  apareceu foi o cartão `cta_url`. Não monte `nativeFlow` esperando
  webview embutida em conta comum.
- **Template/hosted (mensagem de conta Business oficial) não é isto.**
  Nada aqui cria template aprovado nem usa a API oficial do WhatsApp
  Business.
- **Botões clássicos (`buttonsMessage`) estão aposentados** — não são
  oferecidos nem recomendados como alternativa.
- O relay não passa pelo `sendMessage` oficial: recursos que dependem
  dele (ex.: opções além de `quoted`) não se aplicam. Se o upstream
  corrigir o `v="9"`, este contorno deve sair numa atualização do pin —
  ver [migração do oficial](migracao-do-oficial.md).
- Botão não é garantia de entrega nem de leitura. Para o essencial,
  texto+link continua sendo o formato que sempre chega.
