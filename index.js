// Ponto de entrada: envolve o @whiskeysockets/baileys oficial pinado
// sem reescrever cripto/protocolo. Arquitetura de fork fino: camada
// própria em src/, oficial como dependência — rebase é trocar a versão
// pinada e rodar os testes. Ver README pra justificativa completa.
import makeOfficialWASocket, { generateWAMessage, QueryIds } from '@whiskeysockets/baileys';
import { buildSocketConfig } from './src/config.js';
import { attachForkFeatures } from './src/attach.js';

// Uso drop-in: mesmo config do oficial + opções do fork no 2º argumento.
//   const sock = makeWASocket({ auth }, { preset: 'panel-bot' })
// Por padrão a reconexão embutida liga (autoConnect: false + política) e
// nós chamamos sock.connect() — desligue com { manualConnect: true } ou
// volte ao comportamento oficial com { reconnect: false } / autoConnect: true.
export function makeWASocket(userConfig = {}, forkOpts = {}) {
  const { config, groupCache, store, album } = buildSocketConfig(userConfig, forkOpts);
  const sock = makeOfficialWASocket(config);
  attachForkFeatures(sock, {
    groupCache, store, album,
    onViewOnceUnavailable: forkOpts.onViewOnceUnavailable,
    onDecryptStub: forkOpts.onDecryptStub,
    pacer: forkOpts.pacer,
    pairing: forkOpts.pairing,
    generateWAMessage,
    newsletterQueryId: QueryIds?.METADATA
  });
  if (config.autoConnect === false && !forkOpts.manualConnect) {
    sock.connect().catch((err) => config.logger?.error?.({ err }, 'falha ao conectar'));
  }
  return sock;
}

export default makeWASocket;
export { buildSocketConfig } from './src/config.js';
export { attachForkFeatures } from './src/attach.js';
export { LruCache, makeCacheStore } from './src/lru.js';
export { createSafeLogger, redactString, redactValue } from './src/logger.js';
export { createReconnectPolicy, classifyDisconnect, FATAL_DISCONNECT_CODES } from './src/reconnect.js';
export { GroupMetadataCache } from './src/group-cache.js';
export { MessageStore } from './src/store.js';
export { AlbumCache } from './src/album.js';
export { detectViewOnceUnavailable } from './src/viewonce.js';
export { createLidResolver, jidType, normalizeJid, phoneFromPnJid } from './src/lid.js';
export { resolveWaVersion, pickNewestVersion, compareVersion } from './src/version.js';
export { panelBotPreset, isIgnoredBotJid } from './src/preset.js';
export { ChatPacer, pacedSendMessage } from './src/pacer.js';
export { updateProfilePicture, makeProfileJpeg, makeThumbnailJpeg } from './src/photo.js';
export { sendInteractive, ctaUrlContent, normalizeInteractiveContent, BIZ_NODE_V9 } from './src/interactive.js';
export { createPairingHelper, normalizePairingConfig, normalizePairingPhoneNumber, formatPairingCode,
  validateCustomPairingCode, explainPairingError, printQrToTerminal, PairingError } from './src/pairing.js';
export { extractChannelInvite, channelJidFromMexResult, resolveChannelJid } from './src/newsletter.js';
export { SeenMessages, messageDedupeKey } from './src/dedupe.js';
export { detectDecryptStub, classifyDecryptError } from './src/decrypt.js';
export { createSessionRefresher } from './src/session-refresh.js';
