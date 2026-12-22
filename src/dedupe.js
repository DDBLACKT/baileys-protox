// Mensagem reentregue duplicada: a comunidade relata duplicadas em
// messages.upsert (ex.: WhiskeySockets/Baileys #2123; PR #3116 tenta
// derrubar a reentrega antes do upsert, ainda aberto). Na camada do fork
// não dá pra interceptar o evento dos outros listeners com segurança,
// então o helper é explícito: filtre antes de processar.
// Chave = remoteJid + id + participant (a mesma id em chats diferentes
// não colide; fromMe diferente da mesma mensagem conta como duplicada).
import { LruCache } from './lru.js';

export function messageDedupeKey(msg) {
  const key = msg?.key;
  if (!key?.id) return null;
  return `${key.remoteJid || ''}|${key.participant || ''}|${key.id}`;
}

export class SeenMessages {
  constructor({ max = 2000, ttlMs = 10 * 60_000 } = {}) {
    this.cache = new LruCache({ max, ttlMs });
  }
  // true se já vista (duplicada); marca como vista na primeira vez.
  isDuplicate(msg) {
    const chave = messageDedupeKey(msg);
    if (!chave) return false;
    if (this.cache.get(chave)) return true;
    this.cache.set(chave, 1);
    return false;
  }
  filter(messages = []) {
    return messages.filter((m) => !this.isDuplicate(m));
  }
}
