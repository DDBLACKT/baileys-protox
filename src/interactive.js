// Botão interativo que renderiza no celular.
//
// Histórico: no oficial 7.2.4 o nó <native_flow> saía sem o atributo
// v="9" e o WhatsApp não mostrava o botão; o fork gerava a mensagem e
// relayava com o nó corrigido (BIZ_NODE_V9). Na base 7.3.0 o oficial
// incorporou a correção (#3199: reply buttons voltaram, listas voltaram
// em #3241, offer buttons em #3254) e o sendMessage oficial monta o
// <biz><interactive type="native_flow" v="1"><native_flow v="9"> sozinho,
// inclusive com envio híbrido por aparelho. Então o caminho principal
// agora delega pro sendMessage oficial — sem duplicar o remendo — e só
// normaliza o formato antigo do fork (body/footer como { text }) pro
// formato da 7.3.0 (body/footer como string).
//
// BIZ_NODE_V9 e o relay manual ficam só como compatibilidade pra quem
// relaya na mão ou usa um socket sem sendMessage (deps.generateWAMessage).

/** @deprecated Na base 7.3.0 o oficial já emite este nó no sendMessage. */
export const BIZ_NODE_V9 = {
  tag: 'biz',
  attrs: {},
  content: [{
    tag: 'interactive',
    attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
  }]
};

function textOf(value) {
  if (value && typeof value === 'object' && typeof value.text === 'string') return value.text;
  return value;
}

// Aceita o content no formato da 7.3.0 e o formato antigo do fork
// (7.2.4): body/footer { text } viram string e hasMediaAttachment sai
// do header (o oficial calcula sozinho a partir da mídia presente).
export function normalizeInteractiveContent(content) {
  const interactive = content?.interactive;
  if (!interactive || typeof interactive !== 'object') return content;
  const out = { ...interactive };
  if ('body' in out) out.body = textOf(out.body);
  if ('footer' in out) out.footer = textOf(out.footer);
  if (out.header && typeof out.header === 'object') {
    const { hasMediaAttachment, ...header } = out.header;
    out.header = header;
  }
  return { ...content, interactive: out };
}

// content no formato interactive oficial (7.3.0):
// { interactive: { header?, body, footer?, nativeFlow: { buttons } } }
// O formato antigo do fork (body/footer { text }) também é aceito.
// Devolve o retorno do sendMessage oficial (a mensagem gerada).
export async function sendInteractive(sock, jid, content, options = {}, deps = {}) {
  const normalized = normalizeInteractiveContent(content);
  if (typeof sock?.sendMessage === 'function') {
    return sock.sendMessage(jid, normalized, options);
  }
  // Compatibilidade: socket sem sendMessage, relay manual com o nó v="9".
  const generateWAMessage = deps.generateWAMessage;
  if (!generateWAMessage) throw new Error('sendInteractive: generateWAMessage não fornecido');
  const full = await generateWAMessage(jid, normalized, {
    userJid: sock.user?.id,
    upload: sock.waUploadToServer,
    quoted: options.quoted
  });
  await sock.relayMessage(jid, full.message, {
    messageId: full.key.id,
    additionalNodes: [BIZ_NODE_V9]
  });
  return full;
}

// Atalho pro caso mais comum: cartão com um botão de link (cta_url),
// que é o formato que renderiza em conta comum. Formato da base 7.3.0.
//
// webview: true troca o botão pelo formato provado em aparelho real
// (Android, conta comum, 2026-12-22, laboratório do FRIEREN BOT):
// cta_url cru com webview_interaction + webview_presentation 'full',
// que abre o link no navegador INTERNO do WhatsApp. Sem a opção, o
// cta_url tipado abre no navegador externo. Na base 7.4.0 o oficial
// ganhou webview: true no cta_url tipado, mas emite só
// webview_interaction, sem o webview_presentation 'full' do formato
// provado — delegar pro tipado muda o payload sem prova em aparelho,
// então o formato cru fica até o reteste no aparelho aprovar a troca.
// O botão open_webview foi aceito pelo servidor mas descartado em
// silêncio pelo cliente no teste de 2026-12-22 — não use.
export function ctaUrlContent({ title, subtitle, body, footer, buttonText, url, webview }) {
  const button = webview
    ? { name: 'cta_url', params: {
        display_text: buttonText, url, merchant_url: url,
        webview_interaction: true, webview_presentation: 'full'
      } }
    : { type: 'cta_url', text: buttonText, url, merchantUrl: url };
  return {
    interactive: {
      header: title ? { title, subtitle } : undefined,
      body,
      footer: footer || undefined,
      nativeFlow: {
        buttons: [button],
        messageVersion: 1
      }
    }
  };
}
