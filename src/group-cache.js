// Cache interno de groupMetadata ligado por padrão — a dor nº 1.
// No oficial, cachedGroupMetadata retorna undefined e não há cache
// interno: toda mensagem de grupo faz 1 IQ ao vivo até bater
// rate-overlimit e derrubar o envio. Aqui: single-flight (pedidos
// simultâneos viram uma busca só), invalidação por evento de grupo,
// teto LRU + TTL. Callback fornecido pelo usuário tem prioridade.
import { LruCache } from './lru.js';

export class GroupMetadataCache {
  constructor({ max = 500, ttlMs = 5 * 60_000, userCallback, now } = {}) {
    this.cache = new LruCache({ max, ttlMs, now });
    this.inflight = new Map(); // jid -> Promise (single-flight)
    this.userCallback = userCallback;
    this.fetchFn = null; // ligado depois que o socket existe: bindFetch
  }

  bindFetch(fetchFn) { this.fetchFn = fetchFn; }

  async get(jid) {
    if (this.userCallback) {
      const fromUser = await this.userCallback(jid);
      if (fromUser) return fromUser;
    }
    const hit = this.cache.get(jid);
    if (hit) return hit;
    if (!this.fetchFn) return undefined;
    if (this.inflight.has(jid)) return this.inflight.get(jid);
    const promise = (async () => {
      try {
        const meta = await this.fetchFn(jid);
        if (meta) this.cache.set(jid, meta);
        return meta;
      } finally {
        this.inflight.delete(jid);
      }
    })();
    this.inflight.set(jid, promise);
    return promise;
  }

  set(jid, meta) { if (meta) this.cache.set(jid, meta); }
  invalidate(jid) { this.cache.delete(jid); }
  clear() { this.cache.clear(); }
  get size() { return this.cache.size; }

  // Invalidação pelos eventos oficiais: groups.update traz Partial<GroupMetadata>[]
  // com id; group-participants.update traz { id, participants, action }.
  handleGroupsUpdate(updates = []) {
    for (const u of updates) if (u?.id) this.invalidate(u.id);
  }
  handleParticipantsUpdate(update) {
    if (update?.id) this.invalidate(update.id);
  }
}
