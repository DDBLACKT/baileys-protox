// Canal (newsletter) por link: a comunidade relatou (WhiskeySockets/Baileys
// #3174, 7.2.3) que newsletterMetadata('invite', codigo) retorna null pro
// código longo de whatsapp.com/channel/<codigo>, mesmo o dado existindo —
// a query MEX manual devolve o JID. Aqui: tenta o oficial primeiro; se
// voltar null, faz a mesma query MEX e procura o JID no resultado em JSON
// ou binário. Sem query_id conhecido, não chuta: retorna null.
export function extractChannelInvite(input) {
  const texto = String(input || '').trim();
  const link = texto.match(/whatsapp\.com\/channel\/([\w-]+)/i);
  if (link) return link[1];
  if (/^[\w-]{10,}$/.test(texto) && !texto.includes('@')) return texto;
  return null;
}

export function channelJidFromMexResult(result) {
  const child = Array.isArray(result?.content)
    ? result.content.find((c) => c && c.tag === 'result')
    : null;
  if (!child || child.content == null) return null;
  const raw = Buffer.isBuffer(child.content)
    ? child.content.toString('latin1')
    : (typeof child.content === 'string' ? child.content : '');
  if (!raw) return null;
  try {
    const id = JSON.parse(raw)?.data?.xwa2_newsletter?.id;
    if (id) return String(id).includes('@newsletter') ? String(id) : `${id}@newsletter`;
  } catch { /* binário (Argo): procura o JID no texto cru */ }
  const m = raw.match(/(120363\d{12})@newsletter/) || raw.match(/(120363\d{12})/);
  return m ? `${m[1]}@newsletter` : null;
}

export async function resolveChannelJid(sock, input, { queryId } = {}) {
  const texto = String(input || '').trim();
  if (/@newsletter$/.test(texto)) return texto;
  const invite = extractChannelInvite(texto);
  if (!invite) return null;
  try {
    const meta = await sock.newsletterMetadata?.('invite', invite);
    if (meta?.id) return meta.id;
  } catch { /* cai pro MEX manual */ }
  if (!queryId || !sock.query || !sock.generateMessageTag) return null;
  const variables = {
    fetch_creation_time: true,
    fetch_full_image: true,
    fetch_viewer_metadata: true,
    input: { key: invite, type: 'INVITE' }
  };
  const result = await sock.query({
    tag: 'iq',
    attrs: { id: sock.generateMessageTag(), type: 'get', to: '@s.whatsapp.net', xmlns: 'w:mex' },
    content: [{
      tag: 'query',
      attrs: { query_id: String(queryId) },
      content: Buffer.from(JSON.stringify({ variables }), 'utf-8')
    }]
  });
  return channelJidFromMexResult(result);
}
