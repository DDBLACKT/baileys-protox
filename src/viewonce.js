// Evento de view-once indisponível. Desde nov/2026 o WhatsApp reteve o
// fanout de view-once pra aparelhos conectados web-class: chega um stub
// vazio, sem mediaKey, e o bot não tem o que revelar. Em vez de silêncio,
// detectamos o stub e avisamos quem usa — sem prometer revelar nada.

function unwrap(msg) {
  let m = msg?.message;
  for (let i = 0; i < 4 && m; i++) {
    const inner = m.ephemeralMessage?.message
      || m.deviceSentMessage?.message
      || m.associatedChildMessage?.message;
    if (!inner) break;
    m = inner;
  }
  return m;
}

function hasMedia(m) {
  return !!(m?.imageMessage?.mediaKey || m?.videoMessage?.mediaKey || m?.audioMessage?.mediaKey);
}

// Retorna { key, reason } se a mensagem é um stub de view-once sem mídia
// acessível, ou null caso contrário (inclusive view-once que chegou inteira).
export function detectViewOnceUnavailable(msg) {
  if (!msg?.key) return null;
  const m = unwrap(msg);

  // Forma 1: chave marcada como view-once e nenhuma mensagem junto.
  if (msg.key.isViewOnce && !m) {
    return { key: msg.key, reason: 'stub-sem-mensagem' };
  }
  if (!m) return null;

  // Forma 2: envelope view-once presente, mas sem mídia/mediaKey dentro.
  const envelope = m.viewOnceMessage?.message
    || m.viewOnceMessageV2?.message
    || m.viewOnceMessageV2Extension?.message;
  if (envelope && !hasMedia(envelope)) {
    return { key: msg.key, reason: 'envelope-sem-midia' };
  }
  // Forma 3: mídia marcada viewOnce inline, sem mediaKey (não dá pra baixar).
  for (const field of ['imageMessage', 'videoMessage', 'audioMessage']) {
    const media = m[field];
    if (media?.viewOnce && !media.mediaKey) {
      return { key: msg.key, reason: 'midia-sem-chave' };
    }
  }
  return null;
}
