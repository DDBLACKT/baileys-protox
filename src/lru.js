// Cache LRU com teto de itens e TTL opcional. Sem dependência externa.
// É a peça que faltava nos caches do oficial: lá só havia TTL, sem teto,
// então bot movimentado crescia a memória sem limite.

export class LruCache {
  constructor({ max = 500, ttlMs = 0, now = Date.now } = {}) {
    if (!Number.isInteger(max) || max < 1) throw new Error('LruCache: max deve ser inteiro >= 1');
    this.max = max;
    this.ttlMs = ttlMs;
    this.now = now;
    this.map = new Map(); // chave -> { value, expiresAt }
  }

  get size() { return this.map.size; }

  _expired(entry) {
    return entry.expiresAt !== 0 && this.now() >= entry.expiresAt;
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (this._expired(entry)) { this.map.delete(key); return undefined; }
    // LRU: reinsertar move pro fim (mais recente)
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  has(key) { return this.get(key) !== undefined; }

  set(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    const expiresAt = this.ttlMs > 0 ? this.now() + this.ttlMs : 0;
    this.map.set(key, { value, expiresAt });
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
    return this;
  }

  delete(key) { return this.map.delete(key); }
  clear() { this.map.clear(); }
  keys() { return [...this.map.keys()]; }
}

// Adapta o LruCache pro formato CacheStore que o Baileys espera
// (get/set/del/flushAll), pra usar em msgRetryCounterCache etc.
export function makeCacheStore(opts = {}) {
  const cache = new LruCache(opts);
  return {
    get: (key) => cache.get(key),
    set: (key, value) => { cache.set(key, value); return true; },
    del: (key) => cache.delete(key),
    flushAll: () => cache.clear(),
    close: () => cache.clear(),
    _lru: cache
  };
}
