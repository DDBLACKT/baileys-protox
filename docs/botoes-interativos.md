# Botões interativos

[← Índice da documentação](README.md) · [README principal](../README.md)

## O que é

Envio de mensagem interativa (cartão com botão) que **renderiza no
celular** de quem recebe. Na base atual (Baileys oficial 7.4.0) quem faz
o trabalho é o próprio oficial; o fork oferece o atalho e aceita o
formato antigo dele.

Duas funções no socket:

- `sock.fork.sendCtaUrl(jid, { title, subtitle, body, footer, buttonText, url }, options)` —
  atalho para o caso comum: cartão com um botão de link (`cta_url`).
- `sock.fork.sendInteractive(jid, content, options)` — o formato
  `interactive` oficial completo, para quem monta os botões na mão.

E exportações do pacote para uso avançado/teste: `ctaUrlContent(card)`
(monta o `content` do `cta_url` sem enviar, já no formato atual (desde a 7.3.0)),
`normalizeInteractiveContent(content)` (converte o formato antigo do
fork), `sendInteractive(sock, jid, content, options, deps)` (a função
solta) e `BIZ_NODE_V9` (**depreciado**, ver abaixo).

## Por que existe (dor) — e o que mudou na 7.3.0

No oficial 7.2.4, o nó `<native_flow>` da mensagem interativa saía **sem
o atributo `v="9"`**, e o WhatsApp simplesmente **não mostrava o botão**
no celular — sem erro, sem aviso. O fork contornava gerando a mensagem
e relayando com o nó corrigido:

```xml
<biz>
  <interactive type="native_flow" v="1">
    <native_flow v="9" name="mixed" />
  </interactive>
</biz>
```

