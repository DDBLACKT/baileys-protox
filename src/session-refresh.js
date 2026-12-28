// Workaround opt-in para o retry que não recupera a entrega na base
// 7.3.x (issue WhiskeySockets/Baileys#3556, relatada em 2026-12-28):
// o destinatário pede retry, a base reenvia com a sessão existente e
// nada chega; forçar assertSessions([jid], true) antes do envio
// recuperou a entrega nos testes do relator. Isto NÃO é a correção
// do núcleo (essa vem no upstream/7.4.0) e NÃO roda sozinho: é um
// helper manual com freio, pra quem bateu no sintoma chamar antes de
// reenviar, sem martelar busca de prekey a cada mensagem.
export function createSessionRefresher(sock, { cooldownMs = 60_000, now = Date.now } = {}) {
  const last = new Map(); // jid -> timestamp do último refresh forçado
  const inflight = new Map(); // jid -> Promise em andamento (single-flight)

  async function refreshSession(jid, { force = false } = {}) {
    if (typeof jid !== 'string' || !jid.includes('@')) {
      throw new TypeError('refreshSession: informe o JID completo do destinatário (ex.: 123@lid)');
    }
    if (typeof sock?.assertSessions !== 'function') {
      throw new Error('refreshSession: este socket não expõe assertSessions (base incompatível)');
    }
    if (inflight.has(jid)) return inflight.get(jid);
    const elapsed = now() - (last.get(jid) ?? -Infinity);
    if (!force && elapsed < cooldownMs) {
      return { refreshed: false, reason: 'cooldown', retryInMs: cooldownMs - elapsed };
    }
    const p = (async () => {
      const ok = await sock.assertSessions([jid], true);
      last.set(jid, now());
      return { refreshed: true, ok: ok !== false };
    })();
    inflight.set(jid, p);
    try { return await p; } finally { inflight.delete(jid); }
  }

  return { refreshSession, _last: last };
}
