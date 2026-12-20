// Cache de álbum citado. O álbum nunca carrega os filhos dentro dele
// (nem no quote, que vem vazio): cabeçalho com contagens + filhos
// separados ligados por messageAssociation MEDIA_ALBUM/parentMessageKey.
// Aqui indexamos os filhos por (chat, parentId) com tetos e TTL, e o
// getAlbumMessages responde com status honesto em vez de fingir.
// Nunca baixa mídia sozinho; guarda só a mensagem como chegou (metadado).

const MEDIA_ALBUM = 1; // proto.MessageAssociation.AssociationType.MEDIA_ALBUM

function associationOf(msg) {
  const candidates = [
    msg?.message?.messageContextInfo?.messageAssociation,
    msg?.message?.associatedChildMessage?.message?.messageContextInfo?.messageAssociation,
    msg?.messageContextInfo?.messageAssociation
  ];
  for (const a of candidates) {
    if (a?.parentMessageKey?.id) return a;
  }
  return null;
}

function isMediaAlbum(assoc) {
  const t = assoc?.associationType;
  return t === MEDIA_ALBUM || t === 'MEDIA_ALBUM';
}

function albumMessageOf(msg) {
  return msg?.message?.albumMessage
    || msg?.message?.associatedChildMessage?.message?.albumMessage
    || null;
}

export class AlbumCache {
  constructor({
    maxAlbums = 200,
    maxChildrenPerAlbum = 60,
    ttlMs = 24 * 60 * 60_000,
    now = Date.now
  } = {}) {
    this.maxAlbums = maxAlbums;
    this.maxChildrenPerAlbum = maxChildrenPerAlbum;
    this.ttlMs = ttlMs;
    this.now = now;
    this.albums = new Map(); // `${chat}|${parentId}` -> registro (ordem = LRU)
  }

  _key(chat, parentId) { return `${chat}|${parentId}`; }

  _touch(key, record) {
    this.albums.delete(key);
    this.albums.set(key, record);
    while (this.albums.size > this.maxAlbums) {
      this.albums.delete(this.albums.keys().next().value);
    }
  }

  _record(chat, parentId) {
    const key = this._key(chat, parentId);
    let record = this.albums.get(key);
    if (!record) {
      record = {
        chat, parentId,
        expectedImageCount: null,
        expectedVideoCount: null,
        children: new Map(), // childId -> { msg, index, seq }
        seq: 0,
        expiresAt: this.now() + this.ttlMs
      };
    }
    record.expiresAt = this.now() + this.ttlMs;
    this._touch(key, record);
    return record;
  }

  indexMessage(msg) {
    const chat = msg?.key?.remoteJid;
    if (!chat || !msg?.key?.id) return false;

    const album = albumMessageOf(msg);
    if (album) {
      const record = this._record(chat, msg.key.id);
      if (album.expectedImageCount != null) record.expectedImageCount = album.expectedImageCount;
      if (album.expectedVideoCount != null) record.expectedVideoCount = album.expectedVideoCount;
      return true;
    }

    const assoc = associationOf(msg);
    if (assoc && isMediaAlbum(assoc)) {
      const record = this._record(chat, assoc.parentMessageKey.id);
      if (!record.children.has(msg.key.id)
          && record.children.size < this.maxChildrenPerAlbum) {
        record.children.set(msg.key.id, {
          msg,
          index: assoc.messageIndex ?? null,
          seq: record.seq++
        });
      }
      return true;
    }
    return false;
  }

  indexMessages(messages = []) {
    let n = 0;
    for (const m of messages) if (this.indexMessage(m)) n++;
    return n;
  }

  // key: { remoteJid, id } do cabeçalho do álbum (ex.: stanzaId do quote).
  // Retorna { status, messages, expected, received } com status:
  // complete | partial | not-found | expired
  getAlbumMessages(key) {
    const chat = key?.remoteJid;
    const parentId = key?.id;
    if (!chat || !parentId) return { status: 'not-found', messages: [], expected: null, received: 0 };
    const mapKey = this._key(chat, parentId);
    const record = this.albums.get(mapKey);
    if (!record) return { status: 'not-found', messages: [], expected: null, received: 0 };
    if (this.now() >= record.expiresAt) {
      this.albums.delete(mapKey);
      return { status: 'expired', messages: [], expected: null, received: 0 };
    }
    const children = [...record.children.values()].sort((a, b) => {
      if (a.index != null && b.index != null) return a.index - b.index;
      return a.seq - b.seq;
    });
    const expected = (record.expectedImageCount ?? 0) + (record.expectedVideoCount ?? 0);
    const hasExpected = record.expectedImageCount != null || record.expectedVideoCount != null;
    const complete = hasExpected ? children.length >= expected : children.length > 0;
    return {
      status: complete ? 'complete' : 'partial',
      messages: children.map((c) => c.msg),
      expected: hasExpected ? expected : null,
      received: children.length
    };
  }

  get size() { return this.albums.size; }
  clear() { this.albums.clear(); }
}
