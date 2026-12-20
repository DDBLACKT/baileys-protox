// Pacer/fila por chat, opt-in: espaça envios no mesmo chat e serializa
// a fila dele, sem travar os outros chats. É higiene de ritmo — NÃO é
// anti-ban e não promete nada contra restrição da conta.

export class ChatPacer {
  constructor({ minIntervalMs = 1000, maxQueuePerChat = 50, now = Date.now, sleep } = {}) {
    this.minIntervalMs = minIntervalMs;
    this.maxQueuePerChat = maxQueuePerChat;
    this.now = now;
    this.sleep = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.chats = new Map(); // jid -> { chain: Promise, lastAt, queued }
  }

  async run(jid, fn) {
    let state = this.chats.get(jid);
    if (!state) {
      state = { chain: Promise.resolve(), lastAt: null, queued: 0 };
      this.chats.set(jid, state);
    }
    if (state.queued >= this.maxQueuePerChat) {
      throw new Error(`pacer: fila do chat cheia (${this.maxQueuePerChat})`);
    }
    state.queued++;
    const task = state.chain.then(async () => {
      const wait = this.minIntervalMs - (this.now() - state.lastAt);
      if (state.lastAt !== null && wait > 0) await this.sleep(wait);
      try {
        return await fn();
      } finally {
        state.lastAt = this.now();
        state.queued--;
        if (state.queued === 0 && this.chats.get(jid) === state) {
          // mantém lastAt pra respeitar o intervalo do próximo envio
          setTimeout(() => { if (state.queued === 0) this.chats.delete(jid); }, this.minIntervalMs).unref?.();
        }
      }
    });
    // A fila continua mesmo se uma tarefa falhar.
    state.chain = task.catch(() => {});
    return task;
  }
}

// Envolve sock.sendMessage com o pacer. Retorna função pra desfazer.
export function pacedSendMessage(sock, pacer) {
  const original = sock.sendMessage.bind(sock);
  sock.sendMessage = (jid, content, options) => pacer.run(jid, () => original(jid, content, options));
  return () => { sock.sendMessage = original; };
}
