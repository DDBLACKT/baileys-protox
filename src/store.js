// Store enxuto com teto, já fiado no getMessage.
// O oficial removeu o makeInMemoryStore na v7 e o getMessage padrão é
// vazio: retry fora da janela recente vira "aguardando esta mensagem".
// Aqui guardamos só o proto da mensagem (sem baixar mídia), com teto
// LRU. Não é banco de dados de conversa: é o mínimo pro retry funcionar.
import { LruCache } from './lru.js';

function storeKey(key) {
  return `${key?.remoteJid || ''}|${key?.id || ''}`;
}

export class MessageStore {
  constructor({ maxMessages = 1000, ttlMs = 0, now } = {}) {
    this.cache = new LruCache({ max: maxMessages, ttlMs, now });
  }

  indexMessage(msg) {
    if (!msg?.key?.id || !msg?.key?.remoteJid || !msg.message) return false;
    this.cache.set(storeKey(msg.key), {
      message: msg.message,
      fromMe: !!msg.key.fromMe,
      participant: msg.key.participant
    });
    return true;
  }

  indexMessages(messages = []) {
    let n = 0;
    for (const m of messages) if (this.indexMessage(m)) n++;
    return n;
  }

  // Formato do getMessage oficial: retorna proto.IMessage ou undefined.
  // Só devolve se o fromMe bater com o pedido (regra da doc oficial).
  async getMessage(key) {
    if (!key?.id || !key?.remoteJid) return undefined;
    const entry = this.cache.get(storeKey(key));
    if (!entry) return undefined;
    if (key.fromMe !== undefined && entry.fromMe !== !!key.fromMe) return undefined;
    return entry.message;
  }

  get size() { return this.cache.size; }
  clear() { this.cache.clear(); }
}
