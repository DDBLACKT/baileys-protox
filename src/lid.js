// Resolvedor LID honesto: resolve número <-> LID usando o mapa oficial
// (sock.signalRepository.lidMapping) e diz "não sei" quando não sabe.
// Nunca inventa número a partir de LID — esse chute já liberou comando
// de dono pra pessoa errada em bot real.

export function jidType(jid) {
  if (!jid || typeof jid !== 'string') return 'other';
  if (jid.endsWith('@lid')) return 'lid';
  if (jid.endsWith('@s.whatsapp.net')) return 'pn';
  if (jid.endsWith('@g.us')) return 'group';
  if (jid.endsWith('@newsletter')) return 'newsletter';
  if (jid === 'status@broadcast' || jid.endsWith('@broadcast')) return 'broadcast';
  return 'other';
}

// Remove o sufixo de aparelho (:12) mantendo usuário e domínio.
export function normalizeJid(jid) {
  if (!jid || typeof jid !== 'string') return jid;
  const [user, domain] = jid.split('@');
  if (!domain) return jid;
  return `${user.split(':')[0]}@${domain}`;
}

export function phoneFromPnJid(jid) {
  return jidType(jid) === 'pn' ? normalizeJid(jid).split('@')[0] : null;
}

// lidMapping: objeto com getPNForLID(lid) e getLIDForPN(pn), como o
// LIDMappingStore oficial. Pode ser função que retorna o store (o socket
// só existe depois da criação).
export function createLidResolver(lidMappingOrFn, getSelf) {
  const store = () => (typeof lidMappingOrFn === 'function' ? lidMappingOrFn() : lidMappingOrFn);

  async function resolve(jid) {
    const type = jidType(jid);
    const normalized = normalizeJid(jid);
    const base = { jid: normalized, type, pn: null, lid: null, phone: null, known: false, source: null };
    if (type === 'pn') {
      base.pn = normalized;
      base.phone = phoneFromPnJid(normalized);
      base.known = true;
      base.source = 'proprio-jid';
      try {
        const lid = await store()?.getLIDForPN?.(normalized);
        if (lid) base.lid = normalizeJid(lid);
      } catch { /* mapa indisponível: segue só com o que sabe */ }
      return base;
    }
    if (type === 'lid') {
      base.lid = normalized;
      try {
        const pn = await store()?.getPNForLID?.(normalized);
        if (pn) {
          base.pn = normalizeJid(pn);
          base.phone = phoneFromPnJid(base.pn);
          base.known = true;
          base.source = 'mapa-oficial';
        }
      } catch { /* idem */ }
      return base; // sem mapa: known=false, phone=null. Nunca chuta.
    }
    return base;
  }

  // Compara dois JIDs sabendo que um pode ser LID e o outro número.
  async function isSamePerson(a, b) {
    if (!a || !b) return false;
    if (normalizeJid(a) === normalizeJid(b)) return true;
    const [ra, rb] = await Promise.all([resolve(a), resolve(b)]);
    if (ra.pn && rb.pn) return ra.pn === rb.pn;
    if (ra.lid && rb.lid) return ra.lid === rb.lid;
    return false; // na dúvida, não é a mesma pessoa
  }

  // É o próprio bot? Compara contra as DUAS identidades (número e LID),
  // porque menção/participant em grupo com número oculto vem como @lid e
  // comparar só com sock.user.id falha em silêncio. Sem identidade
  // conhecida, false — nunca chuta (check de dono não pode falhar aberto).
  async function isMe(jid) {
    if (!jid) return false;
    const self = typeof getSelf === 'function' ? getSelf() : getSelf;
    const ids = [self?.id, self?.lid].filter(Boolean);
    if (!ids.length) return false;
    const alvo = normalizeJid(jid);
    if (ids.some((id) => normalizeJid(id) === alvo)) return true;
    for (const id of ids) {
      if (await isSamePerson(jid, id)) return true;
    }
    return false;
  }

  return { resolve, isSamePerson, isMe };
}
