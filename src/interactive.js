// Botão interativo que renderiza no celular. Bug do oficial 7.2.4: o nó
// <native_flow> sai sem o atributo v="9" e o WhatsApp simplesmente não
// mostra o botão (sem erro). Correção provada em Android real e nos PRs
// upstream #3197/#3199. Como o sendMessage oficial não deixa injetar o
// nó corrigido, geramos a mensagem e relayamos com additionalNodes —
// o relayMessage oficial não adiciona <biz> sozinho, então vai um só.

export const BIZ_NODE_V9 = {
  tag: 'biz',
  attrs: {},
  content: [{
    tag: 'interactive',
    attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
  }]
};

// content no formato interactive oficial:
// { interactive: { header?, body, footer?, nativeFlow: { buttons, messageVersion: 1 } } }
// deps.generateWAMessage injetável pra teste; no uso real vem do oficial.
export async function sendInteractive(sock, jid, content, options = {}, deps = {}) {
  const generateWAMessage = deps.generateWAMessage;
  if (!generateWAMessage) throw new Error('sendInteractive: generateWAMessage não fornecido');
  const full = await generateWAMessage(jid, content, {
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
// que é o formato que renderiza em conta comum.
export function ctaUrlContent({ title, subtitle, body, footer, buttonText, url }) {
  return {
    interactive: {
      header: title ? { title, subtitle, hasMediaAttachment: false } : undefined,
      body: { text: body },
      footer: footer ? { text: footer } : undefined,
      nativeFlow: {
        buttons: [{
          name: 'cta_url',
          buttonParamsJson: JSON.stringify({ display_text: buttonText, url, merchant_url: url })
        }],
        messageVersion: 1
      }
    }
  };
}
