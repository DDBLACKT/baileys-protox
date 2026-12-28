// Liga as peças do fork num socket já criado: indexa mensagens no store
// e no cache de álbum, invalida cache de grupo por evento, detecta
// view-once indisponível e expõe as funções novas em sock.fork (+
// sock.getAlbumMessages, como desenhado na pesquisa do álbum).
import { detectViewOnceUnavailable } from './viewonce.js';
import { createLidResolver } from './lid.js';
import { sendInteractive, ctaUrlContent } from './interactive.js';
import { updateProfilePicture, makeProfileJpeg, makeThumbnailJpeg } from './photo.js';
import { ChatPacer, pacedSendMessage } from './pacer.js';
import { createPairingHelper } from './pairing.js';
import { resolveChannelJid } from './newsletter.js';
import { SeenMessages } from './dedupe.js';
import { detectDecryptStub } from './decrypt.js';
import { createSessionRefresher } from './session-refresh.js';

export function attachForkFeatures(sock, {
  groupCache, store, album,
  onViewOnceUnavailable,
  onDecryptStub,
  pacer: pacerOpts,
  pairing: pairingOpts,
  generateWAMessage,
  newsletterQueryId
} = {}) {
  if (groupCache && sock.groupMetadata) {
    groupCache.bindFetch((jid) => sock.groupMetadata(jid));
  }

  const indexMessages = (messages = []) => {
    for (const msg of messages) {
      store?.indexMessage(msg);
      album?.indexMessage(msg);
      if (onDecryptStub) {
        const stub = detectDecryptStub(msg);
        if (stub) {
          try { onDecryptStub(stub); } catch { /* idem */ }
        }
      }
      if (onViewOnceUnavailable) {
        const stub = detectViewOnceUnavailable(msg);
        if (stub) {
          try { onViewOnceUnavailable(stub); } catch { /* callback do usuário não derruba o fluxo */ }
        }
      }
    }
  };

  sock.ev?.on('messages.upsert', ({ messages } = {}) => indexMessages(messages));
  sock.ev?.on('messaging-history.set', ({ messages } = {}) => indexMessages(messages));
  if (groupCache) {
    sock.ev?.on('groups.update', (updates) => groupCache.handleGroupsUpdate(updates));
    sock.ev?.on('group-participants.update', (u) => groupCache.handleParticipantsUpdate(u));
  }

  const lid = createLidResolver(() => sock.signalRepository?.lidMapping, () => sock.user);
  let pacer = null;
  let unpace = null;
  if (pacerOpts) {
    pacer = new ChatPacer(typeof pacerOpts === 'object' ? pacerOpts : {});
    unpace = pacedSendMessage(sock, pacer);
  }

  sock.getAlbumMessages = (key) => album
    ? album.getAlbumMessages(key)
    : { status: 'not-found', messages: [], expected: null, received: 0 };

  // Helper de pareamento só liga se pedido: sem opt-in, nenhum listener
  // extra nem impressão no terminal (nada de surpresa no padrão).
  const pairing = pairingOpts
    ? createPairingHelper(sock, typeof pairingOpts === 'object' ? pairingOpts : {})
    : null;

  sock.fork = {
    groupCache, store, album, lid, pacer, pairing,
    sendInteractive: (jid, content, options) =>
      sendInteractive(sock, jid, content, options, { generateWAMessage }),
    sendCtaUrl: (jid, card, options) =>
      sendInteractive(sock, jid, ctaUrlContent(card), options, { generateWAMessage }),
    updateProfilePicture: (targetJid, buffer, opts) =>
      updateProfilePicture(sock, targetJid, buffer, opts),
    makeProfileJpeg, makeThumbnailJpeg,
    resolveChannelJid: (input) => resolveChannelJid(sock, input, { queryId: newsletterQueryId }),
    seenMessages: new SeenMessages(),
    refreshSession: createSessionRefresher(sock).refreshSession,
    health: () => ({
      connected: !!sock.user,
      groupCacheSize: groupCache?.size ?? 0,
      storeSize: store?.size ?? 0,
      albumCount: album?.size ?? 0
    }),
    unpace: () => unpace?.()
  };
  return sock;
}
