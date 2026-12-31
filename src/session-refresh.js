// Refresh manual de sessão, opt-in. Nasceu como workaround pro retry
// que não recuperava a entrega na base 7.3.x (issue
// WhiskeySockets/Baileys#3556): forçar assertSessions([jid], true)
// antes do envio recuperou a entrega nos testes do relator. Na base
// 7.4.0 o oficial corrigiu o retry/sessão no núcleo (PR #3593), então
// no caminho normal este helper não é mais necessário. Ele fica por
// compatibilidade de API e como ferramenta manual de recuperação
// (sessão suspeita pra um destinatário específico), com cooldown e
// single-flight pra não martelar busca de prekey. Não roda sozinho.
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