Na **7.3.0 o oficial incorporou a correção**: reply buttons voltaram a
renderizar (#3199, o nó agora carrega `v="9"`), listas voltaram a ser
entregues (#3241) e entraram os **offer buttons** (#3254) — cartão de
oferta com código pra copiar ou link, contagem regressiva opcional, e
envio híbrido em conversa 1:1 (celular recebe o cartão, WhatsApp
Web/Windows recebe botão de copiar). Botão de copiar (`cta_copy`) em
texto puro também ganha esse tratamento sozinho, sem mudar código.

Então, a partir da 0.2.0 do Protox, `sendInteractive`/`sendCtaUrl`
**delegam pro `sendMessage` oficial** — sem duplicar o remendo — e só
normalizam o formato antigo do fork (`body`/`footer` como `{ text }`,
`hasMediaAttachment` no header) pro formato atual (`body`/`footer`
como string; o oficial calcula `hasMediaAttachment` sozinho). Como o
envio passa pelo `sendMessage`, todas as opções dele valem (`quoted`
incluído) e o pacer, se ligado, também alcança o botão.

`BIZ_NODE_V9` e o relay manual continuam exportados só como
compatibilidade pra quem relaya na mão ou usa um socket sem
`sendMessage` (aí `deps.generateWAMessage` é exigido). Não use o nó
junto do `sendMessage` oficial: ele já emite o `<biz>` e duplicaria.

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

Citando uma mensagem (quote): passe `{ quoted: msg }` nas opções —
todas as opções do `sendMessage` oficial são repassadas:

```js
await sock.fork.sendCtaUrl(jid, card, { quoted: msg });
```

Abrir **dentro** do WhatsApp (navegador interno), em vez do navegador
externo: passe `webview: true` no cartão.

```js
await sock.fork.sendCtaUrl(jid, {
  body: 'Toque pra abrir aqui dentro:',
  buttonText: 'Abrir',
  url: 'https://example.com',
  webview: true
});
```

Isso monta o botão `cta_url` cru com `webview_interaction: true` e
`webview_presentation: 'full'` — formato **provado em aparelho real**
(Android, conta comum, 22/12/2026, no laboratório do FRIEREN BOT: o
cartão chegou e o botão abriu o link dentro do WhatsApp). Sem a opção,
o `cta_url` abre fora. Na base 7.4.0 o oficial ganhou `webview: true`
no `cta_url` tipado, mas emite só `webview_interaction`, sem o
`webview_presentation: 'full'` do formato provado — o fork mantém o
formato cru até o reteste em aparelho aprovar delegar pro tipado. Não confunda com o botão `open_webview`: nesse
mesmo teste ele foi aceito pelo servidor e **descartado em silêncio**
pelo cliente (reação e nenhuma mensagem).

Formato completo, montando o `content` na mão (formato `interactive`
do oficial atual — `body`/`footer` string, botão tipado ou
`{ name, buttonParamsJson }`):

```js
await sock.fork.sendInteractive(jid, {
  interactive: {
    header: { title: 'Título', subtitle: 'Subtítulo' },
    body: 'Texto do cartão',
    footer: 'Rodapé',
    nativeFlow: {
      buttons: [{ type: 'cta_url', text: 'Abrir', url: 'https://example.com' }],
      messageVersion: 1
    }
  }
}, { quoted: msg });
```

O formato antigo do fork (base 7.2.4, `body: { text }`) continua sendo
aceito e é normalizado antes do envio.

As duas funções devolvem o retorno do `sendMessage` oficial (a mensagem
gerada, com `key` e `message`). Não há validação de entrada: `body`,
`buttonText` e `url` faltando geram cartão quebrado ou erro do
oficial/servidor, não um erro bonito do fork — confira os campos antes
de chamar.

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
| `url` | sim | Destino do botão (vai em `url` e `merchantUrl`) |
| `title` | não | Título do cabeçalho; sem ele, não há cabeçalho |
| `subtitle` | não | Subtítulo; só entra se houver `title` |
| `footer` | não | Texto do rodapé |
| `webview` | não | `true` abre o link no navegador interno do WhatsApp (provado em aparelho real); sem ele, abre no navegador externo |

### `sock.fork.sendInteractive(jid, content, options?)`

| Parâmetro | Significado |
|---|---|
| `content` | Objeto no formato `interactive` oficial atual: `{ interactive: { header?, body, footer?, nativeFlow: { buttons, messageVersion? } } }`. O formato antigo do fork (`body`/`footer` como `{ text }`) também é aceito |
| `options` | Opções do `sendMessage` oficial, repassadas como estão (`quoted` etc.) |

Retorno das duas: o retorno do `sendMessage` oficial. Erros propagam
como exceção — trate com `try/catch` se quiser fallback.

### Exportações soltas

| Exportação | O que é |
|---|---|
| `ctaUrlContent(card)` | Monta o `content` do cartão `cta_url` no formato atual, sem enviar |
| `normalizeInteractiveContent(content)` | Converte o formato antigo do fork pro atual |
| `sendInteractive(sock, jid, content, options, deps)` | Envio solto: delega pro `sock.sendMessage`; sem ele, exige `deps.generateWAMessage` e relaya com o nó v="9" (compatibilidade) |
| `BIZ_NODE_V9` | **Depreciado.** O nó `<biz>` que o oficial já emite sozinho desde a 7.3.0; só pra relay manual |

## Se não configurar

Não há configuração: as funções existem sempre em `sock.fork`, e nada é
enviado por conta própria. Se você não chamar, o comportamento é o do
oficial atual — que também renderiza botão pelo `sendMessage`
com `interactive`.

## Erros comuns

- **Relayar com `BIZ_NODE_V9` junto do `sendMessage` oficial.** Desde a 7.3.0
  o oficial já emite o `<biz v="9">`; adicionar o nó na mão duplica.
  Use `sock.fork.sendCtaUrl`/`sendInteractive` ou o `sendMessage` puro.
- **Passar `subtitle` sem `title`.** O cabeçalho inteiro só é montado se
  houver `title`; subtítulo sozinho some em silêncio.
- **Mandar `body`/`footer` como `{ text }` direto no `sendMessage`
  oficial.** Esse era o formato antigo do fork; o oficial atual espera
  string. Pelo `sock.fork.sendInteractive` os dois formatos funcionam.
- **Confundir com botão clássico.** `buttonsMessage` do jeito antigo
  está aposentado — na 7.2.4+ o `sendMessage` recusa esse conteúdo;
  use `replyButtons`, `list` ou `interactive` do oficial.
- **Instalar pacote de botão de terceiro junto.** As notas da 7.3.0
  avisam contra o `gifted-btns` (código ofuscado, difícil de auditar);
  o oficial manda botão e lista sozinho.

## Limites honestos

- **O cartão `cta_url` foi provado em Android real, em conta comum, no
  desenho antigo (relay com v="9").** O caminho novo (delegação pro
  `sendMessage` atual) foi conferido no código oficial instalado e
  na suíte local com socket simulado; a prova em aparelho real com a
  base nova ainda é do uso real. iPhone e outros tipos de conta/botão
  seguem dependendo do que o servidor renderiza.
- **WhatsApp para Mac** esconde por padrão mensagem 1:1 com botão de
  copiar (inclusive offer com código sem quick reply) — limite
  documentado nas notas da 7.3.0, com `copyButtonFormat` pra escolher
  outro formato se o público for Mac.
- **`open_webview` não é o caminho**: aceito pelo servidor, descartado
  em silêncio pelo cliente no teste real de 22/12/2026. Pra abrir
  dentro do WhatsApp, use `webview: true` no `sendCtaUrl` (acima) —
  esse formato foi o que renderizou e abriu interno no aparelho.
- **Template/hosted (mensagem de conta Business oficial) não é isto.**
  Nada aqui cria template aprovado nem usa a API oficial do WhatsApp
  Business.
- Botão não é garantia de entrega nem de leitura. Para o essencial,
  texto+link continua sendo o formato que sempre chega.
